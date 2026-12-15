"""Offline, append-only business handoff. Python 3.9+, standard library only."""
import argparse
import csv
import hashlib
import io
import json
import re
import sys
from unicodedata import normalize
from datetime import datetime
from pathlib import Path


def require(condition, reason):
    if not condition:
        raise ValueError(reason)


def unique(pairs):
    out = {}
    for k, v in pairs:
        require(k not in out, "duplicate JSON field")
        out[k] = v
    return out


def load(path):
    with Path(path).open("rb") as stream:
        data = stream.read(4_000_001)
    require(len(data) <= 4_000_000, "input exceeds 4 MB")
    return json.loads(data.decode("utf-8-sig"), object_pairs_hook=unique)


def fields(obj, names):
    require(type(obj) is dict and set(obj) == set(names.split()), "expected: " + names)


def string(value):
    require(type(value) is str and 0 < len(value) <= 500 and value == value.strip()
            and all(c.isprintable() for c in value), "missing or unsafe text")
    return value


def identifier(value):
    require(re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_.:-]{0,79}", string(value)), "invalid ID")
    return value


def amount(n):
    require(type(n) is int and 0 < n <= 10**12, "expected positive integer")
    return n


def instant(value):
    require(re.fullmatch(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,6})?)?(Z|[+-]\d{2}:\d{2})", string(value)), "ISO time with offset required")
    dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if not value.endswith("Z"):
        require(int(value[-2:]) < 60 and int(value[-5:-3]) <= 14
                and (int(value[-5:-3]) < 14 or value[-2:] == "00"), "invalid UTC offset")
    require(dt.tzinfo is not None, "time zone required")
    return dt


def digest(obj):
    return hashlib.sha256(json.dumps(obj, sort_keys=True, separators=(",", ":"),
                                     ensure_ascii=False).encode()).hexdigest()


def reference(value):
    return " ".join(normalize("NFKC", string(value)).casefold().split())


TYPES = {
    "matter": "label",
    "confirm": "case party label unit qty",
    "dispatch_check": "case status pending_qty unit text",
    "clue": "case topic level text replaces",
    "hold": "case text", "release": "case hold text",
    "cancel": "key text", "not_done": "key text",
    "case": "party label unit qty", "signed": "case qty", "reserved": "case qty",
    "received": "party cents", "match": "case payment cents", "note": "case text",
    "task": "case key text owner due", "uncertain": "key text", "done": "key text",
}

TOPICS = ("general", "customer", "goods", "supplier", "logistics", "terms",
          "delivery", "receipt", "cash", "access", "exception", "owner")
LEVELS = ("reported", "document", "checked", "disputed")


def check(doc):
    fields(doc, "format business as_of scope events")
    require(doc["format"] == "human-to-ai/1", "unsupported format")
    identifier(doc["business"])
    string(doc["scope"])
    cutoff = instant(doc["as_of"])
    require(type(doc["events"]) is list and doc["events"], "empty events")
    seen, proofs, cases, money, tasks, notes, matters = {}, set(), {}, {}, {}, [], {}
    active, holds = {}, {}
    for e in doc["events"]:
        require(type(e) is dict, "invalid event")
        k = string(e.get("kind"))
        require(k in TYPES, "unknown event")
        fields(e, "id kind ref at " + TYPES[k])
        eid = identifier(e["id"])
        require(eid not in seen, "duplicate ID " + eid)
        seen[eid] = e
        require(instant(e["at"]) <= cutoff, "event past cutoff")
        proof = (k, reference(e["ref"]))
        if k in ("case", "matter", "confirm", "received", "signed", "reserved", "done", "match", "dispatch_check"):
            require(proof not in proofs, "duplicate source " + k)
            proofs.add(proof)
        for name in TYPES[k].split():
            if name == "pending_qty":
                require(e[name] is None or type(e[name]) is int and 0 <= e[name] <= 10**12,
                        "invalid pending quantity")
            elif name in ("cents", "qty"):
                amount(e[name])
            elif name == "replaces" and e[name] is None:
                continue
            elif name in ("case", "payment", "key", "party", "hold", "replaces"):
                identifier(e[name])
            else:
                string(e[name])
        if "case" in e:
            c = cases.get(e["case"])
            require(c is not None or (k in ("confirm", "task", "note", "clue", "hold", "release") and e["case"] in matters),
                    "unknown case or unquantified matter")
        if k == "matter":
            matters[eid] = e
        elif k == "case":
            cases[eid] = {**e, "signed": 0, "reserved": 0, "matched_cents": 0}
        elif k == "confirm":
            original = matters.pop(e["case"], None)
            require(original is not None and instant(e["at"]) >= instant(original["at"]),
                    "confirm an existing unquantified matter only once")
            require(reference(e["ref"]) != reference(original["ref"]), "separate order evidence required")
            cases[e["case"]] = {**e, "id": e["case"], "confirmed_by": eid,
                                "signed": 0, "reserved": 0, "matched_cents": 0}
        elif k in ("signed", "reserved"):
            c[k] += e["qty"]
            require(c[k] <= c["qty"], "quantity exceeds confirmed scope")
            if "dispatch_check" in c:
                c["dispatch_needs_refresh"] = True
            latest = c.get("last_goods_at",c["at"])
            c["last_goods_at"] = max(latest,e["at"],key=instant)
        elif k == "dispatch_check":
            prior = c.get("dispatch_check")
            require(instant(e["at"]) >= instant(c.get("last_goods_at",c["at"])),
                    "dispatch check precedes order or stock movement")
            require(not prior or instant(e["at"]) > instant(prior["at"]), "ambiguous dispatch check order")
            require(reference(e["ref"]) != reference(c["ref"]), "independent dispatch evidence required")
            require(e["unit"] == c["unit"], "dispatch unit differs")
            if e["status"] == "pending":
                amount(e["pending_qty"])
                require(e["pending_qty"] <= c["qty"]-c["signed"], "pending quantity exceeds unsigned balance")
            elif e["status"] == "no_remaining":
                require(e["pending_qty"] == 0, "remaining quantity must be zero")
            else:
                require(e["status"] in ("in_transit","unknown") and e["pending_qty"] is None,
                        "unknown or in-transit quantity must not be inferred")
            c.update(dispatch_check=e,dispatch_needs_refresh=False)
        elif k == "received":
            money[eid] = {**e, "unmatched_cents": e["cents"]}
        elif k == "match":
            require(e["payment"] in money, "payment missing")
            p = money[e["payment"]]
            require(c["party"] == p["party"], "different party")
            require(instant(e["at"]) >= instant(p["at"]), "match precedes payment")
            require(e["cents"] <= p["unmatched_cents"], "over-allocation")
            p["unmatched_cents"] -= e["cents"]
            c["matched_cents"] += e["cents"]
        elif k == "note":
            notes.append(e)
        elif k == "clue":
            require(e["topic"] in TOPICS and e["level"] in LEVELS, "unknown topic or evidence level")
            prior = e["replaces"]
            if prior is not None:
                old = active.get(prior)
                require(old and old["case"] == e["case"] and old["topic"] == e["topic"],
                        "only replace one active clue of the same matter and topic")
                require(instant(e["at"]) >= instant(old["at"]), "replacement precedes original")
                require(e["level"] != "reported", "new hearsay cannot replace an earlier record")
                if old["level"] == "disputed" and e["level"] != "disputed":
                    require(e["level"] == "checked" and reference(old["ref"]) != reference(e["ref"]),
                            "independent verification required to resolve a dispute")
                del active[prior]
            active[eid] = e
        elif k == "hold":
            holds[eid] = e
        elif k == "release":
            old = holds.get(e["hold"])
            require(old and e["case"] == old["case"] and instant(e["at"]) >= instant(old["at"]),
                    "invalid hold reference")
            require(reference(old["ref"]) != reference(e["ref"]), "separate release evidence required")
            del holds[e["hold"]]
        elif k == "task":
            require(e["key"] not in tasks, "task key already exists")
            if e["due"] != "unknown":
                instant(e["due"])
            tasks[e["key"]] = {**e, "state": "draft"}
        else:
            t = tasks.get(e["key"])
            require(t and t["state"] not in ("done","cancel","not_done"), "unknown or finished task")
            require(not (t["state"] == "uncertain" and k == "cancel"), "reconcile unknown result before cancellation")
            if k == "not_done":
                require(t["state"] == "uncertain", "only resolve a previously unknown result")
            if t["state"] == "uncertain" and k in ("done", "not_done"):
                require(reference(t["last"]["ref"]) != reference(e["ref"]), "independent result evidence required")
            require(instant(e["at"]) >= instant(t.get("last", t)["at"]), "reversed task time")
            t.update(state=k, last=e)
    for e in active.values():
        c = cases.get(e["case"])
        if c and c.get("dispatch_check") and e["topic"] in ("general","delivery","logistics","goods","exception"):
            if instant(e["at"]) >= instant(c["dispatch_check"]["at"]):
                c["dispatch_needs_refresh"] = True
    for c in cases.values():
        c["not_yet_evidenced"] = c["qty"] - c["signed"]
    return {"mode": "review_only", "business": doc["business"], "scope": doc["scope"],
            "as_of": doc["as_of"], "revision": digest(doc), "cases": cases,
            "payments": money, "tasks": tasks, "notes": notes, "matters": matters,
            "active_clues": active, "holds": holds,
            "warning": "只汇总提供的凭据。0 表示未录到，不证明未发生。未见签收不等于未发货。"}


def merge(doc, delta):
    old = check(doc)
    fields(delta, "business base as_of events")
    require(delta["business"] == old["business"] and delta["base"] == old["revision"],
            "stale revision or different business")
    require(instant(delta["as_of"]) >= instant(doc["as_of"]), "cutoff moved backwards")
    require(type(delta["events"]) is list and delta["events"], "no new events")
    events = {e["id"]: e for e in doc["events"]}
    for e in delta["events"]:
        require(type(e) is dict, "invalid event")
        eid = identifier(e.get("id"))
        require(eid not in events or digest(events[eid]) == digest(e), "conflicting event ID")
        events[eid] = e
    updated = {**doc, "as_of": delta["as_of"], "events": list(events.values())}
    check(updated)
    return updated


def propose(doc, key):
    state = check(doc)
    task = state["tasks"].get(identifier(key))
    require(task and task["state"] == "draft", "not an open draft")
    pending = [t["key"] for t in state["tasks"].values()
               if t["case"] == task["case"] and t["state"] == "uncertain"]
    c = state["cases"].get(task["case"])
    if c and c.get("dispatch_check") and (c["dispatch_needs_refresh"] or c["dispatch_check"]["status"] in ("unknown","in_transit")):
        pending.append(c["dispatch_check"]["id"])
    require(not any(h["case"] == task["case"] for h in state["holds"].values()), "matter on hold")
    require(not any(c["case"] == task["case"] and c["level"] == "disputed" for c in state["active_clues"].values()),
            "unresolved dispute")
    token = digest([state["business"], task["case"], key])
    return {"format": "internal-task-draft/1", "mode": "preview_only",
            "business": state["business"], "idempotency_key": token,
            "base": state["revision"], "task": task, "check_before_action": pending,
            "restriction": "只可准备草稿。须先查清结果不明的动作，禁止换键重试。" if pending else "仅供审阅。",
            "authorized": False}


def sheet(doc):
    state = check(doc)
    buf = io.StringIO(newline="")
    rows = csv.writer(buf, lineterminator="\r\n")
    rows.writerow(["事项", "名称", "约定数量", "单位", "签收凭据数量", "未见签收数量",
                   "有凭据归属金额(分)", "未认领收款(分)", "待办状态", "下一步", "负责人", "时限", "出处"])

    def safe(v):
        return "'" + v if str(v).lstrip().startswith(("=", "+", "-", "@", "＝", "＋", "－", "＠")) else v
    for m in state["matters"].values():
        rows.writerow(map(safe, [m["id"], m["label"], "", "", "", "", "", "", "范围待核", "", "", "", m["ref"]]))
    for c in state["cases"].values():
        rows.writerow(map(safe, [c["id"], c["label"], c["qty"], c["unit"], c["signed"],
                                 c["not_yet_evidenced"], c["matched_cents"], "", "", "", "", "", c["ref"]]))
        if c.get("dispatch_check"):
            d = c["dispatch_check"]
            remaining = "未知" if d["pending_qty"] is None else str(d["pending_qty"])+d["unit"]
            flag = "待重新核实" if c["dispatch_needs_refresh"] else d["status"]
            rows.writerow(map(safe, [c["id"], "发运核实", "", "", "", "", "", "", flag,
                                     "待发 "+remaining+" · "+d["text"], "", d["at"], d["ref"]]))
    for clue in state["active_clues"].values():
        rows.writerow(map(safe, [clue["case"], clue["topic"], "", "", "", "", "", "", clue["level"],
                                 clue["text"], "", "", clue["ref"]]))
    for n in state["notes"]:
        rows.writerow(map(safe, [n["case"], n["id"], "", "", "", "", "", "", "原始备注", n["text"], "", "", n["ref"]]))
    for h in state["holds"].values():
        rows.writerow(map(safe, [h["case"], h["id"], "", "", "", "", "", "", "暂停", h["text"], "", "", h["ref"]]))
    for p in state["payments"].values():
        if p["unmatched_cents"]:
            rows.writerow(map(safe, [p["id"], p["party"], "", "", "", "", "", p["unmatched_cents"],
                                     "待认领", "", "", "", p["ref"]]))
    for t in state["tasks"].values():
        rows.writerow(map(safe, [t["case"], t["key"], "", "", "", "", "", "", t["state"],
                                 t["text"], t["owner"], t["due"], t.get("last", t)["ref"]]))
        if t.get("last"):
            last = t["last"]
            rows.writerow(map(safe, [t["case"], t["key"], "", "", "", "", "", "", "进度凭据",
                                     last["text"], "", last["at"], last["ref"]]))
    return buf.getvalue()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=("check", "append", "draft", "csv", "plan", "stress"))
    parser.add_argument("input", type=Path)
    parser.add_argument("extra", nargs="?")
    parser.add_argument("--out", type=Path, help="new local file only")
    args = parser.parse_args()
    require(bool(args.extra) == (args.command in {"append", "draft"}), "append needs a delta, draft needs a task key")
    doc = load(args.input)
    if args.command in ("plan", "stress"):
        from capacity import plan, stress
        result = plan(doc) if args.command == "plan" else stress(doc)
    elif args.command == "append":
        result = merge(doc, load(args.extra))
    elif args.command == "draft":
        result = propose(doc, args.extra)
    elif args.command == "csv":
        result = sheet(doc)
    else:
        result = check(doc)
    text = result if isinstance(result, str) else json.dumps(result, ensure_ascii=False, indent=2) + "\n"
    if args.out:
        encoding = "utf-8-sig" if args.command == "csv" else "utf-8"
        require(args.out.suffix.lower() == (".csv" if args.command == "csv" else ".json"), "invalid output suffix")
        if args.command == "append":
            require(len(text.encode()) <= 4_000_000, "output would exceed 4 MB")
        with args.out.open("x", encoding=encoding, newline="") as stream:
            stream.write(text)
    else:
        sys.stdout.buffer.write(text.encode())


if __name__ == "__main__":
    try:
        main()
    except (ValueError, OSError, RecursionError) as error:
        print("STOP:", error, file=sys.stderr)
        sys.exit(2)
