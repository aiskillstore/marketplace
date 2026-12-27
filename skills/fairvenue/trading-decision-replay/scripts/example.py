"""As-of reconstruction for one synthetic order using complete snapshots."""

from typing import NamedTuple


class Snapshot(NamedTuple):
    id: str
    source_ms: int
    read_ms: int
    status: str
    fills: tuple[tuple[str, int], ...]


def number(n, minimum=0):
    if type(n) is not int or n < minimum:
        raise ValueError(f"Expected an integer of at least {minimum}")
    return n


def identifier(s):
    if not isinstance(s, str) or not s.strip():
        raise ValueError("Supply a nonempty identifier")
    return s


def replay(snapshots, requested, cutoff_ms):
    number(requested, 1)
    number(cutoff_ms)
    seen = {}
    history = {}
    for s in snapshots:
        if number(s.read_ms) > cutoff_ms:
            continue
        if number(s.source_ms) > s.read_ms or s.status not in {
            "working",
            "unknown",
            "cancelled",
            "filled",
        }:
            raise ValueError("Check snapshot clock and status")
        key = identifier(s.id)
        if key in seen and seen[key] != s:
            raise ValueError("Conflicting snapshot ID")
        seen[key] = s
        if s.source_ms in history and history[s.source_ms] != s:
            raise ValueError("Resolve the source version tie")
        history[s.source_ms] = s
    if not history:
        raise ValueError("No visible snapshot")
    previous = {}
    terminal = None
    for version in sorted(history):
        selected = history[version]
        fills = {}
        for fill_id, qty in selected.fills:
            if fills.setdefault(identifier(fill_id), number(qty, 1)) != qty:
                raise ValueError("Conflicting fill")
        if not previous.items() <= fills.items():
            raise ValueError("Reconcile cumulative fill history")
        filled = sum(fills.values())
        if filled > requested or (selected.status == "filled" and filled != requested):
            raise ValueError("Check fill total")
        if terminal and (selected.status != terminal or fills != previous):
            raise ValueError("Reconcile terminal revision")
        previous = fills
        terminal = (
            selected.status if selected.status in {"cancelled", "filled"} else None
        )
    residual = requested - filled
    return {
        "cutoff_ms": cutoff_ms,
        "snapshot_id": selected.id,
        "source_ms": selected.source_ms,
        "read_ms": selected.read_ms,
        "status": selected.status,
        "fill_ids": sorted(fills),
        "filled": filled,
        "held": 0 if terminal else residual,
        "released": residual if terminal else 0,
    }


matched = (("A", 3), ("B", 1))
trace = (
    Snapshot("S1", 80, 90, "unknown", matched),
    Snapshot("S2", 110, 150, "cancelled", matched),
)

if __name__ == "__main__":
    for cutoff in (120, 150):
        print(replay(trace, 5, cutoff))
