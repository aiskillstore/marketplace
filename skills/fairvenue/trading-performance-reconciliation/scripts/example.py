"""Synthetic UTC day with fixed-point volume and exact hourly growth factors."""

from fractions import Fraction
from typing import NamedTuple


class Fill(NamedTuple):
    id: str
    second: int
    role: str
    price_cents: int
    units: int
    status: str


def integer(value, minimum=None):
    if type(value) is not int or (minimum is not None and value < minimum):
        raise ValueError("Check integer amount or time")
    return value


def volume(rows):
    seen = {}
    totals = {"maker": 0, "taker": 0}
    pending = []
    count = 0
    for row in rows:
        if not 0 <= integer(row.second) < 86400:
            continue
        if (
            not isinstance(row.id, str)
            or not row.id.strip()
            or row.role not in totals
            or row.status not in {"final", "pending", "void"}
        ):
            raise ValueError("Check fill identity, liquidity role and state")
        gross = integer(row.price_cents, 1) * integer(row.units, 1)
        if row.id in seen:
            if row != seen[row.id]:
                raise ValueError("Reconcile fill versions at cutoff")
            continue
        seen[row.id] = row
        if row.status == "pending":
            pending.append(row.id)
        elif row.status == "final":
            totals[row.role] += gross
            count += 1
    return totals, count, sorted(pending)


def daily_percent(equity, flows):
    if len(equity) != 25 or len(flows) != 24:
        raise ValueError("Expected 25 equity marks and 24 end-of-hour flows")
    growth = Fraction(1)
    for i, flow in enumerate(flows):
        start = integer(equity[i], 1)
        end = integer(equity[i + 1], 0) - integer(flow)
        if end < 0:
            raise ValueError("Check pre-flow equity")
        growth *= Fraction(end, start)
    return 100 * (growth - 1)


def compare(rows, equity, flows, shown_cents, shown_percent):
    totals, count, pending = volume(rows)
    pct = daily_percent(equity, flows)
    if set(shown_cents) != set(totals) or not isinstance(shown_percent, Fraction):
        raise ValueError("Provide both roles and an exact return percentage")
    return {
        "volume_cents": totals,
        "final_count": count,
        "pending": pending,
        "daily_percent": pct,
        "diff_cents": {k: v - integer(shown_cents[k], 0) for k, v in totals.items()},
        "diff_pp": pct - shown_percent,
    }


maker = Fill("A", 0, "maker", 10000, 2, "final")
taker = Fill("B", 3599, "taker", 10100, 1, "final")
rows = [
    maker,
    maker,
    taker,
    Fill("C", 3600, "taker", 10000, 1, "pending"),
    Fill("D", 86400, "maker", 10300, 1, "final"),
]
marks = [100000] + [110500] * 24
flows = [10000] + [0] * 23

if __name__ == "__main__":
    result = compare(
        rows, marks, flows, {"maker": 20000, "taker": 10000}, Fraction("0.50")
    )
    print("Final fills", result["final_count"], "pending", result["pending"])
    for role, amount in result["volume_cents"].items():
        print(
            role,
            f"${amount / 100:.2f}",
            "difference in cents",
            result["diff_cents"][role],
        )
    print(
        f"Daily return {float(result['daily_percent']):+.2f}%",
        "difference in percentage points",
        result["diff_pp"],
    )
