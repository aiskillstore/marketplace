"""Offline reference calculation and adapter checks for FairVenue fill replay v1."""

import json
import re
from copy import deepcopy
from decimal import Decimal
from pathlib import Path

DATA = Path(__file__).resolve().parents[1] / "data/v1.json"


class Reference:
    """One synthetic buy order. Each call consumes a batch of finalized fills."""

    def __init__(self, requested, remainder):
        if type(requested) is not int or requested <= 0:
            raise ValueError("Expected a positive whole number of units")
        if remainder not in ("rest", "cancel"):
            raise ValueError("Expected rest or cancel")
        self.requested = requested
        self.remainder = remainder
        self.seen = {}

    def __call__(self, deliveries):
        seen = self.seen.copy()
        for fill in deliveries:
            key, units, price = fill["id"], fill["units"], fill["price"]
            if (
                not isinstance(key, str)
                or not key
                or type(units) is not int
                or units <= 0
            ):
                raise ValueError("Invalid fill ID or units")
            if not isinstance(price, str) or not re.fullmatch(
                r"[0-9]+\.[0-9]{2}", price
            ):
                raise ValueError("Expected a USD price string with two decimal places")
            amount = Decimal(price)
            if amount <= 0:
                raise ValueError("Price must be positive")
            if key in seen and seen[key] != (units, amount):
                raise ValueError(f"Conflicting fill {key} needs reconciliation")
            seen[key] = (units, amount)

        filled = sum(qty for qty, _ in seen.values())
        if filled > self.requested:
            raise ValueError("Overfill")
        remaining = self.requested - filled
        cost = sum((qty * price for qty, price in seen.values()), Decimal("0.00"))
        self.seen = seen
        return {
            "filled": filled,
            "resting": remaining if self.remainder == "rest" else 0,
            "cancelled": remaining if self.remainder == "cancel" else 0,
            "cost": str(cost),
            "vwap": str(cost / filled) if filled else None,
        }


def check(factory=Reference):
    """Run each case twice on the same adapter. Return the number of cases checked."""
    cases = json.loads(DATA.read_text(encoding="utf-8"))["cases"]
    for number, case in enumerate(cases, 1):
        consume = factory(case["requested"], case["remainder"])
        for attempt in (1, 2):
            actual = consume(deepcopy(case["deliveries"]))
            for field, expected in case["expected"].items():
                value = actual.get(field, "<missing>")
                if type(value) is not type(expected) or value != expected:
                    raise AssertionError(
                        f"Case {number}/{len(cases)} ({case['id']}), replay {attempt}, "
                        f"{field} got {value!r}, expected {expected!r}"
                    )
    return len(cases)


if __name__ == "__main__":
    print(
        f"Reference calculation passed {check()} synthetic cases, two passes per case."
    )
