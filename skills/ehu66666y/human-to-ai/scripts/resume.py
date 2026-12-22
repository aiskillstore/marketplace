"""Inspect a local snapshot. Every output is a review, never an execution."""
import argparse
import json
import sys
from handoff import check, digest, instant, load, require


def review(command, doc, second=None):
    if command == "owner_note":
        from frontdesk import owner_note
        return owner_note(doc,second)
    state = check(doc)
    tasks = list(state["tasks"].values())
    pending = [t for t in tasks if t["state"] not in ("done", "cancel", "not_done")]
    receipts = [t["last"] for t in tasks if t["state"] == "done"]
    unlinked = [p for p in state["payments"].values() if p["unmatched_cents"]]
    gaps = [{"case": c["id"], "missing_proof_qty": c["not_yet_evidenced"], "unit": c["unit"]}
            for c in state["cases"].values() if c["not_yet_evidenced"]]
    if command == "timeline":
        return sorted(doc["events"], key=lambda e: instant(e["at"]))
    if command == "compare":
        check(second)
        require(doc["business"] == second["business"], "different business")
        require(instant(second["as_of"]) >= instant(doc["as_of"]), "older snapshot")
        before = doc["events"]
        require(digest(before) == digest(second["events"][:len(before)]), "history rewritten or divergent")
        return {"added": second["events"][len(before):], "scope_changed": doc["scope"] != second["scope"]}
    if command == "exceptions":
        return {"missing_signatures": gaps, "unassigned_payments": unlinked, "holds": state["holds"],
                "clues_to_check": [c for c in state["active_clues"].values() if c["level"] != "checked"],
                "unknown_actions": [t for t in tasks if t["state"] == "uncertain"],
                "missing_owner_or_time": [t["key"] for t in pending if t["owner"] == "待认领" or t["due"] == "unknown"],
                "notes_to_review": state["notes"]}
    if command == "due":
        now = instant(second) if second else instant(doc["as_of"])
        require(now >= instant(doc["as_of"]), "use a snapshot from the requested time")
        dated = sorted([t for t in pending if t["due"] != "unknown"], key=lambda t: instant(t["due"]))
        return {"due_or_late": [t for t in dated if instant(t["due"]) <= now],
                "upcoming": [t for t in dated if instant(t["due"]) > now],
                "undated": [t for t in pending if t["due"] == "unknown"]}
    if command == "return":
        return {"mode": "stop_new_actions", "as_of": doc["as_of"], "scope": doc["scope"],
                "matters": state["matters"], "cases": state["cases"], "payments": state["payments"],
                "active_clues": state["active_clues"], "holds": state["holds"],
                "cancelled": [t["last"] for t in tasks if t["state"] == "cancel"],
                "verified_not_done": [t["last"] for t in tasks if t["state"] == "not_done"],
                "confirmed_receipts": receipts, "reconcile_before_retry": [t for t in pending if t["state"] == "uncertain"],
                "not_started": [t for t in pending if t["state"] == "draft"],
                "unassigned_payments": unlinked, "missing_signatures": gaps, "notes": state["notes"],
                "external_permissions_revoked": False}
    lines = [doc["business"] + " · 截至 " + doc["as_of"], doc["scope"], state["warning"]]
    lines += [f"{m['label']} [{m['id']}] 范围待核 · {m['ref']}" for m in state["matters"].values()]
    for c in state["cases"].values():
        lines.append(f"{c['label']} [{c['id']}] 约定 {c['qty']}{c['unit']}，有签收凭据 {c['signed']}，未见签收 {c['not_yet_evidenced']}，已锁定记录 {c['reserved']}，有归属凭据 {c['matched_cents']} 分。")
        if c.get("dispatch_check"):
            d = c["dispatch_check"]
            flag = "有新动作，重查" if c["dispatch_needs_refresh"] else d["status"]
            qty = "未知" if d["pending_qty"] is None else str(d["pending_qty"])+d["unit"]
            lines.append(f"发运核实 [{c['id']} · {d['ref']}] {flag} · 待发 {qty} · {d['text']}")
    lines += [f"待认领 {p['id']} · {p['unmatched_cents']} 分" for p in unlinked]
    lines += [f"原始备注 [{n['case']} · {n['ref']} · {n['at']}] {n['text']}" for n in state["notes"]]
    labels = {"reported": "口述未核", "document": "材料待核", "checked": "人已核对", "disputed": "说法冲突"}
    lines += [f"{labels[n['level']]} [{n['case']} · {n['ref']}] {n['text']}" for n in state["active_clues"].values()]
    lines += [f"暂停动作 [{n['case']} · {n['ref']}] {n['text']}" for n in state["holds"].values()]
    lines += [f"已取消 {t['key']} · {t['last']['text']}" for t in tasks if t["state"] == "cancel"]
    lines += [f"核实未办成 {t['key']} · {t['last']['text']} [{t['last']['ref']}]" for t in tasks if t["state"] == "not_done"]
    for t in pending:
        label = "结果未知，先核对，勿重试" if t["state"] == "uncertain" else "草稿"
        lines.append(f"[{t['case']}] {label} · {t['owner']} · {t['due']} · {t['text']}")
        if "last" in t:
            lines.append(f"{t['last']['ref']} · {t['last']['text']}")
    lines += [f"已完成 {e['key']} · {e['text']} [{e['ref']}]" for e in receipts]
    return "\n".join(lines)


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("command", choices=["timeline", "compare", "due", "exceptions", "return", "brief", "owner_note"])
    p.add_argument("input")
    p.add_argument("extra", nargs="?")
    args = p.parse_args()
    try:
        if args.command == "compare":
            require(args.extra, "provide newer snapshot")
            args.extra = load(args.extra)
        elif args.command not in ("due","owner_note"):
            require(args.extra is None, "unexpected argument")
        result = review(args.command, load(args.input), args.extra)
        sys.stdout.buffer.write(((result if isinstance(result, str) else json.dumps(result, ensure_ascii=False, indent=2)) + "\n").encode())
    except (OSError, ValueError, RecursionError) as exc:
        print("STOP:", exc, file=sys.stderr)
        sys.exit(2)
