"""Crypto Arbitrage Monitor — reproducible example with synthetic data."""

from decimal import Decimal as D


def screen(ask, ask_qty, bid, bid_qty, cap, buy_bp, sell_bp, reserve):
    if min(ask, bid) <= 0 or min(ask_qty, bid_qty, cap, reserve) < 0:
        raise ValueError("Check quotes, size and reserve")
    qty = min(ask_qty, bid_qty, cap)
    gross = qty * (bid - ask)
    fees = qty * (ask * buy_bp + bid * sell_bp) / D(10000)
    return qty, gross, fees, gross - fees - reserve if qty else None


if __name__ == "__main__":
    for bid in ("100.20", "100.17"):
        print(
            "Matched, gross, fees, net", *screen(100, 3, D(bid), 2, 3, 5, 5, D("0.15"))
        )
