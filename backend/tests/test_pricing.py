from decimal import Decimal

import pytest

from app.services.pricing import Rule, money, quote, realized_profit


def test_fixed_profit():
    q = quote(Decimal(4500), Decimal(100), Rule("fixed", Decimal(400), Decimal(50)))
    assert q.acquisition_cost == Decimal("4650.00")
    assert q.selling_price == Decimal("5050.00")
    assert q.profit == Decimal("400.00")
    assert q.margin_percent == Decimal("7.92")


def test_markup_percent_on_cost():
    q = quote(Decimal(1000), Decimal(0), Rule("markup_percent", Decimal(10)))
    assert q.selling_price == Decimal("1100.00") and q.margin_percent == Decimal("9.09")


def test_margin_percent_of_selling_price():
    q = quote(Decimal(900), Decimal(0), Rule("margin_percent", Decimal(10)))
    assert q.selling_price == Decimal("1000.00") and q.margin_percent == Decimal("10.00")


def test_no_float_drift():
    q = quote(Decimal("0.10"), Decimal("0.20"), Rule("fixed", Decimal("0.10")))
    assert q.selling_price == Decimal("0.40")  # 0.1 + 0.2 + 0.1 exactly


def test_rounds_selling_price_up_not_down():
    q = quote(Decimal("100.01"), Decimal(0), Rule("markup_percent", Decimal("3.33")))
    assert q.selling_price >= Decimal("100.01") * Decimal("1.0333")


def test_sourcing_costs_change_the_answer():
    cheap_online = quote(Decimal(4200), Decimal(500), Rule("fixed", Decimal(300)))
    local = quote(Decimal(4500), Decimal(50), Rule("fixed", Decimal(300)))
    assert cheap_online.acquisition_cost > local.acquisition_cost  # lower sticker price is not cheaper


def test_discount_cannot_go_below_cost():
    with pytest.raises(ValueError):
        quote(Decimal(100), Decimal(0), Rule("fixed", Decimal(10)), discount=Decimal(20))


def test_margin_100_rejected():
    with pytest.raises(ValueError):
        quote(Decimal(100), Decimal(0), Rule("margin_percent", Decimal(100)))


def test_realized_profit():
    assert realized_profit(Decimal(5100), Decimal(4650), Decimal(80)) == Decimal("370.00")
    assert money("1.005") == Decimal("1.01")
