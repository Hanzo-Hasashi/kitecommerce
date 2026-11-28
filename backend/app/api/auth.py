import secrets

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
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
from app.services.google_identity import (
    GoogleIdentityUnavailable,
    InvalidGoogleCredential,
    verify_google_credential,
)

router = APIRouter(prefix="/auth", tags=["auth"])


class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=10, max_length=128)
    full_name: str = Field(min_length=2, max_length=160)
    phone: str | None = Field(default=None, max_length=32)


class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(max_length=128)


class GoogleSignInIn(BaseModel):
    credential: str = Field(min_length=1, max_length=8192)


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


@router.post("/google")
def google_sign_in(body: GoogleSignInIn, request: Request, db: Session = Depends(get_db)):
    settings = get_settings()
    if not settings.google_client_id:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Google sign-in is not configured")

    host = request.client.host if request.client else "unknown"
    if not login_limiter.allow(
        f"google:{host}", settings.login_max_attempts, settings.login_window_seconds
    ):
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "Too many attempts. Try again later.")

    try:
        identity = verify_google_credential(body.credential, settings.google_client_id)
    except InvalidGoogleCredential:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Google sign-in could not be verified") from None
    except GoogleIdentityUnavailable:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Google sign-in is temporarily unavailable") from None

    user = db.scalar(select(User).where(User.google_sub == identity.sub))
    if user is None:
        user = db.scalar(select(User).where(User.email == identity.email))

    if user:
        if user.deleted_at or not user.is_active:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "This account is unavailable")
        if user.google_sub and user.google_sub != identity.sub:
            raise HTTPException(status.HTTP_409_CONFLICT, "This email is linked to a different Google account")
        if not user.google_sub:
            user.google_sub = identity.sub
            audit(db, user.id, "user.google_linked", "user", user.id)
        user.email_verified = True
    else:
        user = User(
            email=identity.email,
            google_sub=identity.sub,
            password_hash=hash_password(secrets.token_urlsafe(48)),
            full_name=identity.name,
            email_verified=True,
        )
        db.add(user)
        db.flush()
        db.add(CustomerProfile(user_id=user.id))
        audit(db, user.id, "user.google_registered", "user", user.id)

    audit(db, user.id, "user.google_signed_in", "user", user.id)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        linked_user = db.scalar(select(User).where(User.google_sub == identity.sub))
        if not linked_user:
            raise HTTPException(status.HTTP_409_CONFLICT, "An account with this email already exists") from None
        if linked_user.deleted_at or not linked_user.is_active:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "This account is unavailable") from None
        user = linked_user

    return {"token": create_access_token(user.id), "user": user_out(user)}


@router.get("/me")
def me(user: User = Depends(current_user)):
    return user_out(user)
