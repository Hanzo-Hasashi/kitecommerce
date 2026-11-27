from datetime import datetime
from decimal import Decimal

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import MONEY, Base, SoftDeleteMixin, TimestampMixin, utcnow

SUPPLIER_TYPES = ("local_shop", "online", "distributor", "wholesale", "other")
VERIFICATION_STATUSES = ("unverified", "pending", "verified", "suspended", "rejected")
AVAILABILITY = ("in_stock", "limited", "out_of_stock", "unknown")


class Supplier(Base, TimestampMixin, SoftDeleteMixin):
    __tablename__ = "suppliers"
    __table_args__ = (
        CheckConstraint("verification_status in ('unverified','pending','verified','suspended','rejected')", name="ck_supplier_status"),
        CheckConstraint("reliability_score between 0 and 5", name="ck_supplier_reliability"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(160), index=True)
    business_name: Mapped[str | None] = mapped_column(String(200))
    contact_person: Mapped[str | None] = mapped_column(String(160))
    phone: Mapped[str | None] = mapped_column(String(32))
    email: Mapped[str | None] = mapped_column(String(255))
    location: Mapped[str] = mapped_column(String(160))
    province: Mapped[str] = mapped_column(String(80))
    supplier_type: Mapped[str] = mapped_column(String(24), default="local_shop")
    website: Mapped[str | None] = mapped_column(String(255))
    verification_status: Mapped[str] = mapped_column(String(16), default="unverified", index=True)
    reliability_score: Mapped[Decimal] = mapped_column(MONEY, default=Decimal(0))  # 0-5, set manually by staff
    reliability_notes: Mapped[str] = mapped_column(Text, default="")
    payment_requirements: Mapped[str] = mapped_column(Text, default="")
    delivery_capabilities: Mapped[str] = mapped_column(Text, default="")
    operating_info: Mapped[str] = mapped_column(Text, default="")
    internal_notes: Mapped[str] = mapped_column(Text, default="")
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False)


class SupplierContact(Base, TimestampMixin):
    __tablename__ = "supplier_contacts"
    id: Mapped[int] = mapped_column(primary_key=True)
    supplier_id: Mapped[int] = mapped_column(ForeignKey("suppliers.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(160))
    role: Mapped[str | None] = mapped_column(String(80))
    phone: Mapped[str | None] = mapped_column(String(32))
    email: Mapped[str | None] = mapped_column(String(255))


class SupplierVerificationRecord(Base):
    __tablename__ = "supplier_verification_records"
    id: Mapped[int] = mapped_column(primary_key=True)
    supplier_id: Mapped[int] = mapped_column(ForeignKey("suppliers.id", ondelete="CASCADE"), index=True)
    from_status: Mapped[str] = mapped_column(String(16))
    to_status: Mapped[str] = mapped_column(String(16))
    actor_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    notes: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class SupplierOffer(Base, TimestampMixin):
    __tablename__ = "supplier_offers"
    __table_args__ = (
        CheckConstraint("supplier_price >= 0", name="ck_offer_price_nonneg"),
        CheckConstraint("availability in ('in_stock','limited','out_of_stock','unknown')", name="ck_offer_availability"),
        Index("ix_offers_variant_active", "variant_id", "is_active"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    supplier_id: Mapped[int] = mapped_column(ForeignKey("suppliers.id"), index=True)
    variant_id: Mapped[int] = mapped_column(ForeignKey("product_variants.id"))
    supplier_price: Mapped[Decimal] = mapped_column(MONEY)
    currency: Mapped[str] = mapped_column(String(3), default="ZMW")
    availability: Mapped[str] = mapped_column(String(16), default="unknown")
    verified_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    review_by: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    transport_cost: Mapped[Decimal] = mapped_column(MONEY, default=Decimal(0))
    delivery_charge: Mapped[Decimal] = mapped_column(MONEY, default=Decimal(0))
    transaction_cost: Mapped[Decimal] = mapped_column(MONEY, default=Decimal(0))
    other_expenses: Mapped[Decimal] = mapped_column(MONEY, default=Decimal(0))
    expected_lead_days: Mapped[int | None] = mapped_column(Integer)
    internal_notes: Mapped[str] = mapped_column(Text, default="")
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    recorded_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"))
