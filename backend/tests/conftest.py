import os

os.environ["ENVIRONMENT"] = "test"
os.environ["DATABASE_URL"] = "sqlite://"

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.db import get_db
from app.core.security import hash_password, login_limiter
from app.main import app
from app.models import Base, DeliveryZone, Role, User
from app.services.rbac import seed_rbac


@pytest.fixture()
def db():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine, expire_on_commit=False)
    with Session() as s:
        seed_rbac(s)
        s.add_all([DeliveryZone(name="Lusaka", province="Lusaka", delivery_fee="50.00"),
                   DeliveryZone(name="Monze", province="Southern", delivery_fee="120.00"),
                   DeliveryZone(name="Choma", province="Southern", delivery_fee="140.00")])
        s.commit()
        yield s


@pytest.fixture()
def client(db):
    login_limiter.reset()

    def override():
        yield db

    app.dependency_overrides[get_db] = override
    yield TestClient(app)
    app.dependency_overrides.clear()


def make_user(db, email, role=None, password="CorrectHorse123"):
    r = db.scalar(select(Role).where(Role.name == role)) if role else None
    u = User(email=email, password_hash=hash_password(password), full_name=email.split("@")[0].title(),
             role_id=r.id if r else None, email_verified=True)
    db.add(u)
    db.commit()
    return u


def login(client, email, password="CorrectHorse123"):
    r = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['token']}"}


@pytest.fixture()
def staff(db, client):
    roles = {"super_admin": "root@kitecommerce.com", "administrator": "admin@kitecommerce.com",
             "sourcing_manager": "sourcing@kitecommerce.com", "order_manager": "orders@kitecommerce.com",
             "customer_support": "support@kitecommerce.com"}
    out = {}
    for role, email in roles.items():
        make_user(db, email, role)
        out[role] = login(client, email)
    return out
