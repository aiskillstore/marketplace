"""Evidence checks only. No payment execution, invoicing, or automatic posting."""
from datetime import date, timedelta
from handoff import identifier, reference, string, require, check
from supply import integer, shape, records, collection


def penny(n):
    return integer(n, 1)


def cash_review(snapshot, lines):
    state = check(snapshot)
    payments = state["payments"]
    cases = state["cases"]
    origins = {reference(p["ref"]) for p in payments.values()}
    seen = set()
    parsed = []
    duplicate_keys, duplicate_refs = set(), set()
    for row in collection(lines, 500):
        shape(row, "id ref party kind cents currency status order")
        key = identifier(row.get("id"))
        ref = reference(row.get("ref"))
        if key in seen or key in payments:
            duplicate_keys.add(key)
        if ref in origins:
            duplicate_refs.add(ref)
        seen.add(key)
        origins.add(ref)
        parsed.append((row, key, ref))
    result = []
    for r, key, ref in parsed:
        reasons, matches = [], []
        if key in duplicate_keys or ref in duplicate_refs:
            reasons.append("duplicate_or_recorded")
        if r.get("kind") != "incoming":
            reasons.append("separate_refund_transfer_or_fee")
        if r.get("currency") != "CNY":
            reasons.append("check_currency")
        if r.get("status") != "posted":
            reasons.append("not_confirmed_received")
        if r.get("cents") is None:
            reasons.append("amount_unknown")
        else:
            penny(r["cents"])
        party = r.get("party")
        hint = r.get("order")
        if not party:
            reasons.append("payer_unknown")
        else:
            party = identifier(party)
            matches = [k for k, c in cases.items() if c["party"] == party]
            if not matches:
                reasons.append("unknown_or_third_party")
        if hint is not None:
            if identifier(hint) not in matches:
                reasons.append("payer_or_order_mismatch")
        else:
            reasons.append("order_missing")
            if len(matches) > 1:
                reasons.append("multiple_orders")
        result.append({"id": key, "ref": r["ref"], "issues": reasons,
                       "candidate": hint if not reasons else None,
                       "decision": "check_original" if reasons else "verify_with_owner",
                       "may_post": False})
    return {"scope": state["scope"], "items": result,
            "next": "逐笔查原流水、代付关系、所属订单和已经分配的金额。只有人工确认后才另建归属记录。",
            "unchanged_revision": state["revision"]}


def day(value):
    value = string(value)
    result = date.fromisoformat(value)
    require(result.isoformat() == value, "date must be YYYY-MM-DD")
    return result


def runway(doc):
    """Stress cash timing. The opening balance excludes all scheduled events."""
    shape(doc, "day days opening_cents floor_cents entries late_days")
    start = day(doc.get("day"))
    horizon = integer(doc.get("days", 14), 1, 120)
    lag = integer(doc.get("late_days", 7), 0, 120)
    require((date.max-start).days >= horizon-1, "invalid date window")
    entries = records(doc.get("entries"))
    required = ("opening_cents", "floor_cents")
    missing = [k for k in required if doc.get(k) is None]
    for k in required:
        if doc.get(k) is not None:
            integer(doc[k])
    events, unknown, ignored, refs = [], [], [], set()
    for key, e in entries.items():
        shape(e, "id ref day kind status cents")
        require(e.get("kind") in ("in", "out"), "use in or out")
        kind, status = e["kind"], e.get("status")
        if not e.get("ref") or e.get("cents") is None or not e.get("day"):
            unknown.append(key)
            if kind == "out":
                missing.append(key)
            continue
        ref = reference(e["ref"])
        require(ref not in refs, "duplicate source; use separate line references")
        refs.add(ref)
        amount = penny(e["cents"])
        when = (day(e["day"])-start).days
        if status == "included":
            ignored.append(key)
            continue
        if when < 0:
            unknown.append(key)
            if kind == "out":
                missing.append(key)
            continue
        if kind == "in" and status not in ("due",):
            ignored.append(key)
            continue
        if kind == "out" and status not in ("due", "possible"):
            missing.append(key)
            continue
        events.append((key, when, kind, amount))
    result = {"blocked_by": missing, "check": unknown, "not_counted": ignored, "authorization": False,
              "assumption": "期初是已核实可用现金。当天先付后收。传闻回款不算，可预见的支出计入，未知支出阻断测算。"}
    if missing:
        return result
    scenarios = {}
    for name, delay in [("scheduled", 0), ("late", lag), ("no_new_inflow", None)]:
        balance, floor = doc["opening_cents"], doc["floor_cents"]
        rows, low, breach, outside = [], balance, start.isoformat() if balance < floor else None, []
        by_day = {}
        for key, when, kind, amount in events:
            if kind == "in":
                if delay is None:
                    outside.append(key)
                    continue
                when += delay
            if when >= horizon:
                outside.append(key)
                continue
            by_day.setdefault(when, []).append((key, kind, amount))
        for offset, daily in sorted(by_day.items()):
            at = (start + timedelta(days=offset)).isoformat()
            outgoing = sum(n for _, kind, n in daily if kind == "out")
            incoming = sum(n for _, kind, n in daily if kind == "in")
            balance -= outgoing
            low = min(low, balance)
            if balance < floor and not breach:
                breach = at
            rows.append({"day": at, "after_out_cents": balance, "after_in_cents": balance+incoming,
                         "events": [k for k, _, _ in daily]})
            balance += incoming
        scenarios[name] = {"first_breach": breach, "gap_cents": max(0, floor-low),
                           "closing_cents": balance, "days_with_events": rows, "outside": outside}
    result["scenarios"] = scenarios
    return result
