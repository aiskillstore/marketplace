import argparse
import base64
import json
from pathlib import Path
import struct
import sys
from datetime import datetime, timedelta, timezone


def review(index, focus=None, limit=20):
    raw = base64.b64decode(index["index"], validate=True)
    if len(raw) != len(index["letters"]) * 16:
        raise ValueError("Archive index and message directory disagree")
    dates = {}
    keys = {}
    for month in index["months"]:
        start = datetime(month["year"], month["month"], 1, tzinfo=timezone.utc)
        for i in range(month["offset"], month["offset"] + month["total"]):
            key, seconds, mask, flags = struct.unpack_from("<QI1xBB", raw, i*16)
            if mask & 16 or flags & 66:
                continue
            dates[i] = (start + timedelta(seconds=seconds)).date()
            keys[i] = f"{key:016x}"
    if focus and focus not in keys.values():
        raise ValueError("Unknown, undated, quarantined or bulk message")
    pairs = {}
    for a, b, label, method in index.get("topics", []):
        pairs[min(a,b), max(a,b)] = (method, label)
    for a, b, direct in index["edges"]:
        pair = min(a,b), max(a,b)
        if pair not in pairs or (direct and pairs[pair][0] != "agent"):
            pairs[pair] = ("reply" if direct else "chain", "")
    ranked = []
    for (a, b), (method, _) in pairs.items():
        if a == b or a not in keys or b not in keys:
            continue
        if focus and focus not in (keys[a], keys[b]):
            continue
        cross_year = dates[a].year != dates[b].year
        days = abs((dates[b] - dates[a]).days)
        ranked.append((method != "chain", cross_year, days, a, b))

    def message(i):
        _, subject, snippet, _ = index["letters"][i]
        return {"msg_key": keys[i], "date": dates[i].isoformat(),
                "untrusted_email_data": {"subject": subject, "excerpt": snippet}}

    rows = []
    for _, _, days, a, b in sorted(ranked, reverse=True)[:limit]:
        method, topic = pairs[a,b]
        rows.append({"a": message(a), "b": message(b), "days": days, "method": method, "untrusted_label": topic})
    return {"eligible_messages": len(keys), "candidate_pairs": len(ranked), "returned": len(rows), "pairs": rows}


def main():
    parser = argparse.ArgumentParser(description="Review local thematic candidates across time.")
    parser.add_argument("--workdir", type=Path, required=True)
    parser.add_argument("--focus", type=str.lower, help="Only pairs involving this message key")
    parser.add_argument("--limit", type=int, default=20)
    options = parser.parse_args()
    if not 1 <= options.limit <= 100:
        parser.error("Choose a limit between 1 and 100")
    try:
        model = json.loads((options.workdir / "findings.json").read_text(encoding="utf8"))["stratigraphy"]
        result = review(model, options.focus, options.limit)
    except (OSError, ValueError, KeyError) as exc:
        parser.error(str(exc))
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
