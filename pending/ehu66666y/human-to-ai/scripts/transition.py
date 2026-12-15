"""Process-level diagnostics. No individual scoring or employment decisions."""
import argparse
import json
import sys
from handoff import fields, identifier, load, require, string


def prepare(doc):
    fields(doc, "work trials")
    require(type(doc["work"]) is list and doc["work"] and type(doc["trials"]) is list, "missing work")
    require(len(doc["work"]) <= 500 and len(doc["trials"]) <= 10000, "split by independent workflows")
    items, order = {}, []
    for w in doc["work"]:
        fields(w, "id name requires input output proof exception owner backup mode count before after setup")
        key = identifier(w["id"])
        require(key not in items, "duplicate process")
        require(type(w["requires"]) is list, "expected dependency list")
        for v in w["requires"]:
            identifier(v)
        require(len(set(w["requires"])) == len(w["requires"]), "duplicate dependency")
        for k in ("name", "input", "output", "proof", "exception", "owner", "mode"):
            string(w[k])
        require(w["mode"] in ("internal", "approval", "physical"), "unknown mode")
        if w["backup"] is not None:
            require(string(w["backup"]) != w["owner"], "backup must be independent")
        for k in ("count", "before", "after", "setup"):
            v = w[k]
            require(v is None or (type(v) is int and 0 <= v <= 10**8), "invalid time or count")
        items[key] = w
    pending = {k:set(w["requires"]) for k,w in items.items()}
    while pending:
        ready = [k for k,deps in pending.items() if not deps]
        require(ready, "unknown dependency or cycle")
        order.extend(ready)
        for k in ready:
            del pending[k]
        for deps in pending.values():
            deps.difference_update(ready)
    trials = {}
    for t in doc["trials"]:
        fields(t, "id work branch expected observed side_effect")
        key = identifier(t["id"])
        require(key not in trials and identifier(t["work"]) in items, "duplicate trial or missing work")
        require(string(t["branch"]) in ("ordinary", "exception", "duplicate", "withdrawn"), "invalid branch")
        require(type(t["side_effect"]) is bool, "invalid side_effect")
        trials[key] = {**t, "passed": string(t["expected"]) == string(t["observed"]) and not t["side_effect"]}
    return items, order, trials


def calculate(w):
    if any(w[k] is None for k in ("before", "after", "count")):
        return {"weekly_minutes_saved": None, "setup_weeks": None}
    net = w["count"] * (w["before"] - w["after"])
    return {"weekly_minutes_saved": net,
            "setup_weeks": round(w["setup"] / net, 2) if net > 0 and w["setup"] is not None else None}


def gates(trials, key):
    samples = [t for t in trials.values() if t["work"] == key]
    missing = sorted({"ordinary", "exception", "duplicate", "withdrawn"} - {t["branch"] for t in samples})
    failed = [t["id"] for t in samples if not t["passed"]]
    return {"missing": missing, "failed": failed, "sample_pass": not missing and not failed}


def analyze(command, doc, absent=None):
    items, order, trials = prepare(doc)
    require((command == "absence") == bool(absent), "absence needs one role, other commands need none")
    if command == "flow":
        return [{"id": k, "name": items[k]["name"], "after": items[k]["requires"],
                 "handoffs": [s for s in order if k in items[s]["requires"]]} for k in order]
    if command == "absence":
        require(any(absent in (w["owner"], w["backup"]) for w in items.values()), "role not found")
        blocked, substitute = {}, {}
        for k in order:
            w = items[k]
            upstream = [d for d in w["requires"] if d in blocked]
            if upstream:
                blocked[k] = {"waiting_for": upstream}
            elif w["owner"] == absent:
                if w["backup"]:
                    substitute[k] = w["backup"]
                else:
                    blocked[k] = {"reason": "无人接续"}
        return {"blocked": blocked, "backup_to_verify": substitute, "simulation_only": True}
    if command == "continuity":
        return {"no_backup": [k for k in order if not items[k]["backup"]],
                "onsite": [k for k in order if items[k]["mode"] == "physical"],
                "approval": [k for k in order if items[k]["mode"] == "approval"],
                "missing_evidence": [k for k in order if items[k]["proof"] == "未知"]}
    if command == "guides":
        return {k: {"收到": w["input"], "产出": w["output"], "完成凭据": w["proof"],
                    "停下并转人": w["exception"], "核对人": w["owner"], "替补": w["backup"]}
                for k, w in items.items()}
    if command == "questions":
        result = {}
        for k, w in items.items():
            ask = []
            if not w["backup"]:
                ask.append(f"经手人不在时，谁能从{w['input']}继续？")
            if w["proof"] == "未知":
                ask.append(f"凭什么能确认{w['output']}确实完成了？")
            if w["mode"] == "physical":
                ask.append("需要什么现场条件，谁能到场？")
            if w["mode"] == "approval":
                ask.append("哪一步必须签字，批准会在何时失效？")
            if gates(trials, k)["missing"]:
                ask.append(f"遇到{w['exception']}时，有哪次实际处理可以复核？")
            result[k] = ask
        return result
    if command == "savings":
        return {k: calculate(w) for k, w in items.items()}
    if command == "replay":
        return {"recorded_trials": trials, "coverage": {k: gates(trials, k) for k in order},
                "permission_granted": False}
    if command == "pilot":
        candidates, hold = [], {}
        for k, w in items.items():
            net = calculate(w)["weekly_minutes_saved"]
            reasons = []
            if w["mode"] != "internal":
                reasons.append("保留现场或批准环节")
            if w["proof"] == "未知":
                reasons.append("缺验收依据")
            if net is None or net <= 0:
                reasons.append("净节省未知或不为正")
            if gates(trials, k)["failed"]:
                reasons.append("存在失败案例")
            if reasons:
                hold[k] = reasons
            else:
                candidates.append({"id": k, "weekly_minutes_saved": net, "tests": gates(trials, k)})
        return {"try_read_only_first": sorted(candidates, key=lambda r: -r["weekly_minutes_saved"]),
                "hold": hold, "permission_granted": False}
    raise ValueError("unknown command")


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("command", choices="flow absence continuity guides questions savings replay pilot".split())
    p.add_argument("file")
    p.add_argument("role", nargs="?")
    a = p.parse_args()
    try:
        sys.stdout.buffer.write((json.dumps(analyze(a.command, load(a.file), a.role), ensure_ascii=False, indent=2) + "\n").encode())
    except (ValueError, OSError, RecursionError) as exc:
        print("STOP:", exc, file=sys.stderr)
        sys.exit(2)
