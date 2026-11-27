"""Development-only demo data. Every record is labelled DEMO. Refuses to run in production."""
from datetime import UTC, datetime
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.db import get_engine
from app.models import (
    Category,
    DeliveryZone,
    PricingRule,
    Product,
    ProductVariant,
    Supplier,
    SupplierOffer,
)
from app.services.rbac import seed_rbac

CATEGORIES = ["Smartphones", "Feature Phones", "Tablets", "Laptops", "Phone Accessories", "Computer Accessories"]
ZONES = [("Lusaka", "Lusaka", "50"), ("Monze", "Southern", "120"), ("Choma", "Southern", "140")]


def main() -> None:
    if get_settings().environment == "production":
        raise SystemExit("Refusing to seed demo data in production")
    with Session(get_engine()) as db:
        seed_rbac(db)
        for i, name in enumerate(CATEGORIES):
            if not db.scalar(select(Category).where(Category.name == name)):
                db.add(Category(name=name, slug=name.lower().replace(" ", "-"), sort_order=i))
        for name, prov, fee in ZONES:
            if not db.scalar(select(DeliveryZone).where(DeliveryZone.name == name)):
                db.add(DeliveryZone(name=name, province=prov, delivery_fee=Decimal(fee)))
        if not db.scalar(select(PricingRule).where(PricingRule.scope == "default")):
            db.add(PricingRule(scope="default", kind="markup_percent", value=Decimal(10), operational_charge=Decimal(30)))
        db.flush()
        if not db.scalar(select(Supplier).where(Supplier.is_demo.is_(True))):
            cat = db.scalar(select(Category).where(Category.name == "Smartphones"))
            p = Product(name="DEMO Galaxy A15", slug="samsung-demo-galaxy-a15", brand="Samsung", model="Galaxy A15",
                        category_id=cat.id, status="draft", description="DEMO record, not a real listing.")
            p.variants.append(ProductVariant(sku="DEMO-A15-128-BLK", storage_gb=128, ram_gb=6, colour="Black"))
            db.add(p)
            db.flush()
            v = p.variants[0]
            for name, loc, prov, price, transport in [("DEMO Lusaka Mobile", "Lusaka", "Lusaka", "4500", "50"),
                                                      ("DEMO Monze Phones", "Monze", "Southern", "4750", "80"),
                                                      ("DEMO Choma Gadgets", "Choma", "Southern", "4650", "90")]:
                s = Supplier(name=name, location=loc, province=prov, is_demo=True, verification_status="unverified")
                db.add(s)
                db.flush()
                db.add(SupplierOffer(supplier_id=s.id, variant_id=v.id, supplier_price=Decimal(price), transport_cost=Decimal(transport),
                                     availability="in_stock", verified_at=datetime.now(UTC), internal_notes="DEMO"))
        db.commit()
    print("Demo data seeded (all supplier records are DEMO and unverified)")


if __name__ == "__main__":
    main()
