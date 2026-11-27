from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import current_user, optional_user, require_permission
from app.core.db import get_db
from app.models import DeliveryZone, Order, OrderStatusHistory, Payment, User
from app.services import orders as svc
from app.services.notifications import notify

shop = APIRouter(tags=["orders"])
admin = APIRouter(prefix="/admin", tags=["admin-orders"])

STATUS_HELP = {
    "placed": "We have received your order and are waiting for payment verification.",
    "confirmed": "Your payment is verified and the order is confirmed.",
    "supplier_verification": "We are confirming current availability and price with our supplier.",
    "reserved": "A supplier has confirmed they can fulfil your item.",
    "procurement": "We are purchasing the item from the supplier.",
    "ready_for_dispatch": "Your item is in our hands and being prepared.",
    "dispatched": "Your item has been handed over for delivery or is ready to collect.",
    "delivered": "Your item has been received.",
    "completed": "Order complete.",
    "cancelled": "This order was cancelled.",
}


class CartLine(BaseModel):
    variant_id: int
    quantity: int = Field(ge=1, le=10)  # client price fields are deliberately not accepted


class CheckoutIn(BaseModel):
    items: list[CartLine] = Field(min_length=1, max_length=20)
    name: str = Field(min_length=2, max_length=160)
    email: EmailStr
    phone: str = Field(min_length=7, max_length=32)
    fulfilment_method: str
    delivery_zone_id: int | None = None
    address_line1: str | None = None
    delivery_instructions: str | None = None
    payment_method: str
    notes: str | None = Field(default=None, max_length=1000)
    terms_accepted: bool


class PaymentRefIn(BaseModel):
    reference: str = Field(min_length=4, max_length=120)
    email: EmailStr | None = None


def customer_order(o: Order) -> dict:
    """Customer-safe view: no costs, profit or supplier details."""
    return {
        "reference": o.reference, "status": o.status, "status_help": STATUS_HELP[o.status],
        "payment_status": o.payment_status, "payment_method": o.payment_method,
        "subtotal": str(o.subtotal), "delivery_fee": str(o.delivery_fee), "discount_total": str(o.discount_total),
        "total": str(o.total), "currency": o.currency, "fulfilment_method": o.fulfilment_method,
        "items": [{"name": i.product_name, "quantity": i.quantity, "unit_price": str(i.unit_price),
                   "line_total": str(i.line_total)} for i in o.items],
        "next_steps": "Pay using your chosen method, then submit your payment reference. "
                      "We confirm your order only after we verify the payment.",
    }


def admin_order(db: Session, o: Order) -> dict:
    d = customer_order(o)
    hist = db.scalars(select(OrderStatusHistory).where(OrderStatusHistory.order_id == o.id).order_by(OrderStatusHistory.id))
    d.update({"id": o.id, "variant_ids": sorted({i.variant_id for i in o.items}), "customer": {"name": o.customer_name, "email": o.customer_email, "phone": o.customer_phone},
              "estimated_profit": str(o.estimated_profit), "realized_profit": str(o.realized_profit) if o.realized_profit is not None else None,
              "actual_acquisition_cost": str(o.actual_acquisition_cost) if o.actual_acquisition_cost is not None else None,
              "actual_expenses": str(o.actual_expenses) if o.actual_expenses is not None else None,
              "assigned_offer_id": o.assigned_offer_id,
              "payments": [{"id": p.id, "status": p.status, "amount": str(p.amount), "reference": p.provider_reference}
                           for p in db.scalars(select(Payment).where(Payment.order_id == o.id))],
              "history": [{"from": h.from_status, "to": h.to_status, "note": h.note, "at": h.created_at.isoformat()} for h in hist]})
    return d


@shop.get("/delivery-zones")
def zones(db: Session = Depends(get_db)):
    return [{"id": z.id, "name": z.name, "province": z.province, "delivery_fee": str(z.delivery_fee),
             "collection_available": z.collection_available, "delivery_available": z.delivery_available,
             "estimated_days": f"{z.estimated_days_min}-{z.estimated_days_max}"}
            for z in db.scalars(select(DeliveryZone).where(DeliveryZone.is_active.is_(True)))]


@shop.post("/checkout", status_code=201)
def checkout(body: CheckoutIn, user: User | None = Depends(optional_user), db: Session = Depends(get_db)):
    try:
        order = svc.create_order(
            db, user=user, items=[i.model_dump() for i in body.items],
            contact={"name": body.name, "email": body.email, "phone": body.phone},
            fulfilment_method=body.fulfilment_method, zone_id=body.delivery_zone_id,
            address={"address_line1": body.address_line1, "instructions": body.delivery_instructions},
            payment_method=body.payment_method, notes=body.notes, terms_accepted=body.terms_accepted)
        notify(db, to=order.customer_email, user_id=order.user_id, template="order_confirmation", name=order.customer_name,
               reference=order.reference, total=order.total, payment_method=order.payment_method.replace("_", " "))
        db.commit()
    except svc.OrderError as e:
        db.rollback()
        raise HTTPException(422, str(e)) from e
    return customer_order(order)


def _owned_order(db: Session, reference: str, user: User | None, email: str | None) -> Order:
    o = db.scalar(select(Order).where(Order.reference == reference.upper()))
    ok = o and ((user and o.user_id == user.id) or (email and o.customer_email == email.lower()))
    if not ok:
        raise HTTPException(404, "Order not found")  # same response whether missing or not yours
    return o


@shop.get("/orders/track")
def track(reference: str, email: EmailStr | None = None, user: User | None = Depends(optional_user), db: Session = Depends(get_db)):
    o = _owned_order(db, reference, user, email)
    hist = db.scalars(select(OrderStatusHistory).where(OrderStatusHistory.order_id == o.id).order_by(OrderStatusHistory.id))
    return {**customer_order(o), "timeline": [{"status": h.to_status, "at": h.created_at.isoformat()} for h in hist]}


@shop.get("/me/orders")
def my_orders(user: User = Depends(current_user), db: Session = Depends(get_db)):
    return [customer_order(o) for o in db.scalars(select(Order).where(Order.user_id == user.id).order_by(Order.id.desc()))]


@shop.post("/orders/{reference}/payment", status_code=201)
def submit_payment(reference: str, body: PaymentRefIn, user: User | None = Depends(optional_user), db: Session = Depends(get_db)):
    o = _owned_order(db, reference, user, body.email)
    try:
        pay = svc.submit_payment_reference(db, o, body.reference)
        db.commit()
    except svc.OrderError as e:
        db.rollback()
        raise HTTPException(409, str(e)) from e
    return {"payment_status": pay.status, "message": "Payment reference received. It will be verified by our team."}


# ---------------------------------------------------------------- admin
class StatusIn(BaseModel):
    to_status: str
    note: str = ""


class AssignIn(BaseModel):
    offer_id: int


class ExpenseIn(BaseModel):
    description: str = Field(min_length=2, max_length=255)
    amount: Decimal = Field(ge=0, max_digits=12, decimal_places=2)


class CompleteIn(BaseModel):
    actual_acquisition_cost: Decimal = Field(ge=0, max_digits=12, decimal_places=2)


class ReviewIn(BaseModel):
    approve: bool
    note: str = ""


class RefundIn(BaseModel):
    amount: Decimal = Field(gt=0, max_digits=12, decimal_places=2)
    reason: str = Field(min_length=3)


def _order(db: Session, order_id: int) -> Order:
    o = db.get(Order, order_id)
    if not o:
        raise HTTPException(404, "Order not found")
    return o


def _run(db: Session, fn):
    try:
        out = fn()
        db.commit()
        return out
    except svc.OrderError as e:
        db.rollback()
        raise HTTPException(409, str(e)) from e


@admin.get("/orders")
def list_orders(status: str | None = None, q: str | None = None, user: User = Depends(require_permission("orders.read")), db: Session = Depends(get_db)):
    stmt = select(Order)
    if status:
        stmt = stmt.where(Order.status == status)
    if q:
        stmt = stmt.where(Order.reference.ilike(f"%{q}%") | Order.customer_email.ilike(f"%{q}%"))
    return [admin_order(db, o) for o in db.scalars(stmt.order_by(Order.id.desc()).limit(100))]


@admin.get("/orders/{order_id}")
def get_order(order_id: int, user: User = Depends(require_permission("orders.read")), db: Session = Depends(get_db)):
    return admin_order(db, _order(db, order_id))


@admin.post("/orders/{order_id}/status")
def set_status(order_id: int, body: StatusIn, user: User = Depends(require_permission("orders.manage")), db: Session = Depends(get_db)):
    o = _order(db, order_id)
    _run(db, lambda: svc.transition(db, o, body.to_status, user, body.note))
    notify(db, to=o.customer_email, user_id=o.user_id, template="order_status", name=o.customer_name, reference=o.reference,
           status_label=o.status.replace("_", " "), status_help=STATUS_HELP[o.status])
    db.commit()
    return admin_order(db, o)


@admin.post("/orders/{order_id}/assign-offer")
def assign(order_id: int, body: AssignIn, user: User = Depends(require_permission("orders.manage")), db: Session = Depends(get_db)):
    o = _order(db, order_id)
    _run(db, lambda: svc.assign_offer(db, o, body.offer_id, user))
    return admin_order(db, o)


@admin.post("/orders/{order_id}/expenses", status_code=201)
def expense(order_id: int, body: ExpenseIn, user: User = Depends(require_permission("orders.manage")), db: Session = Depends(get_db)):
    o = _order(db, order_id)
    e = _run(db, lambda: svc.add_expense(db, o, body.description, body.amount, user))
    return {"id": e.id, "amount": str(e.amount)}


@admin.post("/orders/{order_id}/complete")
def complete(order_id: int, body: CompleteIn, user: User = Depends(require_permission("orders.manage")), db: Session = Depends(get_db)):
    o = _order(db, order_id)
    _run(db, lambda: svc.complete(db, o, body.actual_acquisition_cost, user))
    return admin_order(db, o)


@admin.post("/payments/{payment_id}/review")
def review_payment(payment_id: int, body: ReviewIn, user: User = Depends(require_permission("payments.verify")), db: Session = Depends(get_db)):
    p = db.get(Payment, payment_id)
    if not p:
        raise HTTPException(404, "Payment not found")
    _run(db, lambda: svc.verify_payment(db, p, user, body.approve, body.note))
    o = db.get(Order, p.order_id)
    notify(db, to=o.customer_email, user_id=o.user_id, template="payment_verified" if body.approve else "payment_rejected",
           name=o.customer_name, reference=o.reference)
    db.commit()
    return {"status": p.status}


@admin.post("/payments/{payment_id}/refund", status_code=201)
def refund(payment_id: int, body: RefundIn, user: User = Depends(require_permission("payments.verify")), db: Session = Depends(get_db)):
    p = db.get(Payment, payment_id)
    if not p:
        raise HTTPException(404, "Payment not found")
    r = _run(db, lambda: svc.refund(db, p, body.amount, body.reason, user))
    return {"id": r.id, "payment_status": p.status}


@admin.get("/dashboard")
def dashboard(user: User = Depends(require_permission("reports.read")), db: Session = Depends(get_db)):
    from sqlalchemy import func

    from app.models import Product, Supplier, SupplierOffer
    from app.services.sourcing import DUE, EXPIRED, offer_freshness

    def count(stmt) -> int:
        return db.scalar(stmt) or 0

    offers = db.scalars(select(SupplierOffer).where(SupplierOffer.is_active.is_(True))).all()
    return {
        "total_orders": count(select(func.count(Order.id))),
        "pending_orders": count(select(func.count(Order.id)).where(Order.status.notin_(["completed", "cancelled"]))),
        "completed_orders": count(select(func.count(Order.id)).where(Order.status == "completed")),
        "cancelled_orders": count(select(func.count(Order.id)).where(Order.status == "cancelled")),
        "total_sales": str(db.scalar(select(func.coalesce(func.sum(Order.total), 0)).where(Order.status == "completed")) or 0),
        "estimated_profit_open": str(db.scalar(select(func.coalesce(func.sum(Order.estimated_profit), 0)).where(
            Order.status.notin_(["completed", "cancelled"]))) or 0),
        "realized_profit": str(db.scalar(select(func.coalesce(func.sum(Order.realized_profit), 0)).where(Order.status == "completed")) or 0),
        "active_products": count(select(func.count(Product.id)).where(Product.status == "published")),
        "pending_product_approvals": count(select(func.count(Product.id)).where(Product.status == "pending_approval")),
        "active_suppliers": count(select(func.count(Supplier.id)).where(Supplier.verification_status == "verified", Supplier.deleted_at.is_(None))),
        "suppliers_awaiting_verification": count(select(func.count(Supplier.id)).where(Supplier.verification_status == "pending")),
        "offers_requiring_reverification": sum(1 for o in offers if offer_freshness(o) in (DUE, EXPIRED)),
    }
