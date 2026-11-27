from datetime import datetime
from decimal import Decimal

from sqlalchemy import (
    JSON,
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import MONEY, Base, TimestampMixin, utcnow


class PricingRule(Base, TimestampMixin):
    """Resolution order: product > category > default. kind: fixed | markup_percent | margin_percent."""

    __tablename__ = "pricing_rules"
    __table_args__ = (
        CheckConstraint("scope in ('default','category','product')", name="ck_rule_scope"),
        CheckConstraint("kind in ('fixed','markup_percent','margin_percent')", name="ck_rule_kind"),
        CheckConstraint("value >= 0", name="ck_rule_value_nonneg"),
        Index("ix_rules_scope", "scope", "category_id", "product_id", "is_active"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    scope: Mapped[str] = mapped_column(String(16))
    category_id: Mapped[int | None] = mapped_column(ForeignKey("categories.id"))
    product_id: Mapped[int | None] = mapped_column(ForeignKey("products.id"))
    kind: Mapped[str] = mapped_column(String(20))
    value: Mapped[Decimal] = mapped_column(MONEY)
    operational_charge: Mapped[Decimal] = mapped_column(MONEY, default=Decimal(0))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)


class SourcingRequest(Base, TimestampMixin):
    __tablename__ = "sourcing_requests"
    id: Mapped[int] = mapped_column(primary_key=True)
    variant_id: Mapped[int] = mapped_column(ForeignKey("product_variants.id"), index=True)
    requested_by: Mapped[int] = mapped_column(ForeignKey("users.id"))
    status: Mapped[str] = mapped_column(String(20), default="open")  # open | submitted | closed
    notes: Mapped[str] = mapped_column(Text, default="")


class SourcingComparison(Base):
    """Immutable snapshot of what the engine showed staff, so recommendations stay traceable."""

    __tablename__ = "sourcing_comparisons"
    id: Mapped[int] = mapped_column(primary_key=True)
    request_id: Mapped[int | None] = mapped_column(ForeignKey("sourcing_requests.id"))
    variant_id: Mapped[int] = mapped_column(ForeignKey("product_variants.id"), index=True)
    generated_by: Mapped[int] = mapped_column(ForeignKey("users.id"))
    recommended_offer_id: Mapped[int | None] = mapped_column(ForeignKey("supplier_offers.id"))
    chosen_offer_id: Mapped[int | None] = mapped_column(ForeignKey("supplier_offers.id"))
    snapshot: Mapped[dict] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
