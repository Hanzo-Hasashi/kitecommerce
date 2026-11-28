"""Order lifecycle. All money is recalculated here from database prices; client totals are never read."""
import secrets
from datetime import UTC, datetime
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import (
    Delivery,
    DeliveryZone,
    Order,
    OrderExpense,
    OrderItem,
    OrderStatusHistory,
    Payment,
    Product,
    ProductVariant,
    Refund,
    Supplier,
    SupplierOffer,
    User,
)
from app.services.audit import audit
from app.services.pricing import ZERO, money, realized_profit
from app.services.sourcing import assert_offer_usable, variant_is_sourcable

STATUSES = (
    "placed", "confirmed", "supplier_verification", "reserved", "procurement",
    "ready_for_dispatch", "dispatched", "delivered", "completed", "cancelled",
)
FLOW = {
    "placed": {"confirmed", "cancelled"},
    "confirmed": {"supplier_verification", "cancelled"},
    "supplier_verification": {"reserved", "cancelled"},
    "reserved": {"procurement", "cancelled"},
    "procurement": {"ready_for_dispatch", "cancelled"},
    "ready_for_dispatch": {"dispatched", "cancelled"},
    "dispatched": {"delivered"},
    "delivered": {"completed"},
    "completed": set(),
    "cancelled": set(),
}
PAYMENT_METHODS = ("mobile_money", "bank_transfer", "cash_on_collection")
MAX_QTY = 10


class OrderError(ValueError):
    pass


def new_reference() -> str:
    return "KC-" + secrets.token_hex(4).upper()


def _history(db: Session, order: Order, to: str, actor_id: int | None, note: str = "") -> None:
    db.add(OrderStatusHistory(order_id=order.id, from_status=order.status, to_status=to, actor_id=actor_id, note=note))


def create_order(
    db: Session, *, user: User | None, items: list[dict], contact: dict, fulfilment_method: str,
    zone_id: int | None, address: dict, payment_method: str, notes: str | None, terms_accepted: bool,
) -> Order:
    if not terms_accepted:
        raise OrderError("You must accept the terms and policies")
    if payment_method not in PAYMENT_METHODS:
        raise OrderError("Unsupported payment method")
    if fulfilment_method not in ("delivery", "collection"):
        raise OrderError("Invalid fulfilment method")
    if not items:
        raise OrderError("Cart is empty")

    merged: dict[int, int] = {}
    for it in items:  # merge duplicates, then validate
        merged[it["variant_id"]] = merged.get(it["variant_id"], 0) + int(it["quantity"])

    zone = db.get(DeliveryZone, zone_id) if zone_id else None
    if fulfilment_method == "delivery":
        if not zone or not zone.is_active or not zone.delivery_available:
            raise OrderError("Delivery is not available for the selected location")
        if not address.get("address_line1"):
            raise OrderError("Delivery address is required")
        fee = money(zone.delivery_fee)
    else:
        if zone and not zone.collection_available:
            raise OrderError("Collection is not available for the selected location")
        fee = ZERO

    lines: list[OrderItem] = []
    subtotal = est_cost = ZERO
    for variant_id, qty in merged.items():
        if not 1 <= qty <= MAX_QTY:
            raise OrderError(f"Quantity must be between 1 and {MAX_QTY}")
        v = db.get(ProductVariant, variant_id)
        p = db.get(Product, v.product_id) if v else None
        if not v or not p or p.status != "published" or p.deleted_at or not variant_is_sourcable(db, v):
            raise OrderError("A product in your cart needs supplier availability to be re-confirmed")
        price = money(v.selling_price)
        label = f"{p.brand} {p.name} {v.storage_gb or ''}GB {v.colour} ({v.condition})".replace("  ", " ")
        line = OrderItem(
            variant_id=v.id, product_name=label, quantity=qty, unit_price=price,
            line_total=money(price * qty), estimated_unit_cost=money(v.estimated_unit_cost or ZERO),
        )
        lines.append(line)
        subtotal += line.line_total
        est_cost += money(line.estimated_unit_cost * qty)

    order = Order(
        reference=new_reference(), user_id=user.id if user else None,
        customer_name=contact["name"], customer_email=contact["email"].lower(), customer_phone=contact["phone"],
        fulfilment_method=fulfilment_method, delivery_zone_id=zone.id if zone else None,
        address_line1=address.get("address_line1"), town=zone.name if zone else address.get("town"),
        province=zone.province if zone else address.get("province"),
        delivery_instructions=address.get("instructions"), notes=notes, status="placed",
        payment_method=payment_method, payment_status="pending", currency="ZMW",
        subtotal=subtotal, delivery_fee=fee, discount_total=ZERO, total=subtotal + fee,
        estimated_profit=subtotal - est_cost, terms_accepted_at=datetime.now(UTC), items=lines,
    )
    db.add(order)
    db.flush()
    db.add(OrderStatusHistory(order_id=order.id, from_status=None, to_status="placed", actor_id=user.id if user else None, note="Order placed"))
    audit(db, user.id if user else None, "order.created", "order", order.id, reference=order.reference, total=str(order.total))
    return order


def submit_payment_reference(db: Session, order: Order, reference: str) -> Payment:
    if order.status == "cancelled":
        raise OrderError("Order is cancelled")
    if order.payment_status == "paid":
        raise OrderError("Order is already paid")
    reference = reference.strip()
    dup = db.scalar(select(Payment).where(Payment.method == order.payment_method, Payment.provider_reference == reference))
    if dup:
        raise OrderError("This payment reference has already been submitted")
    pay = Payment(order_id=order.id, method=order.payment_method, status="awaiting_verification",
                  amount=order.total, currency=order.currency, provider_reference=reference)
    order.payment_status = "awaiting_verification"
    db.add(pay)
    db.flush()
    audit(db, None, "payment.submitted", "payment", pay.id, order=order.reference)
    return pay


def verify_payment(db: Session, payment: Payment, actor: User, approve: bool, note: str = "") -> Payment:
    if payment.status != "awaiting_verification":
        raise OrderError("Payment has already been reviewed")  # blocks duplicate processing
    order = db.get(Order, payment.order_id)
    assert order is not None
    payment.verified_by, payment.verified_at, payment.verification_note = actor.id, datetime.now(UTC), note
    payment.status = "paid" if approve else "rejected"
    order.payment_status = payment.status
    audit(db, actor.id, "payment.verified" if approve else "payment.rejected", "payment", payment.id, order=order.reference)
    return payment


def transition(db: Session, order: Order, to: str, actor: User, note: str = "") -> Order:
    if to not in FLOW.get(order.status, set()):
        raise OrderError(f"Cannot move order from {order.status} to {to}")
    if to == "confirmed" and order.payment_status != "paid":
        raise OrderError("Payment must be verified before the order can be confirmed")
    if to == "reserved" and not order.assigned_offer_id:
        raise OrderError("Assign a supplier offer before reserving")
    if to == "completed":
        raise OrderError("Use the completion endpoint to record actual costs")
    if to == "cancelled" and order.payment_status == "paid":
        note = (note + " | Paid order cancelled: refund required").strip(" |")
    _history(db, order, to, actor.id, note)
    order.status = to
    if to == "dispatched":
        d = db.scalar(select(Delivery).where(Delivery.order_id == order.id))
        if d is None:
            d = Delivery(order_id=order.id, method=order.fulfilment_method)
            db.add(d)
        d.dispatched_at = datetime.now(UTC)
    if to == "delivered":
        d = db.scalar(select(Delivery).where(Delivery.order_id == order.id))
        if d is None:
            raise OrderError("No dispatch record exists")
        d.delivered_at = datetime.now(UTC)
    audit(db, actor.id, f"order.{to}", "order", order.id, note=note)
    return order


def assign_offer(db: Session, order: Order, offer_id: int, actor: User) -> Order:
    if order.status not in ("confirmed", "supplier_verification"):
        raise OrderError("Offers can only be assigned while confirming with suppliers")
    offer = db.get(SupplierOffer, offer_id)
    if not offer:
        raise OrderError("Offer not found")
    supplier = db.get(Supplier, offer.supplier_id)
    covered = {i.variant_id for i in order.items}
    if offer.variant_id not in covered:
        raise OrderError("Offer does not match any item on this order")
    try:
        assert_offer_usable(offer, supplier)
    except ValueError as e:
        raise OrderError(str(e)) from e
    order.assigned_offer_id = offer.id
    audit(db, actor.id, "order.supplier_assigned", "order", order.id, offer=offer.id, supplier=supplier.id)
    return order


def add_expense(db: Session, order: Order, description: str, amount: Decimal, actor: User) -> OrderExpense:
    if order.status in ("completed", "cancelled"):
        raise OrderError("Order is closed")
    e = OrderExpense(order_id=order.id, description=description, amount=money(amount), recorded_by=actor.id)
    db.add(e)
    db.flush()
    audit(db, actor.id, "order.expense", "order", order.id, amount=str(e.amount), description=description)
    return e


def complete(db: Session, order: Order, actual_acquisition_cost: Decimal, actor: User) -> Order:
    if order.status != "delivered":
        raise OrderError("Only delivered orders can be completed")
    if order.payment_status != "paid":
        raise OrderError("Order is not paid")
    expenses = db.scalar(select(func.coalesce(func.sum(OrderExpense.amount), 0)).where(OrderExpense.order_id == order.id))
    order.actual_acquisition_cost = money(actual_acquisition_cost)
    order.actual_expenses = money(expenses)
    order.realized_profit = realized_profit(order.total, order.actual_acquisition_cost, order.actual_expenses)
    _history(db, order, "completed", actor.id, "Completed")
    order.status = "completed"
    audit(db, actor.id, "order.completed", "order", order.id, realized=str(order.realized_profit),
          estimated=str(order.estimated_profit))
    return order


def refund(db: Session, payment: Payment, amount: Decimal, reason: str, actor: User) -> Refund:
    if payment.status not in ("paid", "partially_refunded"):
        raise OrderError("Only paid payments can be refunded")
    already = db.scalar(select(func.coalesce(func.sum(Refund.amount), 0)).where(Refund.payment_id == payment.id))
    amount = money(amount)
    if amount <= 0 or amount + Decimal(already) > Decimal(payment.amount):
        raise OrderError("Refund exceeds the amount paid")
    r = Refund(payment_id=payment.id, amount=amount, reason=reason, processed_by=actor.id)
    db.add(r)
    full = amount + Decimal(already) == Decimal(payment.amount)
    payment.status = "refunded" if full else "partially_refunded"
    order = db.get(Order, payment.order_id)
    order.payment_status = payment.status
    audit(db, actor.id, "payment.refunded", "payment", payment.id, amount=str(amount))
    return r
