"""Hypothetical binary event held to resolution, in integer cents."""

from typing import NamedTuple


class Purchase(NamedTuple):
    side: str
    units: int
    price: int
    fee: int


def cents(n):
    if type(n) is not int or n < 0:
        raise ValueError("Supply a nonnegative integer")
    return n


def settlement(purchases, outcome, credits=None):
    """Credits are (reference, cents) pairs for this one redemption."""
    prices = {
        "YES": {"YES": 100, "NO": 0},
        "NO": {"YES": 0, "NO": 100},
        "VOID": {"YES": 50, "NO": 50},
    }
    if outcome not in ("PENDING", *prices):
        raise ValueError("Check outcome")
    positions = {"YES": 0, "NO": 0}
    cost = fees = 0
    for lot in purchases:
        if lot.side not in positions or cents(lot.units) == 0 or cents(lot.price) > 100:
            raise ValueError("Check purchase")
        positions[lot.side] += lot.units
        cost += lot.price * lot.units
        fees += cents(lot.fee)
    if not sum(positions.values()):
        raise ValueError("Supply a position")
    totals = {
        "units": positions,
        "cost": cost,
        "fees": fees,
        "outlay": cost + fees,
        "outcome": outcome,
        "gross": None,
        "net": None,
        "credited": None,
        "owed": None,
    }
    if outcome == "PENDING":
        if credits is not None and list(credits):
            raise ValueError("Reconcile credit before final resolution")
        return totals
    gross = sum(positions[side] * rate for side, rate in prices[outcome].items())
    totals.update(gross=gross, net=gross - cost - fees)
    if credits is not None:
        unique = {}
        for ref, amount in credits:
            if (
                not isinstance(ref, str)
                or not ref.strip()
                or unique.setdefault(ref, cents(amount)) != amount
            ):
                raise ValueError("Check credit reference and amount")
        paid = sum(unique.values())
        totals.update(credited=paid, owed=gross - paid)
    return totals


lots = (Purchase("YES", 4, 60, 1), Purchase("NO", 2, 35, 1))

if __name__ == "__main__":
    for outcome in ("YES", "NO", "VOID", "PENDING"):
        print(settlement(lots, outcome))
    print(
        "YES with repeated credit", settlement(lots, "YES", [("R1", 400), ("R1", 400)])
    )
