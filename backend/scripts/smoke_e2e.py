"""Live HTTP smoke test of the whole business flow against a running API.
Usage: API=http://localhost:8000 ADMIN_EMAIL=... ADMIN_PASSWORD=... python -m scripts.smoke_e2e
Creates clearly labelled SMOKE records; run only against a dev/staging database."""
import os
import sys

import httpx

API = os.environ.get("API", "http://localhost:8000") + "/api/v1"
EMAIL, PW = os.environ["ADMIN_EMAIL"], os.environ["ADMIN_PASSWORD"]


def ok(r, code=(200, 201)):
    if r.status_code not in code:
        sys.exit(f"FAIL {r.request.method} {r.request.url} -> {r.status_code} {r.text[:300]}")
    return r.json()


def main() -> None:
    c = httpx.Client(timeout=20)
    tok = ok(c.post(f"{API}/auth/login", json={"email": EMAIL, "password": PW}))["token"]
    h = {"Authorization": f"Bearer {tok}"}
    import secrets
    tag = secrets.token_hex(3).upper()
    cats = ok(c.get(f"{API}/catalog/categories"))
    cat = cats[0]["id"] if cats else ok(c.post(f"{API}/admin/categories", headers=h, json={"name": "Smartphones"}))["id"]
    if not c.get(f"{API}/admin/pricing/quote", headers=h).status_code:
        pass
    ok(c.post(f"{API}/admin/pricing-rules", headers=h, json={"scope": "default", "kind": "fixed", "value": "400", "operational_charge": "50"}))
    prod = ok(c.post(f"{API}/admin/products", headers=h, json={"name": f"SMOKE Phone {tag}", "brand": "Smoke", "model": f"S{tag}", "category_id": cat,
              "variants": [{"sku": f"SMOKE-{tag}", "storage_gb": 128, "ram_gb": 6, "colour": "Black", "condition": "new"}]}))
    vid = prod["variant_ids"][0]
    sid = ok(c.post(f"{API}/admin/suppliers", headers=h, json={"name": f"SMOKE Supplier {tag}", "location": "Lusaka", "province": "Lusaka", "reliability_score": "4"}))["id"]
    ok(c.post(f"{API}/admin/suppliers/{sid}/verification", headers=h, json={"to_status": "pending"}))
    ok(c.post(f"{API}/admin/suppliers/{sid}/verification", headers=h, json={"to_status": "verified"}))
    offer = ok(c.post(f"{API}/admin/suppliers/{sid}/offers", headers=h, json={"variant_id": vid, "supplier_price": "4500", "transport_cost": "50", "availability": "in_stock"}))["id"]
    ok(c.post(f"{API}/admin/products/{prod['id']}/submit", headers=h))
    cmp = ok(c.get(f"{API}/admin/variants/{vid}/comparison", headers=h))
    assert cmp["recommended_offer_id"] == offer
    ap = ok(c.post(f"{API}/admin/variants/{vid}/approve", headers=h, json={"offer_id": offer}))
    assert ap["selling_price"] == "5000.00", ap
    ok(c.post(f"{API}/admin/products/{prod['id']}/publish", headers=h))
    assert any(p["id"] == prod["id"] for p in ok(c.get(f"{API}/catalog/products", params={"q": "smoke"}))["items"])
    zones = ok(c.get(f"{API}/delivery-zones"))
    if not zones:
        ok(c.post(f"{API}/admin/delivery-zones", headers=h, json={"name": "Lusaka", "province": "Lusaka", "delivery_fee": "50"}))
        zones = ok(c.get(f"{API}/delivery-zones"))
    order = ok(c.post(f"{API}/checkout", json={"items": [{"variant_id": vid, "quantity": 1}], "name": "Smoke Buyer", "email": f"smoke{tag}@example.com",
               "phone": "0971234567", "fulfilment_method": "delivery", "delivery_zone_id": zones[0]["id"], "address_line1": "1 Test Rd",
               "payment_method": "mobile_money", "terms_accepted": True}))
    ref = order["reference"]
    ok(c.post(f"{API}/orders/{ref}/payment", json={"reference": f"MM{tag}99", "email": f"smoke{tag}@example.com"}))
    oid = next(o["id"] for o in ok(c.get(f"{API}/admin/orders", headers=h, params={"q": ref})))
    pid = ok(c.get(f"{API}/admin/orders/{oid}", headers=h))["payments"][0]["id"]
    ok(c.post(f"{API}/admin/payments/{pid}/review", headers=h, json={"approve": True}))
    for s in ("confirmed", "supplier_verification"):
        ok(c.post(f"{API}/admin/orders/{oid}/status", headers=h, json={"to_status": s}))
    ok(c.post(f"{API}/admin/orders/{oid}/assign-offer", headers=h, json={"offer_id": offer}))
    for s in ("reserved", "procurement", "ready_for_dispatch", "dispatched", "delivered"):
        ok(c.post(f"{API}/admin/orders/{oid}/status", headers=h, json={"to_status": s}))
    ok(c.post(f"{API}/admin/orders/{oid}/expenses", headers=h, json={"description": "Taxi", "amount": "40"}))
    done = ok(c.post(f"{API}/admin/orders/{oid}/complete", headers=h, json={"actual_acquisition_cost": "4550"}))
    print("OK full flow:", ref, "estimated", done["estimated_profit"], "realized", done["realized_profit"])


main()
