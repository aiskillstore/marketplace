"""Replay synthetic best quotes in integer ticks on one sequence domain."""

import json
from pathlib import Path


def integer(value, minimum=0):
    if type(value) is not int or value < minimum:
        raise ValueError(f"Expected an integer of at least {minimum}")
    return value


def replay(events, max_age_ms=1000):
    integer(max_age_ms)
    sequence = None
    highest = -1
    book = {}
    for kind, number, age_ms, values in events:
        integer(number)
        integer(age_ms)
        if (
            kind not in ("snapshot", "delta")
            or not isinstance(values, dict)
            or not values
            or values.keys() - {"bid", "ask"}
        ):
            raise ValueError("Check message kind and side names")
        for price in values.values():
            if price is not None:
                integer(price, 1)
        if kind == "delta" and sequence is None:
            highest = max(highest, number)
            yield "resync"
            continue
        if number < highest or (number == highest and sequence is not None):
            yield "ignore-old"
            continue
        highest = number
        if kind == "delta" and number != sequence + 1:
            sequence = None
            yield "gap"
            continue
        if age_ms > max_age_ms:
            sequence = None
            yield "stale"
            continue
        book = dict(values) if kind == "snapshot" else book | values
        if not {"ask", "bid"} <= book.keys():
            sequence = None
            yield "incomplete"
            continue
        sequence = number
        if book["ask"] is None or book["bid"] is None:
            yield "one-sided"
        elif book["bid"] >= book["ask"]:
            sequence = None
            yield "crossed"
        else:
            yield "ready"


def cases():
    return json.loads(
        Path(__file__).with_name("cases.json").read_text(encoding="utf-8")
    )


def main():
    data = cases()
    for case in data["cases"]:
        actual = list(
            replay((event[:4] for event in case["events"]), data["max_age_ms"])
        )
        expected = [event[-1] for event in case["events"]]
        if actual != expected:
            raise AssertionError((case["name"], actual, expected))
        print(case["name"], "->", ", ".join(actual))


if __name__ == "__main__":
    main()
