from datetime import UTC, datetime
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import require_permission
from app.core.db import get_db
from app.models import (
    ProductVariant,
    Supplier,
    SupplierOffer,
    SupplierVerificationRecord,
    User,
)
from app.models.suppliers import AVAILABILITY, SUPPLIER_TYPES
from app.services.audit import audit
from app.services.sourcing import offer_freshness

router = APIRouter(prefix="/admin/suppliers", tags=["suppliers"])

Money = Field(default=Decimal(0), ge=0, max_digits=12, decimal_places=2)


class SupplierIn(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    business_name: str | None = None
    contact_person: str | None = None
    phone: str | None = None
    email: str | None = None
    location: str
    province: str
    supplier_type: str = "local_shop"
    website: str | None = None
    reliability_score: Decimal = Field(default=Decimal(0), ge=0, le=5)
    reliability_notes: str = ""
    payment_requirements: str = ""
    delivery_capabilities: str = ""
    operating_info: str = ""
    internal_notes: str = ""


class VerificationIn(BaseModel):
    to_status: str
    notes: str = ""


class OfferIn(BaseModel):
    variant_id: int
    supplier_price: Decimal = Field(ge=0, max_digits=12, decimal_places=2)
    currency: str = "ZMW"
    availability: str
    verified_at: datetime | None = None
    review_by: datetime | None = None
    transport_cost: Decimal = Money
    delivery_charge: Decimal = Money
    transaction_cost: Decimal = Money
    other_expenses: Decimal = Money
    expected_lead_days: int | None = Field(default=None, ge=0, le=60)
    internal_notes: str = ""


def supplier_out(s: Supplier) -> dict:
    return {c.name: (str(getattr(s, c.name)) if isinstance(getattr(s, c.name), Decimal) else getattr(s, c.name))
            for c in s.__table__.columns if c.name != "deleted_at"}


def offer_out(o: SupplierOffer) -> dict:
    d = {c.name: getattr(o, c.name) for c in o.__table__.columns}
    for k, v in d.items():
        if isinstance(v, Decimal):
            d[k] = str(v)
    d["freshness"] = offer_freshness(o)
    return d


# Who may set which status. 'pending' = submitted for verification; the rest need suppliers.verify.
_ALLOWED = {
    "unverified": {"pending"}, "pending": {"verified", "rejected", "unverified"},
    "verified": {"suspended"}, "suspended": {"verified", "rejected"}, "rejected": {"pending"},
}


@router.post("", status_code=201)
def create_supplier(body: SupplierIn, user: User = Depends(require_permission("suppliers.write")), db: Session = Depends(get_db)):
    if body.supplier_type not in SUPPLIER_TYPES:
        raise HTTPException(422, "Invalid supplier type")
    s = Supplier(**body.model_dump(), verification_status="unverified")  # always starts unverified
    db.add(s)
    db.flush()
    audit(db, user.id, "supplier.created", "supplier", s.id, name=s.name)
    db.commit()
    return supplier_out(s)


@router.get("")
def list_suppliers(status: str | None = None, province: str | None = None,
                   user: User = Depends(require_permission("suppliers.read")), db: Session = Depends(get_db)):
    stmt = select(Supplier).where(Supplier.deleted_at.is_(None))
    if status:
        stmt = stmt.where(Supplier.verification_status == status)
    if province:
        stmt = stmt.where(Supplier.province == province)
    return [supplier_out(s) for s in db.scalars(stmt.order_by(Supplier.name))]


@router.patch("/{supplier_id}")
def update_supplier(supplier_id: int, body: dict, user: User = Depends(require_permission("suppliers.write")), db: Session = Depends(get_db)):
    s = db.get(Supplier, supplier_id)
    if not s or s.deleted_at:
        raise HTTPException(404, "Supplier not found")
    allowed = set(SupplierIn.model_fields) - {"supplier_type"} | {"supplier_type"}
    for k, v in body.items():
        if k in allowed:  # verification_status can never be set through this route
            setattr(s, k, v)
    audit(db, user.id, "supplier.updated", "supplier", s.id, fields=sorted(set(body) & allowed))
    db.commit()
    return supplier_out(s)


@router.post("/{supplier_id}/verification")
def set_verification(supplier_id: int, body: VerificationIn, user: User = Depends(require_permission("suppliers.write")), db: Session = Depends(get_db)):
    s = db.get(Supplier, supplier_id)
    if not s or s.deleted_at:
        raise HTTPException(404, "Supplier not found")
    if body.to_status not in _ALLOWED.get(s.verification_status, set()):
        raise HTTPException(409, f"Cannot move supplier from {s.verification_status} to {body.to_status}")
    if body.to_status != "pending" and "suppliers.verify" not in user.permissions:
        raise HTTPException(403, "Only authorised administrators can verify, suspend or reject suppliers")
    db.add(SupplierVerificationRecord(supplier_id=s.id, from_status=s.verification_status,
                                      to_status=body.to_status, actor_id=user.id, notes=body.notes))
    audit(db, user.id, "supplier.verification", "supplier", s.id, to=body.to_status)
    s.verification_status = body.to_status
    db.commit()
    return supplier_out(s)


@router.post("/{supplier_id}/offers", status_code=201)
def create_offer(supplier_id: int, body: OfferIn, user: User = Depends(require_permission("suppliers.write")), db: Session = Depends(get_db)):
    s = db.get(Supplier, supplier_id)
    if not s or s.deleted_at:
        raise HTTPException(404, "Supplier not found")
    if body.availability not in AVAILABILITY:
        raise HTTPException(422, "Invalid availability")
    if not db.get(ProductVariant, body.variant_id):
        raise HTTPException(404, "Variant not found")
    data = body.model_dump()
    data["verified_at"] = data["verified_at"] or datetime.now(UTC)
    o = SupplierOffer(supplier_id=s.id, recorded_by=user.id, **data)
    db.add(o)
    db.flush()
    audit(db, user.id, "offer.recorded", "offer", o.id, supplier=s.id, price=str(o.supplier_price))
    db.commit()
    return offer_out(o)


@router.get("/{supplier_id}/offers")
def list_offers(supplier_id: int, user: User = Depends(require_permission("suppliers.read")), db: Session = Depends(get_db)):
    return [offer_out(o) for o in db.scalars(select(SupplierOffer).where(SupplierOffer.supplier_id == supplier_id))]


@router.get("/{supplier_id}/history")
def history(supplier_id: int, user: User = Depends(require_permission("suppliers.read")), db: Session = Depends(get_db)):
    rows = db.scalars(select(SupplierVerificationRecord).where(SupplierVerificationRecord.supplier_id == supplier_id)
                      .order_by(SupplierVerificationRecord.id))
    return [{"from": r.from_status, "to": r.to_status, "actor_id": r.actor_id, "notes": r.notes,
             "at": r.created_at.isoformat()} for r in rows]
