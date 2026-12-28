"""Position Sizer — reproducible example with synthetic data."""

from decimal import Decimal as D


def size(cash, budget, entry, exit_price, fee_bp, lot, minimum=0):
    if not entry > exit_price > 0 or lot <= 0 or min(cash, budget, fee_bp, minimum) < 0:
        raise ValueError("Check long setup, budgets and lot")
    unit_cash = entry * (1 + fee_bp / D(10000))
    risk = unit_cash - exit_price * (1 - fee_bp / D(10000))
    lots = min(D(cash) // (unit_cash * lot), D(budget) // (risk * lot))
    qty = lots * lot if lots * lot >= minimum else D(0)
    return qty, qty * unit_cash, qty * risk


if __name__ == "__main__":
    qty, cash, risk = size(500, 10, 100, D("97.50"), 10, D("0.1"))
    print("Units, cash, risk, gap loss", qty, cash, risk, cash - qty * 96 * D("0.999"))
