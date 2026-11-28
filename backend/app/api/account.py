
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import current_user
from app.core.config import get_settings
from app.core.db import get_db
from app.core.security import (
    create_purpose_token,
    decode_purpose_token,
    hash_password,
    login_limiter,
)
from app.models import Address, DeliveryZone, Order, Product, ProductVariant, Review, SavedProduct, User
from app.services.audit import audit
from app.services.notifications import notify
from app.services.pricing import ZERO, money
from app.services.sourcing import variant_is_sourcable

router = APIRouter(tags=["account"])


class EmailIn(BaseModel):
    email: EmailStr


class TokenIn(BaseModel):
    token: str


class ResetIn(BaseModel):
    token: str
    password: str = Field(min_length=10, max_length=128)


class AddressIn(BaseModel):
    label: str = "Home"
    line1: str = Field(min_length=3, max_length=255)
    town: str
    province: str
    instructions: str | None = None
    is_default: bool = False


class CartLine(BaseModel):
    variant_id: int
    quantity: int = Field(ge=1, le=10)


class CartIn(BaseModel):
    items: list[CartLine] = Field(max_length=20)
    delivery_zone_id: int | None = None


class ReviewIn(BaseModel):
    order_reference: str
    product_id: int
    rating: int = Field(ge=1, le=5)
    body: str = Field(default="", max_length=2000)


def _link(path: str, token: str) -> str:
    return f"{get_settings().frontend_url}{path}?token={token}"


@router.post("/auth/send-verification")
def send_verification(user: User = Depends(current_user), db: Session = Depends(get_db)):
    if user.email_verified:
        return {"detail": "Already verified"}
    notify(db, to=user.email, user_id=user.id, template="email_verification", name=user.full_name,
           link=_link("/verify-email", create_purpose_token(user.id, "verify", 60 * 24)))
    db.commit()
    return {"detail": "Verification email requested"}


@router.post("/auth/verify-email")
def verify_email(body: TokenIn, db: Session = Depends(get_db)):
    d = decode_purpose_token(body.token, "verify")
    user = db.get(User, d[0]) if d else None
    if not user:
        raise HTTPException(400, "Invalid or expired link")
    user.email_verified = True
    db.commit()
    return {"detail": "Email verified"}


@router.post("/auth/forgot-password")
def forgot_password(body: EmailIn, request: Request, db: Session = Depends(get_db)):
    s = get_settings()
    if not login_limiter.allow(f"forgot:{request.client.host if request.client else 'x'}", 5, s.login_window_seconds):
        raise HTTPException(429, "Too many requests")
    user = db.scalar(select(User).where(User.email == body.email.lower()))
    if user and user.is_active and not user.deleted_at:
        notify(db, to=user.email, user_id=user.id, template="password_reset", name=user.full_name,
               link=_link("/reset-password", create_purpose_token(user.id, "reset", 30, user.password_hash[-12:])))
        db.commit()
    return {"detail": "If that email exists, a reset link has been sent"}  # same answer either way


@router.post("/auth/reset-password")
def reset_password(body: ResetIn, db: Session = Depends(get_db)):
    d = decode_purpose_token(body.token, "reset")
    user = db.get(User, d[0]) if d else None
    if not user or d[1] != user.password_hash[-12:]:  # binder makes each token single-use
        raise HTTPException(400, "Invalid or expired link")
    user.password_hash = hash_password(body.password)
    audit(db, user.id, "user.password_reset", "user", user.id)
    db.commit()
    return {"detail": "Password updated"}


def _addr(a: Address) -> dict:
    return {"id": a.id, "label": a.label, "line1": a.line1, "town": a.town, "province": a.province,
            "instructions": a.instructions, "is_default": a.is_default}


@router.get("/me/addresses")
def addresses(user: User = Depends(current_user), db: Session = Depends(get_db)):
    return [_addr(a) for a in db.scalars(select(Address).where(Address.user_id == user.id, Address.deleted_at.is_(None)))]


@router.post("/me/addresses", status_code=201)
def add_address(body: AddressIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    a = Address(user_id=user.id, **body.model_dump())
    db.add(a)
    db.commit()
    return _addr(a)


@router.delete("/me/addresses/{address_id}")
def del_address(address_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    from app.models.base import utcnow
    a = db.get(Address, address_id)
    if not a or a.user_id != user.id:
        raise HTTPException(404, "Address not found")
    a.deleted_at = utcnow()
    db.commit()
    return {"detail": "Removed"}


@router.get("/me/saved")
def saved(user: User = Depends(current_user), db: Session = Depends(get_db)):
    ids = db.scalars(select(SavedProduct.product_id).where(SavedProduct.user_id == user.id)).all()
    ps = db.scalars(select(Product).where(Product.id.in_(ids), Product.status == "published")).all() if ids else []
    return [{"id": p.id, "slug": p.slug, "name": p.name, "brand": p.brand} for p in ps]


@router.post("/me/saved/{product_id}", status_code=201)
def save_product(product_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    p = db.get(Product, product_id)
    if not p or p.status != "published":
        raise HTTPException(404, "Product not found")
    if not db.scalar(select(SavedProduct).where(SavedProduct.user_id == user.id, SavedProduct.product_id == product_id)):
        db.add(SavedProduct(user_id=user.id, product_id=product_id))
        db.commit()
    return {"saved": True}


@router.delete("/me/saved/{product_id}")
def unsave(product_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    row = db.scalar(select(SavedProduct).where(SavedProduct.user_id == user.id, SavedProduct.product_id == product_id))
    if row:
        db.delete(row)
        db.commit()
    return {"saved": False}


@router.post("/cart/validate")
def validate_cart(body: CartIn, db: Session = Depends(get_db)):
    """Authoritative cart pricing. The browser only sends variant ids and quantities."""
    lines, subtotal, ok = [], ZERO, True
    for it in body.items:
        v = db.get(ProductVariant, it.variant_id)
        p = db.get(Product, v.product_id) if v else None
        live = bool(v and p and p.status == "published" and not p.deleted_at and variant_is_sourcable(db, v))
        ok = ok and live
        if live:
            price = money(v.selling_price)
            subtotal += price * it.quantity
            lines.append({"variant_id": v.id, "slug": p.slug, "name": f"{p.brand} {p.name}", "storage_gb": v.storage_gb,
                          "ram_gb": v.ram_gb, "colour": v.colour, "condition": v.condition, "quantity": it.quantity,
                          "unit_price": str(price), "line_total": str(price * it.quantity), "available": True,
                          "category_slug": p.category.slug,
                          "image_key": next((image.storage_key for image in p.images if image.is_main), p.images[0].storage_key if p.images else None)})
        elif v and p:
            lines.append({"variant_id": v.id, "slug": p.slug, "name": f"{p.brand} {p.name}", "storage_gb": v.storage_gb,
                          "ram_gb": v.ram_gb, "colour": v.colour, "condition": v.condition, "quantity": it.quantity,
                          "available": False, "category_slug": p.category.slug,
                          "image_key": next((image.storage_key for image in p.images if image.is_main), p.images[0].storage_key if p.images else None)})
        else:
            lines.append({"variant_id": it.variant_id, "quantity": it.quantity, "available": False})
    zone = db.get(DeliveryZone, body.delivery_zone_id) if body.delivery_zone_id else None
    fee = money(zone.delivery_fee) if zone else ZERO
    return {"lines": lines, "subtotal": str(subtotal), "delivery_fee": str(fee), "discount_total": "0.00",
            "total": str(subtotal + fee), "currency": "ZMW", "all_available": ok}


@router.post("/me/reviews", status_code=201)
def review(body: ReviewIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    o = db.scalar(select(Order).where(Order.reference == body.order_reference.upper(), Order.user_id == user.id))
    if not o or o.status != "completed":
        raise HTTPException(403, "Only customers with a completed order can review")
    bought = {db.get(ProductVariant, i.variant_id).product_id for i in o.items}
    if body.product_id not in bought:
        raise HTTPException(403, "You did not buy this product")
    if db.scalar(select(Review).where(Review.order_id == o.id, Review.product_id == body.product_id)):
        raise HTTPException(409, "Already reviewed")
    db.add(Review(product_id=body.product_id, user_id=user.id, order_id=o.id, rating=body.rating, body=body.body))
    db.commit()
    return {"detail": "Thanks. Your review will appear after moderation."}


@router.get("/catalog/products/{slug}/reviews")
def product_reviews(slug: str, db: Session = Depends(get_db)):
    p = db.scalar(select(Product).where(Product.slug == slug, Product.status == "published"))
    if not p:
        raise HTTPException(404, "Product not found")
    rows = db.scalars(select(Review).where(Review.product_id == p.id, Review.is_approved.is_(True))).all()
    avg = (sum(r.rating for r in rows) / len(rows)) if rows else None
    return {"count": len(rows), "average": round(avg, 1) if avg else None,
            "reviews": [{"rating": r.rating, "body": r.body} for r in rows]}
