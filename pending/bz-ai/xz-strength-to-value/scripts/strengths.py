import json
import sys
from collections import defaultdict

SKILLS = {
    "domain_judgment": ("专业判断", "Domain judgment"),
    "process_design": ("流程设计", "Process design"),
    "automation": ("自动化落地", "Automation delivery"),
    "teaching": ("知识传递", "Teaching and explanation"),
    "customer_discovery": ("需求识别", "Customer discovery"),
    "quality_control": ("质量验证", "Quality verification"),
    "delivery": ("交付执行", "Delivery execution"),
}

VALID_STATES = frozenset({"observed", "self_reported", "hypothesis", "unknown"})


def _non_empty_str(value):
    return isinstance(value, str) and bool(value.strip())


def run(data):
    if not isinstance(data, dict) or not isinstance(data.get("events"), list):
        return {"status": "INVALID_INPUT"}
    evidence = defaultdict(list)
    leads = []
    unknown = []
    ids = set()
    paid = []
    for e in data["events"]:
        if not isinstance(e, dict):
            return {"status": "INVALID_INPUT"}
        k = e.get("id")
        tags = e.get("tags", [])
        if (not _non_empty_str(k) or k in ids
                or not isinstance(tags, list)
                or any(not isinstance(t, str) or t not in SKILLS for t in tags)):
            return {"status": "INVALID_INPUT"}
        ids.add(k)
        state = e.get("state")
        if not isinstance(state, str) or state not in VALID_STATES:
            return {"status": "INVALID_INPUT"}
        required = ("action", "result", "reference")
        grounded = (
            state in {"observed", "self_reported"}
            and all(_non_empty_str(e.get(f)) for f in required)
        )
        if not grounded:
            unknown.append(k)
            continue
        for t in sorted(set(tags)):
            evidence[t].append({"id": k, "state": state})
        if (e.get("payment_received") is True
                and _non_empty_str(e.get("payment_reference"))
                and state == "observed"):
            paid.append(k)
        if _non_empty_str(e.get("audience")) and _non_empty_str(e.get("task")):
            leads.append({
                "event_id": k,
                "audience": e["audience"],
                "task": e["task"],
                "payment_verified": k in paid,
            })
    ranked = []
    for tag, refs in evidence.items():
        n = sum(r["state"] == "observed" for r in refs)
        ranked.append({
            "tag": tag,
            "name_zh": SKILLS[tag][0],
            "name_en": SKILLS[tag][1],
            "evidence": refs,
            "observed_count": n,
            "self_reported_count": len(refs) - n,
            "assessment": (
                "repeated_observation" if n >= 2
                else "observed_once" if n
                else "self_reported_only"
            ),
        })
    ranked.sort(key=lambda r: (-r["observed_count"], -r["self_reported_count"], r["tag"]))
    return {
        "status": "REVIEW" if ranked else "NEEDS_EXAMPLES",
        "strengths": ranked,
        "opportunity_leads": leads,
        "unconfirmed_event_ids": unknown,
        "payment_evidence_ids": paid,
        "market_validated": False,
        "personality_test": False,
        "requires_user_review": True,
    }


def main(argv=None):
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    args = sys.argv[1:] if argv is None else list(argv)
    if len(args) != 1 or not args[0].strip():
        print(json.dumps({"status": "INVALID_INPUT"}, ensure_ascii=False, indent=2))
        return 0
    try:
        with open(args[0], encoding="utf-8-sig") as f:
            payload = json.load(f)
    except (OSError, ValueError, TypeError):
        print(json.dumps({"status": "INVALID_INPUT"}, ensure_ascii=False, indent=2))
        return 0
    print(json.dumps(run(payload), ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
