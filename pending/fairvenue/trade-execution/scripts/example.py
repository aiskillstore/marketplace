"""Trade Execution — reproducible example with synthetic data."""

from decimal import Decimal as D


def sweep(asks, quantity, limit, fee_bp):
    if min(quantity, limit) <= 0 or fee_bp < 0:
        raise ValueError("Check quantity, price cap and fee")
    left = D(quantity)
    value = D(0)
    for price, available in sorted(asks):
        if min(price, available) <= 0:
            raise ValueError("Invalid book level")
        if price > limit or left == 0:
            break
        take = min(available, left)
        value += take * price
        left -= take
    filled = quantity - left
    fee = value * fee_bp / D(10000)
    return (
        filled,
        left,
        value / filled if filled else None,
        fee,
        (value + fee) / filled if filled else None,
    )


if __name__ == "__main__":
    asks = [(100, 2), (D("100.10"), 2), (D("100.30"), 4)]
    for book in (asks, asks[1:]):
        print(
            "Filled, remaining, VWAP, fee, unit cost",
            *sweep(book, 5, D("100.10"), D("1.2")),
        )
