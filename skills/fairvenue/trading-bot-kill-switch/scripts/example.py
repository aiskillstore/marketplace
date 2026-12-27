"""Replay a manual stop for one synthetic bid, starting flat."""

import json


def units(value):
    if type(value) is not int or value <= 0:
        raise ValueError("Use positive integer units")
    return value


def replay(events, requested=5):
    """Reduce a complete, ordered journal without sending orders or cancels."""
    remaining = units(requested)
    fills = {}
    paused = False
    order = "working"
    cancel_attempts = cancelled = 0

    for event in events:
        match event:
            case ["stop"]:
                paused = True
            case ["cancel"] if paused:
                if order == "working":
                    order = "cancel_pending"
                    cancel_attempts += 1
            case ["timeout"] if cancel_attempts:
                if order == "cancel_pending":
                    order = "unknown"
            case ["fill", str(fill_id), qty] if fill_id.strip():
                units(qty)
                if fill_id in fills:
                    if fills[fill_id] != qty:
                        raise ValueError("Conflicting fill ID")
                    continue
                if qty > remaining:
                    raise ValueError("Fill exceeds unresolved units")
                fills[fill_id] = qty
                remaining -= qty
                if remaining == 0:
                    order = "filled"
            case ["cancelled", qty] if cancel_attempts:
                units(qty)
                if order == "cancelled" and qty == cancelled:
                    continue
                if qty != remaining:
                    raise ValueError("Reconcile fills and cancelled units")
                cancelled = qty
                remaining = 0
                order = "cancelled"
            case _:
                raise ValueError("Check the event and its sequence")

    filled = sum(fills.values())
    open_orders = {"working": 1, "cancelled": 0, "filled": 0}
    return {
        "paused": paused,
        "order": order,
        "open_orders": open_orders.get(order),
        "cancel_attempts": cancel_attempts,
        "filled": filled,
        "cancelled": cancelled,
        "unresolved": remaining,
        "position": filled,
    }


def restart(saved, expected_count, requested=5):
    """Recover a stopped drill using the event count recorded before restart."""
    if not saved:
        raise ValueError("Missing journal")
    journal = json.loads(saved)
    if not isinstance(journal, list) or len(journal) != expected_count:
        raise ValueError("Reconcile journal length")
    state = replay(journal, requested)
    if not state["paused"]:
        raise ValueError("Reconcile the operator stop before processing the queue")
    return state


def check_send(state, action):
    """Simulate the last check before dispatching a queued order."""
    if action not in {"new", "retry", "replace"}:
        raise ValueError("Unknown order action")
    return "allowed" if state.get("paused") is False else "blocked"


timeout = [
    ["fill", "A", 2],
    ["stop"],
    ["cancel"],
    ["timeout"],
    ["stop"],
    ["cancel"],
]
confirmed = timeout + [["cancelled", 3]]
late_fill = timeout + [["fill", "B", 1], ["fill", "B", 1], ["cancelled", 2]]


if __name__ == "__main__":
    for name, journal in (
        ("timeout", timeout),
        ("confirmed", confirmed),
        ("late_fill", late_fill),
    ):
        saved = json.dumps(journal)
        restored = restart(saved, len(journal))
        retry = check_send(restored, "retry")
        print(json.dumps({"case": name, **restored, "retry": retry}))
