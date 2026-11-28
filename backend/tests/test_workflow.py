"""End-to-end business flow from brief section 21, plus security checks."""
from datetime import UTC, datetime, timedelta
from decimal import Decimal

from app.models import SupplierOffer

API = "/api/v1"


def setup_catalogue(client, staff):
    s, a = staff["sourcing_manager"], staff["administrator"]
    assert client.post(f"{API}/admin/pricing-rules", headers=a, json={"scope": "default", "kind": "fixed", "value": "400", "operational_charge": "50"}).status_code == 201
    cat = client.post(f"{API}/admin/categories", headers=s, json={"name": "Smartphones"}).json()["id"]
    prod = client.post(f"{API}/admin/products", headers=s, json={
        "name": "Galaxy A15", "brand": "Samsung", "model": "Galaxy A15", "model_number": "SM-A155F",
        "category_id": cat, "variants": [{"sku": "DEMO-A15-128-BLK", "storage_gb": 128, "ram_gb": 6, "colour": "Black", "condition": "new"}]})
    assert prod.status_code == 201, prod.text
    return prod.json()


def make_supplier(client, staff, name, location, province, price, transport, verify=True):
    s, a = staff["sourcing_manager"], staff["administrator"]
    sid = client.post(f"{API}/admin/suppliers", headers=s, json={"name": name, "location": location, "province": province, "reliability_score": "4"}).json()["id"]
    if verify:
        assert client.post(f"{API}/admin/suppliers/{sid}/verification", headers=s, json={"to_status": "pending"}).status_code == 200
        assert client.post(f"{API}/admin/suppliers/{sid}/verification", headers=a, json={"to_status": "verified"}).status_code == 200
    return sid


def add_offer(client, staff, sid, variant_id, price, transport="0", availability="in_stock", verified_at=None):
    body = {"variant_id": variant_id, "supplier_price": price, "transport_cost": transport, "availability": availability}
    if verified_at:
        body["verified_at"] = verified_at
    r = client.post(f"{API}/admin/suppliers/{sid}/offers", headers=staff["sourcing_manager"], json=body)
    assert r.status_code == 201, r.text
    return r.json()["id"]


def test_full_business_flow(client, staff, db):
    a, om = staff["administrator"], staff["order_manager"]
    prod = setup_catalogue(client, staff)
    vid = prod["variant_ids"][0]

    lusaka = make_supplier(client, staff, "DEMO Lusaka Mobile", "Lusaka", "Lusaka", "4500", "0")
    monze = make_supplier(client, staff, "DEMO Monze Phones", "Monze", "Southern", "4750", "0")
    online = make_supplier(client, staff, "DEMO Online Mart", "Online", "Lusaka", "4200", "0")
    o_l = add_offer(client, staff, lusaka, vid, "4500", "50")
    add_offer(client, staff, monze, vid, "4750", "80")
    o_o = add_offer(client, staff, online, vid, "4200", "600")  # cheaper sticker, dearer once shipped

    # Unpublished products are invisible
    assert client.get(f"{API}/catalog/products").json()["total"] == 0

    client.post(f"{API}/admin/products/{prod['id']}/submit", headers=staff["sourcing_manager"])
    cmp = client.get(f"{API}/admin/variants/{vid}/comparison", headers=staff["sourcing_manager"]).json()
    assert cmp["recommended_offer_id"] == o_l  # Lusaka wins on total acquisition cost, not sticker price
    assert Decimal(next(r for r in cmp["rows"] if r["offer_id"] == o_o)["acquisition_cost"]) > Decimal(next(r for r in cmp["rows"] if r["offer_id"] == o_l)["acquisition_cost"])

    # Sourcing manager cannot approve; administrator can
    assert client.post(f"{API}/admin/variants/{vid}/approve", headers=staff["sourcing_manager"], json={"offer_id": o_l}).status_code == 403
    ap = client.post(f"{API}/admin/variants/{vid}/approve", headers=a, json={"offer_id": o_l})
    assert ap.status_code == 200, ap.text
    assert ap.json()["acquisition_cost"] == "4600.00" and ap.json()["selling_price"] == "5000.00"
    assert ap.json()["expected_profit"] == "400.00"
    assert client.post(f"{API}/admin/products/{prod['id']}/publish", headers=a).status_code == 200

    # Storefront shows it, with no internal fields
    listing = client.get(f"{API}/catalog/products", params={"q": "samsung"}).json()
    assert listing["total"] == 1
    blob = str(listing).lower()
    for secret in ("cost", "profit", "supplier_price", "offer", "lusaka mobile"):
        assert secret not in blob.replace("sourcing_note", "")

    # Guest checkout: server computes price, ignoring any client price
    zone = client.get(f"{API}/delivery-zones").json()[0]
    body = {"items": [{"variant_id": vid, "quantity": 2, "unit_price": "1.00"}], "name": "Test Buyer", "email": "buyer@example.com",
            "phone": "0971234567", "fulfilment_method": "delivery", "delivery_zone_id": zone["id"],
            "address_line1": "Plot 1, Cairo Rd", "payment_method": "mobile_money", "terms_accepted": True}
    r = client.post(f"{API}/checkout", json=body)
    assert r.status_code == 201, r.text
    order = r.json()
    assert order["total"] == "10050.00" and order["subtotal"] == "10000.00" and order["delivery_fee"] == "50.00"
    ref = order["reference"]

    # Terms are mandatory
    assert client.post(f"{API}/checkout", json={**body, "terms_accepted": False}).status_code == 422

    admin_view = client.get(f"{API}/admin/orders", headers=om).json()[0]
    oid = admin_view["id"]
    assert admin_view["estimated_profit"] == "800.00"

    # Cannot confirm before verified payment
    assert client.post(f"{API}/admin/orders/{oid}/status", headers=om, json={"to_status": "confirmed"}).status_code == 409

    # Customer submits reference; duplicate reference rejected
    assert client.post(f"{API}/orders/{ref}/payment", json={"reference": "MM123456", "email": "buyer@example.com"}).status_code == 201
    assert client.post(f"{API}/orders/{ref}/payment", json={"reference": "MM123456", "email": "buyer@example.com"}).status_code == 409
    still = client.get(f"{API}/orders/track", params={"reference": ref, "email": "buyer@example.com"}).json()
    assert still["payment_status"] == "awaiting_verification"  # a customer claim is not payment

    pay_id = client.get(f"{API}/admin/orders/{oid}", headers=om).json()["payments"][0]["id"]
    assert client.post(f"{API}/admin/payments/{pay_id}/review", headers=staff["customer_support"], json={"approve": True}).status_code == 403
    assert client.post(f"{API}/admin/payments/{pay_id}/review", headers=om, json={"approve": True}).status_code == 200
    assert client.post(f"{API}/admin/payments/{pay_id}/review", headers=om, json={"approve": True}).status_code == 409  # no double processing

    def go(to):
        r = client.post(f"{API}/admin/orders/{oid}/status", headers=om, json={"to_status": to})
        assert r.status_code == 200, (to, r.text)

    go("confirmed")
    go("supplier_verification")
    assert client.post(f"{API}/admin/orders/{oid}/status", headers=om, json={"to_status": "reserved"}).status_code == 409  # no supplier yet
    assert client.post(f"{API}/admin/orders/{oid}/assign-offer", headers=om, json={"offer_id": o_l}).status_code == 200
    for step in ("reserved", "procurement", "ready_for_dispatch", "dispatched", "delivered"):
        go(step)
    assert client.post(f"{API}/admin/orders/{oid}/status", headers=om, json={"to_status": "completed"}).status_code == 409
    assert client.post(f"{API}/admin/orders/{oid}/expenses", headers=om, json={"description": "Taxi to supplier", "amount": "80"}).status_code == 201
    done = client.post(f"{API}/admin/orders/{oid}/complete", headers=om, json={"actual_acquisition_cost": "9200"})
    assert done.status_code == 200, done.text
    d = done.json()
    assert d["realized_profit"] == "770.00"  # 10050 - 9200 - 80
    assert d["estimated_profit"] == "800.00" and d["status"] == "completed"

    dash = client.get(f"{API}/admin/dashboard", headers=a).json()
    assert dash["completed_orders"] == 1 and dash["realized_profit"] == "770.00"


def test_unverified_or_expired_offers_cannot_price_products(client, staff):
    a = staff["administrator"]
    prod = setup_catalogue(client, staff)
    vid = prod["variant_ids"][0]
    unverified = make_supplier(client, staff, "DEMO Shady", "Lusaka", "Lusaka", "1", "0", verify=False)
    o1 = add_offer(client, staff, unverified, vid, "3000")
    client.post(f"{API}/admin/products/{prod['id']}/submit", headers=staff["sourcing_manager"])
    assert client.post(f"{API}/admin/variants/{vid}/approve", headers=a, json={"offer_id": o1}).status_code == 409

    ok = make_supplier(client, staff, "DEMO Stale", "Lusaka", "Lusaka", "1", "0")
    old = (datetime.now(UTC) - timedelta(days=30)).isoformat()
    o2 = add_offer(client, staff, ok, vid, "3000", verified_at=old)
    assert client.post(f"{API}/admin/variants/{vid}/approve", headers=a, json={"offer_id": o2}).status_code == 409
    o3 = add_offer(client, staff, ok, vid, "3000", availability="out_of_stock")
    assert client.post(f"{API}/admin/variants/{vid}/approve", headers=a, json={"offer_id": o3}).status_code == 409
    # Publishing an unapproved product is refused
    assert client.post(f"{API}/admin/products/{prod['id']}/publish", headers=a).status_code == 409


def test_cannot_price_below_cost(client, staff):
    a = staff["administrator"]
    prod = setup_catalogue(client, staff)
    vid = prod["variant_ids"][0]
    sid = make_supplier(client, staff, "DEMO Ok", "Lusaka", "Lusaka", "1", "0")
    o = add_offer(client, staff, sid, vid, "3000")
    client.post(f"{API}/admin/products/{prod['id']}/submit", headers=staff["sourcing_manager"])
    assert client.post(f"{API}/admin/variants/{vid}/approve", headers=a, json={"offer_id": o, "selling_price": "100"}).status_code == 422


def test_stale_supplier_offer_requires_reconfirmation_before_order(client, staff, db):
    a = staff["administrator"]
    product = setup_catalogue(client, staff)
    variant_id = product["variant_ids"][0]
    supplier_id = make_supplier(client, staff, "DEMO Lusaka Shop", "Lusaka", "Lusaka", "4500", "50")
    offer_id = add_offer(client, staff, supplier_id, variant_id, "4500", "50")

    client.post(f"{API}/admin/products/{product['id']}/submit", headers=staff["sourcing_manager"])
    assert client.post(f"{API}/admin/variants/{variant_id}/approve", headers=a, json={"offer_id": offer_id}).status_code == 200
    assert client.post(f"{API}/admin/products/{product['id']}/publish", headers=a).status_code == 200

    offer = db.get(SupplierOffer, offer_id)
    offer.verified_at = datetime.now(UTC) - timedelta(days=30)
    db.commit()

    listing = client.get(f"{API}/catalog/products").json()["items"][0]
    assert listing["category_slug"] == "smartphones"
    assert listing["price_from"] is None
    assert listing["variants"][0]["price"] is None
    assert listing["variants"][0]["availability"] == "reconfirmation_required"

    cart = client.post(f"{API}/cart/validate", json={"items": [{"variant_id": variant_id, "quantity": 1}]}).json()
    assert cart["all_available"] is False
    assert cart["lines"][0]["available"] is False

    zone = client.get(f"{API}/delivery-zones").json()[0]
    checkout = client.post(f"{API}/checkout", json={
        "items": [{"variant_id": variant_id, "quantity": 1}], "name": "Test Buyer", "email": "buyer@example.com",
        "phone": "0971234567", "fulfilment_method": "delivery", "delivery_zone_id": zone["id"],
        "address_line1": "Plot 1, Cairo Rd", "payment_method": "mobile_money", "terms_accepted": True,
    })
    assert checkout.status_code == 422
    assert "re-confirmed" in checkout.json()["detail"]


def test_offer_for_a_different_variant_is_rejected(client, staff):
    a, s = staff["administrator"], staff["sourcing_manager"]
    prod = setup_catalogue(client, staff)
    other = client.post(f"{API}/admin/products", headers=s, json={
        "name": "Galaxy A15 256", "brand": "Samsung", "model": "Galaxy A15", "model_number": "SM-A155F", "category_id": 1,
        "variants": [{"sku": "DEMO-A15-256-BLK", "storage_gb": 256, "ram_gb": 8, "colour": "Black"}]}).json()
    sid = make_supplier(client, staff, "DEMO Ok", "Lusaka", "Lusaka", "1", "0")
    wrong = add_offer(client, staff, sid, other["variant_ids"][0], "3000")
    client.post(f"{API}/admin/products/{prod['id']}/submit", headers=s)
    assert client.post(f"{API}/admin/variants/{prod['variant_ids'][0]}/approve", headers=a, json={"offer_id": wrong}).status_code == 422


def test_security_and_rbac(client, staff, db):
    # Registration cannot grant a role
    r = client.post(f"{API}/auth/register", json={"email": "evil@example.com", "password": "LongPassword123", "full_name": "Evil", "role": "super_admin", "role_id": 1})
    assert r.status_code == 201 and r.json()["user"]["role"] == "customer" and r.json()["user"]["permissions"] == []
    cust = {"Authorization": f"Bearer {r.json()['token']}"}
    for path in ("/admin/orders", "/admin/dashboard", "/admin/suppliers", "/admin/products"):
        assert client.get(API + path, headers=cust).status_code == 403
        assert client.get(API + path).status_code == 401
    assert client.get(API + "/admin/orders", headers={"Authorization": "Bearer garbage"}).status_code == 401
    # Support staff cannot move orders; sourcing cannot verify suppliers
    assert client.post(f"{API}/admin/orders/1/status", headers=staff["customer_support"], json={"to_status": "confirmed"}).status_code in (403,)
    sid = client.post(f"{API}/admin/suppliers", headers=staff["sourcing_manager"], json={"name": "DEMO X", "location": "Choma", "province": "Southern"}).json()["id"]
    client.post(f"{API}/admin/suppliers/{sid}/verification", headers=staff["sourcing_manager"], json={"to_status": "pending"})
    assert client.post(f"{API}/admin/suppliers/{sid}/verification", headers=staff["sourcing_manager"], json={"to_status": "verified"}).status_code == 403
    # verification status cannot be smuggled in through PATCH
    client.patch(f"{API}/admin/suppliers/{sid}", headers=staff["sourcing_manager"], json={"verification_status": "verified"})
    assert client.get(f"{API}/admin/suppliers", headers=staff["sourcing_manager"], params={"status": "verified"}).json() == []


def test_order_privacy_and_login_hardening(client, staff, db):
    assert client.get(f"{API}/orders/track", params={"reference": "KC-NOPE", "email": "x@example.com"}).status_code == 404
    for _ in range(8):
        client.post(f"{API}/auth/login", json={"email": "root@kitecommerce.com", "password": "wrong-password"})
    assert client.post(f"{API}/auth/login", json={"email": "root@kitecommerce.com", "password": "wrong-password"}).status_code == 429
