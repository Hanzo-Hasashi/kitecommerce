import io

from PIL import Image

from app.core.security import create_purpose_token
from app.models import Notification, User
from tests.conftest import login, make_user
from tests.test_workflow import API, add_offer, make_supplier, setup_catalogue


def _published(client, staff):
    prod = setup_catalogue(client, staff)
    vid = prod["variant_ids"][0]
    sid = make_supplier(client, staff, "DEMO S", "Lusaka", "Lusaka", "1", "0")
    o = add_offer(client, staff, sid, vid, "4500", "50")
    client.post(f"{API}/admin/products/{prod['id']}/submit", headers=staff["sourcing_manager"])
    client.post(f"{API}/admin/variants/{vid}/approve", headers=staff["administrator"], json={"offer_id": o})
    client.post(f"{API}/admin/products/{prod['id']}/publish", headers=staff["administrator"])
    return prod, vid


def test_cart_validate_ignores_client_prices_and_flags_unavailable(client, staff):
    _, vid = _published(client, staff)
    r = client.post(f"{API}/cart/validate", json={"items": [{"variant_id": vid, "quantity": 2}, {"variant_id": 9999, "quantity": 1}]}).json()
    assert r["all_available"] is False and r["subtotal"] == "10000.00"
    assert client.post(f"{API}/cart/validate", json={"items": [{"variant_id": vid, "quantity": 11}]}).status_code == 422


def test_image_upload_validation(client, staff):
    prod, _ = _published(client, staff)
    h = staff["sourcing_manager"]
    buf = io.BytesIO()
    Image.new("RGB", (40, 40), "blue").save(buf, "PNG")
    ok = client.post(f"{API}/admin/products/{prod['id']}/images", headers=h, files={"file": ("a.png", buf.getvalue(), "image/png")})
    assert ok.status_code == 201 and ok.json()["url"].endswith(".webp")
    bad = client.post(f"{API}/admin/products/{prod['id']}/images", headers=h, files={"file": ("a.png", b"<script>alert(1)</script>", "image/png")})
    assert bad.status_code == 422
    pub = client.get(f"{API}/catalog/products/{prod['slug']}").json()
    assert len(pub["images"]) == 1 and pub["images"][0]["main"] is True


def test_password_reset_is_single_use(client, db):
    u = make_user(db, "reset@kitecommerce.com")
    tok = create_purpose_token(u.id, "reset", 30, u.password_hash[-12:])
    assert client.post(f"{API}/auth/reset-password", json={"token": tok, "password": "BrandNewPassword1"}).status_code == 200
    assert client.post(f"{API}/auth/reset-password", json={"token": tok, "password": "AnotherPassword22"}).status_code == 400
    login(client, "reset@kitecommerce.com", "BrandNewPassword1")
    assert client.post(f"{API}/auth/reset-password", json={"token": "junk", "password": "AnotherPassword22"}).status_code == 400


def test_forgot_password_does_not_reveal_accounts(client, db):
    make_user(db, "real@kitecommerce.com")
    a = client.post(f"{API}/auth/forgot-password", json={"email": "real@kitecommerce.com"})
    b = client.post(f"{API}/auth/forgot-password", json={"email": "nobody@kitecommerce.com"})
    assert a.json() == b.json()
    assert db.query(Notification).filter_by(template="password_reset").count() == 1


def test_support_flow(client, staff, db):
    t = client.post(f"{API}/support/tickets", json={"email": "c@example.com", "subject": "Where is my phone", "message": "Any news please"}).json()
    assert t["reference"].startswith("TK-")
    admin_list = client.get(f"{API}/admin/support/tickets", headers=staff["customer_support"]).json()
    r = client.post(f"{API}/admin/support/tickets/{admin_list[0]['id']}/reply", headers=staff["customer_support"], json={"body": "On its way"})
    assert r.status_code == 200 and r.json()["messages"][-1]["is_staff"]
    assert client.get(f"{API}/admin/support/tickets", headers=staff["sourcing_manager"]).status_code == 403
    assert db.query(Notification).filter_by(template="support_reply").count() == 1


def test_user_management_rules(client, staff, db):
    reg = client.post(f"{API}/auth/register", json={"email": "cust@example.com", "password": "LongPassword123", "full_name": "Cust"}).json()
    uid = reg["user"]["id"]
    assert client.post(f"{API}/admin/users/{uid}/role", headers=staff["administrator"], json={"role": "administrator"}).status_code == 403
    assert client.post(f"{API}/admin/users/{uid}/role", headers=staff["super_admin"], json={"role": "order_manager"}).status_code == 200
    assert client.post(f"{API}/admin/users/{uid}/status", headers=staff["super_admin"], json={"is_active": False}).status_code == 200
    assert client.post(f"{API}/auth/login", json={"email": "cust@example.com", "password": "LongPassword123"}).status_code == 401
    me = db.query(User).filter_by(email="root@kitecommerce.com").one()
    assert client.post(f"{API}/admin/users/{me.id}/role", headers=staff["super_admin"], json={"role": None}).status_code == 409


def test_reports_and_csv(client, staff):
    h = staff["administrator"]
    r = client.get(f"{API}/admin/reports/summary", headers=h).json()
    assert r["orders_total"] == 0 and r["revenue"] == "0" and "net_profit" in r
    assert client.get(f"{API}/admin/reports/summary", headers=h, params={"date_from": "nope"}).status_code == 422
    csv = client.get(f"{API}/admin/reports/export.csv", headers=h, params={"kind": "orders"})
    assert csv.status_code == 200 and csv.text.startswith("reference,")
    assert client.get(f"{API}/admin/reports/summary", headers=staff["customer_support"]).status_code == 403


def test_zone_fee_configurable(client, staff):
    z = client.get(f"{API}/admin/delivery-zones", headers=staff["administrator"]).json()[0]
    body = {"name": z["name"], "province": z["province"], "delivery_fee": "75.00"}
    assert client.patch(f"{API}/admin/delivery-zones/{z['id']}", headers=staff["administrator"], json=body).status_code == 200
    assert next(x for x in client.get(f"{API}/delivery-zones").json() if x["id"] == z["id"])["delivery_fee"] == "75.00"
