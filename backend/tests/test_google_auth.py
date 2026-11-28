from types import SimpleNamespace

import pytest
from google.auth.exceptions import TransportError
from sqlalchemy import func, select

from app.api import auth
from app.core.security import hash_password
from app.models import CustomerProfile, User
from app.services import google_identity
from app.services.google_identity import (
    GoogleIdentity,
    GoogleIdentityUnavailable,
    InvalidGoogleCredential,
)


def add_user(db, email):
    user = User(email=email, password_hash=hash_password("CorrectHorse123"), full_name=email.split("@")[0].title())
    db.add(user)
    db.commit()
    return user


def configure_google(monkeypatch, identity=None):
    monkeypatch.setattr(
        auth,
        "get_settings",
        lambda: SimpleNamespace(
            google_client_id="test-client-id",
            login_max_attempts=8,
            login_window_seconds=300,
        ),
    )
    if identity:
        monkeypatch.setattr(auth, "verify_google_credential", lambda credential, client_id: identity)


def test_google_sign_in_creates_customer_and_session(client, db, monkeypatch):
    configure_google(monkeypatch, GoogleIdentity("google-123", "new@example.com", "New Customer"))

    response = client.post("/api/v1/auth/google", json={"credential": "google-id-token"})

    assert response.status_code == 200
    data = response.json()
    user = db.scalar(select(User).where(User.email == "new@example.com"))
    assert user is not None
    assert user.google_sub == "google-123"
    assert user.email_verified is True
    assert user.role_id is None
    assert db.scalar(select(CustomerProfile).where(CustomerProfile.user_id == user.id)) is not None
    assert data["user"]["id"] == user.id
    assert client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {data['token']}"}).status_code == 200


def test_google_sign_in_links_verified_email_to_existing_account(client, db, monkeypatch):
    user = add_user(db, "existing@example.com")
    user.email_verified = False
    db.commit()
    configure_google(monkeypatch, GoogleIdentity("google-existing", user.email, "Changed Name"))

    response = client.post("/api/v1/auth/google", json={"credential": "google-id-token"})

    assert response.status_code == 200
    assert response.json()["user"]["id"] == user.id
    assert db.scalar(select(func.count(User.id)).where(User.email == user.email)) == 1
    assert user.google_sub == "google-existing"
    assert user.email_verified is True


def test_google_sign_in_rejects_an_identity_already_linked_to_another_account(client, db, monkeypatch):
    user = add_user(db, "linked@example.com")
    user.google_sub = "different-google-account"
    db.commit()
    configure_google(monkeypatch, GoogleIdentity("google-123", user.email, user.full_name))

    response = client.post("/api/v1/auth/google", json={"credential": "google-id-token"})

    assert response.status_code == 409
    assert user.google_sub == "different-google-account"


def test_google_sign_in_rejects_inactive_accounts(client, db, monkeypatch):
    user = add_user(db, "inactive@example.com")
    user.is_active = False
    db.commit()
    configure_google(monkeypatch, GoogleIdentity("google-123", user.email, user.full_name))

    response = client.post("/api/v1/auth/google", json={"credential": "google-id-token"})

    assert response.status_code == 403
    assert user.google_sub is None


def test_google_sign_in_reports_missing_configuration(client, monkeypatch):
    monkeypatch.setattr(
        auth,
        "get_settings",
        lambda: SimpleNamespace(google_client_id=None),
    )

    response = client.post("/api/v1/auth/google", json={"credential": "google-id-token"})

    assert response.status_code == 503


def test_google_sign_in_maps_invalid_credentials_to_unauthorized(client, monkeypatch):
    configure_google(monkeypatch)

    def reject(credential, client_id):
        raise InvalidGoogleCredential

    monkeypatch.setattr(auth, "verify_google_credential", reject)
    response = client.post("/api/v1/auth/google", json={"credential": "invalid"})

    assert response.status_code == 401


def test_google_sign_in_reports_provider_outage(client, monkeypatch):
    configure_google(monkeypatch)

    def fail(credential, client_id):
        raise GoogleIdentityUnavailable

    monkeypatch.setattr(auth, "verify_google_credential", fail)
    response = client.post("/api/v1/auth/google", json={"credential": "google-id-token"})

    assert response.status_code == 503


def test_google_credential_verification_requires_a_verified_email(monkeypatch):
    monkeypatch.setattr(
        google_identity,
        "verify_oauth2_token",
        lambda credential, request, audience: {
            "iss": "https://accounts.google.com",
            "sub": "google-123",
            "email": "Person@Example.com",
            "email_verified": False,
        },
    )

    with pytest.raises(InvalidGoogleCredential):
        google_identity.verify_google_credential("credential", "client-id")


def test_google_credential_verification_returns_normalized_identity(monkeypatch):
    def verify(credential, request, audience):
        assert audience == "client-id"
        return {
            "iss": "accounts.google.com",
            "sub": "google-123",
            "email": "Person@Example.com",
            "email_verified": True,
            "name": "  Person Example ",
        }

    monkeypatch.setattr(google_identity, "verify_oauth2_token", verify)

    identity = google_identity.verify_google_credential("credential", "client-id")

    assert identity == GoogleIdentity("google-123", "person@example.com", "Person Example")


def test_google_credential_verification_surfaces_google_transport_errors(monkeypatch):
    def fail(*args, **kwargs):
        raise TransportError("Google unavailable")

    monkeypatch.setattr(google_identity, "verify_oauth2_token", fail)

    with pytest.raises(GoogleIdentityUnavailable):
        google_identity.verify_google_credential("credential", "client-id")
