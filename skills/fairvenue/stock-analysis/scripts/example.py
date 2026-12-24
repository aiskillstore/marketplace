"""Stock Analysis — reproducible example with synthetic data."""

from decimal import Decimal as D


def event(previous, opening, base_previous, base_open, ask, bid, fee_bp):
    if min(previous, opening, base_previous, base_open, ask, bid) <= 0 or fee_bp < 0:
        raise ValueError("Check prices and fee")
    gap = D(opening) / previous - 1
    relative = gap - (D(base_open) / base_previous - 1)
    net = bid - ask - (bid + ask) * fee_bp / D(10000)
    return gap, relative, net, net / ask


if __name__ == "__main__":
    gap, relative, net, ret = event(100, 106, 200, 202, D("106.10"), D("106.60"), 5)
    print(
        f"Gap {gap:.2%} | relative gap {100 * relative:.2f} pp | net {net} | net return {ret:.3%}"
    )
