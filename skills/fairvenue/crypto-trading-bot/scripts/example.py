"""Crypto Trading Bot — reproducible example with synthetic data."""

from decimal import Decimal as D


def reconcile(requested, records):
    if requested <= 0:
        raise ValueError("Invalid order quantity")
    seen = {}
    repeats = 0
    units = cost = fees = D(0)
    for fill_id, qty, price, fee in records:
        if not fill_id or min(qty, price) <= 0:
            raise ValueError("Invalid fill")
        if fill_id in seen:
            if seen[fill_id] != (qty, price, fee):
                raise ValueError("Conflicting fill")
            repeats += 1
            continue
        seen[fill_id] = (qty, price, fee)
        units += qty
        cost += qty * price
        fees += fee
        if units > requested:
            raise ValueError("Overfill")
    return (
        len(seen),
        repeats,
        units,
        requested - units,
        cost / units if units else None,
        fees,
    )


if __name__ == "__main__":
    a = ("A", 1, 100, D("0.01"))
    b = ("B", 2, D("100.30"), D("0.02"))
    print("Unique, repeated, filled, residual, VWAP, fees", *reconcile(3, [a, a, b]))
