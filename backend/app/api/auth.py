from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import current_user
from app.core.config import get_settings
from app.core.db import get_db
from app.core.security import (
    create_access_token,
    hash_password,
    login_limiter,
    verify_password,
)
from app.models import CustomerProfile, User
from app.services.audit import audit

router = APIRouter(prefix="/auth", tags=["auth"])


class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=10, max_length=128)
    full_name: str = Field(min_length=2, max_length=160)
    phone: str | None = Field(default=None, max_length=32)


class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(max_length=128)


def user_out(u: User) -> dict:
    return {"id": u.id, "email": u.email, "full_name": u.full_name, "phone": u.phone,
            "role": u.role.name if u.role else "customer", "permissions": sorted(u.permissions),
            "email_verified": u.email_verified}


@router.post("/register", status_code=201)
def register(body: RegisterIn, db: Session = Depends(get_db)):
    email = body.email.lower()
    if db.scalar(select(User).where(User.email == email)):
        raise HTTPException(status.HTTP_409_CONFLICT, "An account with this email already exists")
    # role_id is never accepted from the client: self-registration always yields a customer.
    user = User(email=email, password_hash=hash_password(body.password), full_name=body.full_name, phone=body.phone)
    db.add(user)
    db.flush()
    db.add(CustomerProfile(user_id=user.id))
    audit(db, user.id, "user.registered", "user", user.id)
    db.commit()
    return {"token": create_access_token(user.id), "user": user_out(user)}


@router.post("/login")
def login(body: LoginIn, request: Request, db: Session = Depends(get_db)):
    s = get_settings()
    key = f"{request.client.host if request.client else 'unknown'}:{body.email.lower()}"
    if not login_limiter.allow(key, s.login_max_attempts, s.login_window_seconds):
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "Too many attempts. Try again later.")
    user = db.scalar(select(User).where(User.email == body.email.lower()))
    # Same error for unknown user and wrong password so accounts cannot be enumerated.
    if not user or user.deleted_at or not user.is_active or not verify_password(body.password, user.password_hash):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid email or password")
    return {"token": create_access_token(user.id), "user": user_out(user)}


@router.get("/me")
def me(user: User = Depends(current_user)):
    return user_out(user)
