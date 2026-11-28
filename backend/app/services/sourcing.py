"""Sourcing engine: matching, offer freshness, comparison and recommendation.

The engine only ever works from recorded offers. It never selects a supplier for staff;
it flags a recommendation and staff choose manually.
"""
from collections.abc import Iterable
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models import Product, ProductVariant, Supplier, SupplierOffer
from app.services.pricing import (
    Rule,
    acquisition_cost,
    offer_sourcing_costs,
    quote,
)


def _aware(dt: datetime) -> datetime:
    return dt if dt.tzinfo else dt.replace(tzinfo=UTC)


def _norm(s: str | None) -> str:
    return " ".join((s or "").lower().split())


def spec_key(product: Product, v: ProductVariant) -> tuple:
    """Identity of a sellable phone variant. Two variants only match if EVERY field is equal."""
    return (
        _norm(product.brand), _norm(product.model), _norm(product.model_number),
        v.storage_gb, v.ram_gb, _norm(v.colour), _norm(v.condition),
    )


def variants_match(a: tuple[Product, ProductVariant], b: tuple[Product, ProductVariant]) -> bool:
    return spec_key(*a) == spec_key(*b)


FRESH, DUE, EXPIRED, UNAVAILABLE = "recently_verified", "verification_due", "expired", "unavailable"


def offer_freshness(offer: SupplierOffer, now: datetime | None = None) -> str:
    s = get_settings()
    now = now or datetime.now(UTC)
    if not offer.is_active or offer.availability in ("out_of_stock", "unknown"):
        return UNAVAILABLE
    verified = _aware(offer.verified_at)
    if offer.review_by and _aware(offer.review_by) < now:
        return EXPIRED
    age = now - verified
    if age > timedelta(days=s.offer_due_days):
        return EXPIRED
    if age > timedelta(days=s.offer_recent_days):
        return DUE
    return FRESH


@dataclass
class OfferRow:
    offer_id: int
    supplier_id: int
    supplier_name: str
    supplier_location: str
    supplier_verified: bool
    reliability: Decimal
    availability: str
    freshness: str
    supplier_price: Decimal
    sourcing_costs: Decimal
    acquisition_cost: Decimal
    suggested_price: Decimal | None
    projected_profit: Decimal | None
    margin_percent: Decimal | None
    lead_days: int | None
    verified_at: str
    eligible: bool
    reasons: list[str] = field(default_factory=list)
    recommended: bool = False


def compare_offers(db: Session, variant_id: int, rule: Rule, now: datetime | None = None) -> list[OfferRow]:
    now = now or datetime.now(UTC)
    offers = db.scalars(
        select(SupplierOffer).where(SupplierOffer.variant_id == variant_id, SupplierOffer.is_active.is_(True))
    ).all()
    rows: list[OfferRow] = []
    for o in offers:
        sup = db.get(Supplier, o.supplier_id)
        assert sup is not None
        fresh = offer_freshness(o, now)
        reasons: list[str] = []
        if sup.deleted_at is not None or sup.verification_status != "verified":
            reasons.append(f"supplier is {sup.verification_status}")
        if fresh in (EXPIRED, UNAVAILABLE):
            reasons.append(f"offer {fresh.replace('_', ' ')}")
        if o.currency != "ZMW":
            reasons.append(f"currency {o.currency} not convertible yet")
        eligible = not reasons
        cost = acquisition_cost(o, rule.operational_charge)
        try:
            q = quote(Decimal(o.supplier_price), offer_sourcing_costs(o), rule)
            price, profit, margin = q.selling_price, q.profit, q.margin_percent
        except ValueError:
            price = profit = margin = None
        rows.append(OfferRow(
            o.id, sup.id, sup.name, sup.location, sup.verification_status == "verified",
            Decimal(sup.reliability_score), o.availability, fresh, Decimal(o.supplier_price),
            offer_sourcing_costs(o), cost, price, profit, margin, o.expected_lead_days,
            _aware(o.verified_at).isoformat(), eligible, reasons,
        ))
    eligible_rows = [r for r in rows if r.eligible]
    if eligible_rows:
        # Cheapest total acquisition cost; ties broken by higher reliability, then shorter lead time.
        best = min(eligible_rows, key=lambda r: (r.acquisition_cost, -r.reliability, r.lead_days or 999))
        best.recommended = True
    rows.sort(key=lambda r: (not r.eligible, r.acquisition_cost))
    return rows


def assert_offer_usable(offer: SupplierOffer, supplier: Supplier, now: datetime | None = None) -> None:
    if supplier.verification_status != "verified" or supplier.deleted_at is not None:
        raise ValueError("Supplier is not verified")
    state = offer_freshness(offer, now)
    if state in (EXPIRED, UNAVAILABLE):
        raise ValueError(f"Offer is {state.replace('_', ' ')}; re-verify with the supplier first")
    if offer.currency != "ZMW":
        raise ValueError("Only ZMW offers can be used for pricing at present")


def sourcable_variant_ids(db: Session, variants: Iterable[ProductVariant]) -> set[int]:
    candidates = [v for v in variants if v.is_active and v.selling_price is not None and v.approved_offer_id]
    if not candidates:
        return set()
    offers = db.scalars(select(SupplierOffer).where(SupplierOffer.id.in_([v.approved_offer_id for v in candidates]))).all()
    offer_by_id = {offer.id: offer for offer in offers}
    supplier_ids = {offer.supplier_id for offer in offers}
    suppliers = db.scalars(select(Supplier).where(Supplier.id.in_(supplier_ids))).all() if supplier_ids else []
    supplier_by_id = {supplier.id: supplier for supplier in suppliers}
    usable: set[int] = set()
    for variant in candidates:
        offer = offer_by_id.get(variant.approved_offer_id)
        if not offer or offer.variant_id != variant.id:
            continue
        supplier = supplier_by_id.get(offer.supplier_id)
        if not supplier:
            continue
        try:
            assert_offer_usable(offer, supplier)
        except ValueError:
            continue
        usable.add(variant.id)
    return usable


def variant_is_sourcable(db: Session, variant: ProductVariant) -> bool:
    return variant.id in sourcable_variant_ids(db, [variant])
