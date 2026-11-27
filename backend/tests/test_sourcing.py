from datetime import UTC, datetime, timedelta
from decimal import Decimal

from app.models import Product, ProductVariant, SupplierOffer
from app.services.sourcing import (
    DUE,
    EXPIRED,
    FRESH,
    UNAVAILABLE,
    offer_freshness,
    variants_match,
)


def offer(**kw):
    base = dict(supplier_id=1, variant_id=1, supplier_price=Decimal(1), availability="in_stock",
                verified_at=datetime.now(UTC), is_active=True)
    base.update(kw)
    return SupplierOffer(**base)


def test_freshness_windows():
    now = datetime.now(UTC)
    assert offer_freshness(offer(verified_at=now - timedelta(days=1)), now) == FRESH
    assert offer_freshness(offer(verified_at=now - timedelta(days=5)), now) == DUE
    assert offer_freshness(offer(verified_at=now - timedelta(days=9)), now) == EXPIRED
    assert offer_freshness(offer(review_by=now - timedelta(hours=1)), now) == EXPIRED
    assert offer_freshness(offer(availability="out_of_stock"), now) == UNAVAILABLE
    assert offer_freshness(offer(availability="unknown"), now) == UNAVAILABLE


def test_naive_datetimes_treated_as_utc():
    naive = (datetime.now(UTC) - timedelta(days=1)).replace(tzinfo=None)
    assert offer_freshness(offer(verified_at=naive)) == FRESH


def _pv(storage=128, ram=6, colour="Black", cond="new", model="Galaxy A15"):
    p = Product(brand="Samsung", model=model, model_number="SM-A155F")
    v = ProductVariant(storage_gb=storage, ram_gb=ram, colour=colour, condition=cond)
    return p, v


def test_matching_requires_every_spec():
    assert variants_match(_pv(), _pv(colour=" black "))
    assert not variants_match(_pv(), _pv(storage=256))
    assert not variants_match(_pv(), _pv(ram=8))
    assert not variants_match(_pv(), _pv(cond="refurbished"))
    assert not variants_match(_pv(), _pv(model="Galaxy A15 5G"))
