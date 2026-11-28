import re
from datetime import UTC, datetime
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.api.deps import require_permission
from app.core.db import get_db
from app.models import (
    Category,
    PricingRule,
    Product,
    ProductApproval,
    ProductVariant,
    SourcingComparison,
    Supplier,
    SupplierOffer,
    User,
)
from app.services.audit import audit
from app.services.pricing import (
    Rule,
    offer_sourcing_costs,
    quote,
    resolve_rule,
)
from app.services.sourcing import assert_offer_usable, compare_offers, sourcable_variant_ids

admin = APIRouter(prefix="/admin", tags=["admin-catalog"])
public = APIRouter(prefix="/catalog", tags=["catalog"])


def slugify(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


class CategoryIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    parent_id: int | None = None
    sort_order: int = 0


class VariantIn(BaseModel):
    sku: str = Field(min_length=2, max_length=64)
    storage_gb: int | None = Field(default=None, ge=0)
    ram_gb: int | None = Field(default=None, ge=0)
    colour: str = ""
    condition: str = "new"


class ProductIn(BaseModel):
    name: str = Field(min_length=2, max_length=200)
    brand: str
    model: str
    model_number: str | None = None
    description: str = ""
    specs: dict = {}
    category_id: int
    variants: list[VariantIn] = Field(min_length=1)


class RuleIn(BaseModel):
    scope: str
    category_id: int | None = None
    product_id: int | None = None
    kind: str
    value: Decimal = Field(ge=0, max_digits=12, decimal_places=2)
    operational_charge: Decimal = Field(default=Decimal(0), ge=0)


class ApproveIn(BaseModel):
    offer_id: int
    selling_price: Decimal | None = Field(default=None, gt=0, max_digits=12, decimal_places=2)
    notes: str = ""


@admin.post("/categories", status_code=201)
def create_category(body: CategoryIn, user: User = Depends(require_permission("products.write")), db: Session = Depends(get_db)):
    slug = slugify(body.name)
    if db.scalar(select(Category).where(Category.slug == slug)):
        raise HTTPException(409, "Category already exists")
    c = Category(name=body.name, slug=slug, parent_id=body.parent_id, sort_order=body.sort_order)
    db.add(c)
    db.flush()
    audit(db, user.id, "category.created", "category", c.id)
    db.commit()
    return {"id": c.id, "name": c.name, "slug": c.slug}


@admin.post("/products", status_code=201)
def create_product(body: ProductIn, user: User = Depends(require_permission("products.write")), db: Session = Depends(get_db)):
    if not db.get(Category, body.category_id):
        raise HTTPException(404, "Category not found")
    slug = slugify(f"{body.brand}-{body.name}")
    if db.scalar(select(Product).where(Product.slug == slug)):
        raise HTTPException(409, "A product with this name already exists")
    p = Product(name=body.name, slug=slug, brand=body.brand, model=body.model, model_number=body.model_number,
                description=body.description, specs=body.specs, category_id=body.category_id, status="draft")
    for v in body.variants:
        if v.condition not in ("new", "refurbished", "used"):
            raise HTTPException(422, "Invalid condition")
        p.variants.append(ProductVariant(**v.model_dump()))
    db.add(p)
    db.flush()
    audit(db, user.id, "product.created", "product", p.id)
    db.commit()
    return {"id": p.id, "slug": p.slug, "status": p.status, "variant_ids": [v.id for v in p.variants]}


@admin.post("/products/{product_id}/submit")
def submit_for_approval(product_id: int, user: User = Depends(require_permission("products.write")), db: Session = Depends(get_db)):
    p = db.get(Product, product_id)
    if not p or p.deleted_at:
        raise HTTPException(404, "Product not found")
    if p.status != "draft":
        raise HTTPException(409, f"Product is {p.status}")
    p.status = "pending_approval"
    db.add(ProductApproval(product_id=p.id, actor_id=user.id, action="submit"))
    audit(db, user.id, "product.submitted", "product", p.id)
    db.commit()
    return {"status": p.status}


@admin.get("/products")
def admin_products(status: str | None = None, user: User = Depends(require_permission("products.read")), db: Session = Depends(get_db)):
    stmt = select(Product).where(Product.deleted_at.is_(None))
    if status:
        stmt = stmt.where(Product.status == status)
    out = []
    for p in db.scalars(stmt.order_by(Product.id.desc())):
        out.append({"id": p.id, "name": p.name, "brand": p.brand, "status": p.status, "variants": [
            {"id": v.id, "sku": v.sku, "selling_price": str(v.selling_price) if v.selling_price is not None else None,
             "estimated_unit_cost": str(v.estimated_unit_cost) if v.estimated_unit_cost is not None else None}
            for v in p.variants]})
    return out


@admin.get("/variants/{variant_id}/comparison")
def comparison(variant_id: int, user: User = Depends(require_permission("suppliers.read")), db: Session = Depends(get_db)):
    v = db.get(ProductVariant, variant_id)
    if not v:
        raise HTTPException(404, "Variant not found")
    p = db.get(Product, v.product_id)
    try:
        rule = resolve_rule(db, p.id, p.category_id)
    except LookupError as e:
        raise HTTPException(409, str(e)) from e
    rows = compare_offers(db, v.id, rule)
    rec = next((r.offer_id for r in rows if r.recommended), None)
    snap = {"rule": {"kind": rule.kind, "value": str(rule.value), "operational_charge": str(rule.operational_charge)},
            "rows": [{k: (str(val) if isinstance(val, Decimal) else val) for k, val in r.__dict__.items()} for r in rows]}
    db.add(SourcingComparison(variant_id=v.id, generated_by=user.id, recommended_offer_id=rec, snapshot=snap))
    db.commit()
    return {"variant_id": v.id, "recommended_offer_id": rec, **snap,
            "note": "Recommendation is advisory. Staff must choose the supplier manually."}


@admin.post("/variants/{variant_id}/approve")
def approve_variant(variant_id: int, body: ApproveIn, user: User = Depends(require_permission("products.approve")), db: Session = Depends(get_db)):
    v = db.get(ProductVariant, variant_id)
    p = db.get(Product, v.product_id) if v else None
    if not v or not p:
        raise HTTPException(404, "Variant not found")
    if p.status not in ("pending_approval", "approved"):
        raise HTTPException(409, "Submit the product for approval first")
    offer = db.get(SupplierOffer, body.offer_id)
    if not offer or offer.variant_id != v.id:
        raise HTTPException(422, "Offer does not belong to this variant")  # no cross-variant matching
    supplier = db.get(Supplier, offer.supplier_id)
    try:
        assert_offer_usable(offer, supplier)
        rule = resolve_rule(db, p.id, p.category_id)
    except (ValueError, LookupError) as e:
        raise HTTPException(409, str(e)) from e
    q = quote(Decimal(offer.supplier_price), offer_sourcing_costs(offer), rule)
    price = body.selling_price if body.selling_price is not None else q.selling_price
    if price < q.acquisition_cost:
        raise HTTPException(422, f"Selling price is below acquisition cost ({q.acquisition_cost})")
    v.selling_price, v.estimated_unit_cost, v.approved_offer_id = price, q.acquisition_cost, offer.id
    db.add(ProductApproval(product_id=p.id, variant_id=v.id, actor_id=user.id, action="approve_variant",
                           notes=body.notes, snapshot={**q.as_dict(), "offer_id": offer.id, "final_price": str(price)}))
    active = [x for x in p.variants if x.is_active]
    if p.status == "pending_approval" and all(x.approved_offer_id for x in active):
        p.status = "approved"
    audit(db, user.id, "variant.approved", "variant", v.id, offer=offer.id, price=str(price))
    db.commit()
    return {"variant_id": v.id, "selling_price": str(price), "expected_profit": str(price - q.acquisition_cost),
            "acquisition_cost": str(q.acquisition_cost), "product_status": p.status}


@admin.post("/products/{product_id}/publish")
def publish(product_id: int, user: User = Depends(require_permission("products.approve")), db: Session = Depends(get_db)):
    p = db.get(Product, product_id)
    if not p or p.deleted_at:
        raise HTTPException(404, "Product not found")
    if p.status != "approved":
        raise HTTPException(409, "Only approved products can be published")
    active = [v for v in p.variants if v.is_active]
    if not active or any(v.selling_price is None or v.approved_offer_id is None for v in active):
        raise HTTPException(409, "Every active variant needs an approved offer and price")
    p.status, p.published_at = "published", datetime.now(UTC)
    db.add(ProductApproval(product_id=p.id, actor_id=user.id, action="publish"))
    audit(db, user.id, "product.published", "product", p.id)
    db.commit()
    return {"status": p.status}


@admin.post("/products/{product_id}/unpublish")
def unpublish(product_id: int, user: User = Depends(require_permission("products.approve")), db: Session = Depends(get_db)):
    p = db.get(Product, product_id)
    if not p or p.status != "published":
        raise HTTPException(409, "Product is not published")
    p.status = "approved"
    db.add(ProductApproval(product_id=p.id, actor_id=user.id, action="unpublish"))
    audit(db, user.id, "product.unpublished", "product", p.id)
    db.commit()
    return {"status": p.status}


@admin.post("/pricing-rules", status_code=201)
def create_rule(body: RuleIn, user: User = Depends(require_permission("pricing.manage")), db: Session = Depends(get_db)):
    if body.scope not in ("default", "category", "product") or body.kind not in ("fixed", "markup_percent", "margin_percent"):
        raise HTTPException(422, "Invalid scope or kind")
    if body.kind == "margin_percent" and body.value >= 100:
        raise HTTPException(422, "Margin must be below 100%")
    r = PricingRule(**body.model_dump())
    db.add(r)
    db.flush()
    audit(db, user.id, "pricing_rule.created", "pricing_rule", r.id, kind=r.kind, value=str(r.value))
    db.commit()
    return {"id": r.id}


@admin.post("/pricing/quote")
def calculator(supplier_price: Decimal, sourcing_costs: Decimal = Decimal(0), kind: str = "markup_percent",
               value: Decimal = Decimal(15), operational_charge: Decimal = Decimal(0),
               user: User = Depends(require_permission("pricing.manage"))):
    try:
        return quote(supplier_price, sourcing_costs, Rule(kind, value, operational_charge)).as_dict()
    except ValueError as e:
        raise HTTPException(422, str(e)) from e


def _public_product(p: Product, sourcable_ids: set[int]) -> dict:
    """Customer-safe serialisation: no supplier, cost or profit fields."""
    vs = [v for v in p.variants if v.is_active and v.selling_price is not None]
    prices = [Decimal(v.selling_price) for v in vs if v.id in sourcable_ids]
    return {
        "id": p.id, "slug": p.slug, "name": p.name, "brand": p.brand, "model": p.model,
        "description": p.description, "specs": p.specs, "category_id": p.category_id,
        "category_name": p.category.name, "category_slug": p.category.slug,
        "price_from": str(min(prices)) if prices else None, "currency": "ZMW",
        "images": [{"key": i.storage_key, "alt": i.alt, "main": i.is_main} for i in p.images],
        "variants": [{"id": v.id, "storage_gb": v.storage_gb, "ram_gb": v.ram_gb, "colour": v.colour,
                      "condition": v.condition,
                      "price": str(v.selling_price) if v.id in sourcable_ids else None,
                      "availability": "available_to_source" if v.id in sourcable_ids else "reconfirmation_required",
                      "currency": v.currency} for v in vs],
        "sourcing_note": "Sourced to order from a vetted supplier after your payment is verified.",
    }


@public.get("/products")
def browse(q: str | None = None, category_id: int | None = None, brand: str | None = None,
           condition: str | None = None, min_price: Decimal | None = None, max_price: Decimal | None = None,
           sort: str = Query("newest", pattern="^(newest|price_asc|price_desc)$"),
           page: int = Query(1, ge=1), page_size: int = Query(12, ge=1, le=48), db: Session = Depends(get_db)):
    stmt = select(Product).where(Product.status == "published", Product.deleted_at.is_(None))
    if q:
        like = f"%{q.lower()}%"
        stmt = stmt.where(or_(func.lower(Product.name).like(like), func.lower(Product.brand).like(like),
                              func.lower(Product.model).like(like)))
    if category_id:
        stmt = stmt.where(Product.category_id == category_id)
    if brand:
        stmt = stmt.where(func.lower(Product.brand) == brand.lower())
    if condition or min_price is not None or max_price is not None:
        vq = select(ProductVariant.product_id).where(ProductVariant.is_active.is_(True))
        if condition:
            vq = vq.where(ProductVariant.condition == condition)
        if min_price is not None:
            vq = vq.where(ProductVariant.selling_price >= min_price)
        if max_price is not None:
            vq = vq.where(ProductVariant.selling_price <= max_price)
        stmt = stmt.where(Product.id.in_(vq))
    products = list(db.scalars(stmt).all())
    sourcable_ids = sourcable_variant_ids(db, (v for product in products for v in product.variants))
    items = [_public_product(p, sourcable_ids) for p in products]
    if min_price is not None or max_price is not None:
        items = [i for i in items if i["price_from"] is not None]
    if sort == "price_asc":
        items.sort(key=lambda i: Decimal(i["price_from"]) if i["price_from"] is not None else Decimal("Infinity"))
    elif sort == "price_desc":
        items.sort(key=lambda i: Decimal(i["price_from"]) if i["price_from"] is not None else Decimal("-Infinity"), reverse=True)
    else:
        items.sort(key=lambda i: i["id"], reverse=True)
    total = len(items)
    start = (page - 1) * page_size
    return {"total": total, "page": page, "page_size": page_size, "items": items[start:start + page_size]}


@public.get("/products/{slug}")
def product_detail(slug: str, db: Session = Depends(get_db)):
    p = db.scalar(select(Product).where(Product.slug == slug, Product.status == "published", Product.deleted_at.is_(None)))
    if not p:
        raise HTTPException(404, "Product not found")
    return _public_product(p, sourcable_variant_ids(db, p.variants))


@public.get("/categories")
def categories(db: Session = Depends(get_db)):
    return [{"id": c.id, "name": c.name, "slug": c.slug} for c in
            db.scalars(select(Category).where(Category.is_active.is_(True)).order_by(Category.sort_order, Category.name))]
