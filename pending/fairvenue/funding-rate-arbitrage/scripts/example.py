"""Funding Rate Arbitrage — reproducible example with synthetic data."""

from decimal import ROUND_CEILING
from decimal import Decimal as D


def carry(notional, rates_bp, fill_costs, other_cost, basis_pnl=0):
    if notional <= 0 or len(fill_costs) != 4 or not rates_bp:
        raise ValueError(
            "Supply a matched notional, settlement rates and four fill costs"
        )
    cash = [notional * r / D(10000) for r in rates_bp]
    costs = sum(fill_costs) + other_cost
    periods = (
        (costs / cash[0]).to_integral_value(rounding=ROUND_CEILING)
        if cash[0] > 0 and costs >= 0
        else None
    )
    return sum(cash), sum(cash) + basis_pnl - costs, periods


if __name__ == "__main__":
    for last in (3, -3):
        print(
            "Funding, net, break-even at initial rate",
            *carry(1000, [3, 3, 3, last], [D("0.20")] * 4, D("0.10")),
        )
