"""Technical Analysis — reproducible example with synthetic data."""

from decimal import Decimal as D


def breakout(highs, close, buffer_bp, ask, bid, fee_bp):
    if not highs or min(*highs, close, ask, bid) <= 0 or min(buffer_bp, fee_bp) < 0:
        raise ValueError("Check highs, quotes and rates")
    trigger = max(highs) * (1 + buffer_bp / D(10000))
    return trigger, close > trigger, bid - ask - (bid + ask) * fee_bp / D(10000)


if __name__ == "__main__":
    for bid in ("100.70", "100.50"):
        print(
            "Trigger, confirmed, scenario P&L",
            *breakout([98, 100, 99], D("100.30"), 20, D("100.40"), D(bid), 10),
        )
