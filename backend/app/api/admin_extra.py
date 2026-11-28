import csv
import io
from datetime import UTC, datetime, timedelta
from decimal import Decimal

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import require_permission
from app.core.config import get_settings
from app.core.db import get_db
from app.models import (
    AuditLog,
    Category,
    DeliveryZone,
    Order,
    Product,
    ProductImage,
    ProductVariant,
    Review,
    Role,
    Supplier,
    SupplierOffer,
    User,
)
from app.services.audit import audit
from app.services.images import ImageError, process_and_store
from app.services.sourcing import DUE, EXPIRED, offer_freshness

router = APIRouter(prefix="/admin", tags=["admin-extra"])


# ---------------------------------------------------------------- users
class StatusIn(BaseModel):
    is_active: bool


class RoleIn(BaseModel):
    role: str | None  # None = demote to customer


@router.get("/users")
def users(q: str | None = None, staff_only: bool = False, user: User = Depends(require_permission("users.read")), db: Session = Depends(get_db)):
    stmt = select(User).where(User.deleted_at.is_(None))
    if q:
        stmt = stmt.where(User.email.ilike(f"%{q}%") | User.full_name.ilike(f"%{q}%"))
    if staff_only:
        stmt = stmt.where(User.role_id.is_not(None))
    return [{"id": u.id, "email": u.email, "full_name": u.full_name, "role": u.role.name if u.role else "customer",
             "is_active": u.is_active, "email_verified": u.email_verified} for u in db.scalars(stmt.order_by(User.id.desc()).limit(200))]


@router.get("/users/{user_id}")
def user_detail(user_id: int, user: User = Depends(require_permission("users.read")), db: Session = Depends(get_db)):
    u = db.get(User, user_id)
    if not u:
        raise HTTPException(404, "User not found")
    orders = db.scalars(select(Order).where(Order.user_id == u.id).order_by(Order.id.desc())).all()
    return {"id": u.id, "email": u.email, "full_name": u.full_name, "phone": u.phone, "is_active": u.is_active,
            "role": u.role.name if u.role else "customer",
            "orders": [{"reference": o.reference, "status": o.status, "total": str(o.total)} for o in orders]}


@router.post("/users/{user_id}/status")
def set_user_status(user_id: int, body: StatusIn, actor: User = Depends(require_permission("users.manage_roles")), db: Session = Depends(get_db)):
    u = db.get(User, user_id)
    if not u or u.id == actor.id:
        raise HTTPException(409, "Cannot change this account")
    u.is_active = body.is_active
    audit(db, actor.id, "user.status", "user", u.id, active=body.is_active)
    db.commit()
    return {"is_active": u.is_active}


@router.post("/users/{user_id}/role")
def set_role(user_id: int, body: RoleIn, actor: User = Depends(require_permission("users.manage_roles")), db: Session = Depends(get_db)):
    u = db.get(User, user_id)
    if not u or u.id == actor.id:
        raise HTTPException(409, "You cannot change your own role")
    role = None
    if body.role:
        role = db.scalar(select(Role).where(Role.name == body.role))
        if not role:
            raise HTTPException(422, "Unknown role")
    u.role_id = role.id if role else None
    audit(db, actor.id, "user.role", "user", u.id, role=body.role)
    db.commit()
    return {"role": body.role or "customer"}


@router.get("/roles")
def roles(user: User = Depends(require_permission("users.read")), db: Session = Depends(get_db)):
    return [{"name": r.name, "permissions": sorted(p.code for p in r.permissions)} for r in db.scalars(select(Role))]


# ---------------------------------------------------------------- delivery zones
class ZoneIn(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    province: str
    delivery_fee: Decimal = Field(ge=0, max_digits=12, decimal_places=2)
    collection_available: bool = True
    delivery_available: bool = True
    estimated_days_min: int = Field(default=1, ge=0, le=60)
    estimated_days_max: int = Field(default=3, ge=0, le=60)
    is_active: bool = True


def _zone(z: DeliveryZone) -> dict:
    return {**{c.name: getattr(z, c.name) for c in z.__table__.columns if c.name not in ("created_at", "updated_at")},
            "delivery_fee": str(z.delivery_fee)}


@router.get("/delivery-zones")
def admin_zones(user: User = Depends(require_permission("pricing.manage")), db: Session = Depends(get_db)):
    return [_zone(z) for z in db.scalars(select(DeliveryZone).order_by(DeliveryZone.name))]


@router.post("/delivery-zones", status_code=201)
def create_zone(body: ZoneIn, user: User = Depends(require_permission("pricing.manage")), db: Session = Depends(get_db)):
    if db.scalar(select(DeliveryZone).where(DeliveryZone.name == body.name)):
        raise HTTPException(409, "Zone already exists")
    z = DeliveryZone(**body.model_dump())
    db.add(z)
    db.flush()
    audit(db, user.id, "zone.created", "zone", z.id)
    db.commit()
    return _zone(z)


@router.patch("/delivery-zones/{zone_id}")
def update_zone(zone_id: int, body: ZoneIn, user: User = Depends(require_permission("pricing.manage")), db: Session = Depends(get_db)):
    z = db.get(DeliveryZone, zone_id)
    if not z:
        raise HTTPException(404, "Zone not found")
    for k, v in body.model_dump().items():
        setattr(z, k, v)
    audit(db, user.id, "zone.updated", "zone", z.id, fee=str(z.delivery_fee))
    db.commit()
    return _zone(z)


# ---------------------------------------------------------------- product maintenance
class ProductPatch(BaseModel):
    name: str | None = None
    description: str | None = None
    specs: dict | None = None
    category_id: int | None = None


@router.patch("/products/{product_id}")
def edit_product(product_id: int, body: ProductPatch, user: User = Depends(require_permission("products.write")), db: Session = Depends(get_db)):
    p = db.get(Product, product_id)
    if not p or p.deleted_at:
        raise HTTPException(404, "Product not found")
    data = body.model_dump(exclude_none=True)
    if "category_id" in data and not db.get(Category, data["category_id"]):
        raise HTTPException(404, "Category not found")
    for k, v in data.items():
        setattr(p, k, v)  # prices and status are deliberately not editable here
    audit(db, user.id, "product.updated", "product", p.id, fields=sorted(data))
    db.commit()
    return {"id": p.id}


@router.post("/products/{product_id}/archive")
def archive(product_id: int, user: User = Depends(require_permission("products.approve")), db: Session = Depends(get_db)):
    p = db.get(Product, product_id)
    if not p:
        raise HTTPException(404, "Product not found")
    p.status = "archived"
    audit(db, user.id, "product.archived", "product", p.id)
    db.commit()
    return {"status": p.status}


@router.post("/products/{product_id}/images", status_code=201)
async def upload_image(product_id: int, file: UploadFile = File(...), alt: str = "",
                       user: User = Depends(require_permission("products.write")), db: Session = Depends(get_db)):
    p = db.get(Product, product_id)
    if not p:
        raise HTTPException(404, "Product not found")
    data = await file.read(get_settings().max_upload_bytes + 1)
    try:
        key = process_and_store(data)
    except ImageError as e:
        raise HTTPException(422, str(e)) from e
    pos = len(p.images)
    img = ProductImage(product_id=p.id, storage_key=key, alt=alt or p.name, position=pos, is_main=pos == 0)
    p.images.append(img)
    audit(db, user.id, "product.image_added", "product", p.id)
    db.commit()
    return {"id": img.id, "url": f"{get_settings().media_url_prefix}/{key}", "is_main": img.is_main}


@router.delete("/products/{product_id}/images/{image_id}")
def delete_image(product_id: int, image_id: int, user: User = Depends(require_permission("products.write")), db: Session = Depends(get_db)):
    img = db.get(ProductImage, image_id)
    if not img or img.product_id != product_id:
        raise HTTPException(404, "Image not found")
    db.delete(img)
    db.flush()
    rest = db.scalars(select(ProductImage).where(ProductImage.product_id == product_id).order_by(ProductImage.position)).all()
    for i, r in enumerate(rest):
        r.position, r.is_main = i, i == 0
    db.commit()
    return {"detail": "Removed"}


@router.post("/products/{product_id}/images/{image_id}/main")
def main_image(product_id: int, image_id: int, user: User = Depends(require_permission("products.write")), db: Session = Depends(get_db)):
    imgs = db.scalars(select(ProductImage).where(ProductImage.product_id == product_id)).all()
    if image_id not in {i.id for i in imgs}:
        raise HTTPException(404, "Image not found")
    ordered = sorted(imgs, key=lambda i: (i.id != image_id, i.position))
    for n, i in enumerate(ordered):
        i.position, i.is_main = n, i.id == image_id
    db.commit()
    return {"detail": "Updated"}


@router.get("/offers/needs-reverification")
def needs_reverification(user: User = Depends(require_permission("suppliers.read")), db: Session = Depends(get_db)):
    out = []
    for o in db.scalars(select(SupplierOffer).where(SupplierOffer.is_active.is_(True))):
        f = offer_freshness(o)
        if f in (DUE, EXPIRED):
            s = db.get(Supplier, o.supplier_id)
            out.append({"offer_id": o.id, "supplier": s.name, "variant_id": o.variant_id, "freshness": f,
                        "verified_at": o.verified_at.isoformat(), "phone": s.phone})
    return out


# ---------------------------------------------------------------- reviews moderation
@router.get("/reviews")
def pending_reviews(user: User = Depends(require_permission("products.approve")), db: Session = Depends(get_db)):
    return [{"id": r.id, "product_id": r.product_id, "rating": r.rating, "body": r.body}
            for r in db.scalars(select(Review).where(Review.is_approved.is_(False)))]


@router.post("/reviews/{review_id}/approve")
def approve_review(review_id: int, user: User = Depends(require_permission("products.approve")), db: Session = Depends(get_db)):
    r = db.get(Review, review_id)
    if not r:
        raise HTTPException(404, "Review not found")
    r.is_approved = True
    db.commit()
    return {"approved": True}


# ---------------------------------------------------------------- audit + reports
@router.get("/audit-logs")
def audit_logs(action: str | None = None, limit: int = 100, user: User = Depends(require_permission("audit.read")), db: Session = Depends(get_db)):
    stmt = select(AuditLog)
    if action:
        stmt = stmt.where(AuditLog.action == action)
    return [{"id": a.id, "actor_id": a.actor_id, "action": a.action, "entity": f"{a.entity_type}:{a.entity_id}",
             "detail": a.detail, "at": a.created_at.isoformat()} for a in db.scalars(stmt.order_by(AuditLog.id.desc()).limit(min(limit, 500)))]


def _range(date_from: str | None, date_to: str | None):
    try:
        start = datetime.fromisoformat(date_from).replace(tzinfo=UTC) if date_from else datetime.now(UTC) - timedelta(days=30)
        end = (datetime.fromisoformat(date_to).replace(tzinfo=UTC) + timedelta(days=1)) if date_to else datetime.now(UTC) + timedelta(days=1)
    except ValueError as e:
        raise HTTPException(422, "Dates must be YYYY-MM-DD") from e
    return start, end


def build_report(db: Session, start: datetime, end: datetime) -> dict:
    orders = [o for o in db.scalars(select(Order).where(Order.created_at >= start, Order.created_at < end)).all()]
    completed = [o for o in orders if o.status == "completed"]
    revenue = sum((Decimal(o.total) for o in completed), Decimal("0"))
    cogs = sum((Decimal(o.actual_acquisition_cost or 0) for o in completed), Decimal("0"))
    expenses = sum((Decimal(o.actual_expenses or 0) for o in completed), Decimal("0"))
    gross = revenue - cogs
    net = gross - expenses  # net here = after recorded order-level expenses; overheads are not tracked
    by_day: dict[str, Decimal] = {}
    by_status: dict[str, int] = {}
    by_location: dict[str, Decimal] = {}
    for o in orders:
        by_status[o.status] = by_status.get(o.status, 0) + 1
    for o in completed:
        d = o.created_at.date().isoformat()
        by_day[d] = by_day.get(d, Decimal("0")) + Decimal(o.total)
        by_location[o.town or "Collection"] = by_location.get(o.town or "Collection", Decimal("0")) + Decimal(o.total)
    by_product: dict[str, dict] = {}
    by_category: dict[str, Decimal] = {}
    for o in completed:
        for i in o.items:
            e = by_product.setdefault(i.product_name, {"units": 0, "revenue": Decimal("0")})
            e["units"] += i.quantity
            e["revenue"] += Decimal(i.line_total)
            v = db.get(ProductVariant, i.variant_id)
            cat = db.get(Category, db.get(Product, v.product_id).category_id).name
            by_category[cat] = by_category.get(cat, Decimal("0")) + Decimal(i.line_total)
    perf: dict[str, dict] = {}
    for o in completed:
        if o.assigned_offer_id:
            off = db.get(SupplierOffer, o.assigned_offer_id)
            s = db.get(Supplier, off.supplier_id)
            e = perf.setdefault(s.name, {"orders": 0, "acquisition_cost": Decimal("0")})
            e["orders"] += 1
            e["acquisition_cost"] += Decimal(o.actual_acquisition_cost or 0)
    est = sum((Decimal(o.estimated_profit) for o in completed), Decimal("0"))
    realized = sum((Decimal(o.realized_profit or 0) for o in completed), Decimal("0"))
    cust = {o.customer_email for o in orders}
    s = lambda d: {k: str(v) for k, v in d.items()}  # noqa: E731
    return {
        "from": start.date().isoformat(), "to": (end - timedelta(days=1)).date().isoformat(),
        "orders_total": len(orders), "orders_completed": len(completed),
        "revenue": str(revenue), "acquisition_cost": str(cogs), "gross_profit": str(gross),
        "recorded_expenses": str(expenses), "net_profit": str(net),
        "expected_profit": str(est), "realized_profit": str(realized),
        "average_order_value": str((revenue / len(completed)).quantize(Decimal("0.01"))) if completed else "0.00",
        "unique_customers": len(cust), "orders_by_status": by_status,
        "sales_by_date": s(dict(sorted(by_day.items()))), "sales_by_location": s(by_location), "sales_by_category": s(by_category),
        "sales_by_product": {k: {"units": v["units"], "revenue": str(v["revenue"])} for k, v in by_product.items()},
        "supplier_performance": {k: {"orders": v["orders"], "acquisition_cost": str(v["acquisition_cost"])} for k, v in perf.items()},
        "definitions": {"revenue": "Order totals of completed orders", "gross_profit": "Revenue minus actual acquisition cost",
                        "net_profit": "Gross profit minus recorded order expenses (business overheads not included)"},
    }


@router.get("/reports/summary")
def report(date_from: str | None = None, date_to: str | None = None, user: User = Depends(require_permission("reports.read")), db: Session = Depends(get_db)):
    return build_report(db, *_range(date_from, date_to))


def _csv_safe(v) -> str:
    t = str(v)
    return "'" + t if t[:1] in "=+-@" else t  # blocks spreadsheet formula injection


@router.get("/reports/export.csv")
def export_csv(kind: str = "orders", date_from: str | None = None, date_to: str | None = None,
               user: User = Depends(require_permission("reports.read")), db: Session = Depends(get_db)):
    start, end = _range(date_from, date_to)
    buf = io.StringIO()
    w = csv.writer(buf)
    if kind == "orders":
        w.writerow(["reference", "created", "status", "payment_status", "town", "total", "estimated_profit", "realized_profit"])
        for o in db.scalars(select(Order).where(Order.created_at >= start, Order.created_at < end).order_by(Order.id)):
            w.writerow([o.reference, o.created_at.isoformat(), o.status, o.payment_status, _csv_safe(o.town or ""), o.total,
                        o.estimated_profit, o.realized_profit if o.realized_profit is not None else ""])
    elif kind == "products":
        w.writerow(["product", "units", "revenue"])
        for name, v in build_report(db, start, end)["sales_by_product"].items():
            w.writerow([_csv_safe(name), v["units"], v["revenue"]])
    else:
        raise HTTPException(422, "kind must be orders or products")
    audit(db, user.id, "report.exported", "report", kind)
    db.commit()
    return Response(buf.getvalue(), media_type="text/csv", headers={"Content-Disposition": f'attachment; filename="{kind}.csv"'})
