"""Market Making — reproducible example with synthetic data."""

from decimal import Decimal as D


def markout(side, fill, mid_before, mid_after, fee_bp):
    if side not in (-1, 1) or min(fill, mid_before, mid_after) <= 0:
        raise ValueError("Use side +1 or -1 and positive prices")
    capture = side * (mid_before - fill)
    move = side * (mid_after - mid_before)
    cost = fill * fee_bp / D(10000)
    return capture, move, cost, capture + move - cost


if __name__ == "__main__":
    print(
        "Capture, move, fee, net markout",
        *markout(1, D("99.98"), 100, D("99.99"), D("0.3")),
    )
