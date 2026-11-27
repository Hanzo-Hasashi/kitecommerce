"""Pricing engine. Decimal arithmetic only; never floats.

Definitions (brief section 3, step 4):
  acquisition_cost = supplier_price + transport + delivery_charge + transaction_cost + other_expenses
                     + operational_charge
  selling_price    = acquisition_cost + profit
  profit           = selling_price - acquisition_cost
  margin_percent   = profit / selling_price * 100
"""
from dataclasses import dataclass
from decimal import ROUND_CEILING, ROUND_HALF_UP, Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import PricingRule, SupplierOffer

CENT = Decimal("0.01")
ZERO = Decimal(0)
HUNDRED = Decimal(100)


def money(value: Decimal | int | str) -> Decimal:
    return Decimal(value).quantize(CENT, rounding=ROUND_HALF_UP)


@dataclass(frozen=True)
class Rule:
    kind: str  # fixed | markup_percent | margin_percent
    value: Decimal
    operational_charge: Decimal = ZERO


@dataclass(frozen=True)
class PriceQuote:
    supplier_cost: Decimal
    sourcing_costs: Decimal
    operational_charge: Decimal
    acquisition_cost: Decimal
    profit: Decimal
    selling_price: Decimal
    margin_percent: Decimal
    rule_kind: str
    rule_value: Decimal

    def as_dict(self) -> dict[str, str]:
        return {k: str(v) for k, v in self.__dict__.items()}


def offer_sourcing_costs(offer: SupplierOffer) -> Decimal:
    return money(
        Decimal(offer.transport_cost) + Decimal(offer.delivery_charge)
        + Decimal(offer.transaction_cost) + Decimal(offer.other_expenses)
    )


def acquisition_cost(offer: SupplierOffer, operational_charge: Decimal = ZERO) -> Decimal:
    return money(Decimal(offer.supplier_price) + offer_sourcing_costs(offer) + Decimal(operational_charge))


def quote(
    supplier_cost: Decimal, sourcing_costs: Decimal, rule: Rule, discount: Decimal = ZERO
) -> PriceQuote:
    supplier_cost, sourcing_costs = money(supplier_cost), money(sourcing_costs)
    op = money(rule.operational_charge)
    cost = supplier_cost + sourcing_costs + op
    value = Decimal(rule.value)

    if rule.kind == "fixed":
        profit = value
    elif rule.kind == "markup_percent":
        profit = cost * value / HUNDRED
    elif rule.kind == "margin_percent":
        if value >= HUNDRED:
            raise ValueError("margin_percent must be below 100")
        profit = cost * value / (HUNDRED - value)
    else:
        raise ValueError(f"unknown rule kind {rule.kind}")

    # Round the selling price UP to the next ngwee so rounding never erodes the configured margin.
    selling = (cost + profit).quantize(CENT, rounding=ROUND_CEILING)
    selling = selling - money(discount)
    if selling < cost:
        # A discount may not push the price below acquisition cost without an explicit staff override.
        raise ValueError("discount would sell below acquisition cost")
    actual_profit = selling - cost
    margin = (actual_profit / selling * HUNDRED).quantize(CENT, rounding=ROUND_HALF_UP) if selling > 0 else ZERO
    return PriceQuote(
        supplier_cost, sourcing_costs, op, cost, actual_profit, selling, margin, rule.kind, value
    )


def resolve_rule(db: Session, product_id: int, category_id: int) -> Rule:
    """product-specific > category > default. Raises if nothing is configured (no silent zero margin)."""
    for scope, col, key in (
        ("product", PricingRule.product_id, product_id),
        ("category", PricingRule.category_id, category_id),
        ("default", None, None),
    ):
        stmt = select(PricingRule).where(PricingRule.scope == scope, PricingRule.is_active.is_(True))
        if col is not None:
            stmt = stmt.where(col == key)
        row = db.scalars(stmt.order_by(PricingRule.id.desc())).first()
        if row:
            return Rule(row.kind, Decimal(row.value), Decimal(row.operational_charge))
    raise LookupError("No pricing rule configured; create a default pricing rule first")


def realized_profit(selling_total: Decimal, acquisition: Decimal, expenses: Decimal) -> Decimal:
    return money(Decimal(selling_total) - Decimal(acquisition) - Decimal(expenses))
