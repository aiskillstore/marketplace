"""Compare intended Bluesky outcomes with supplied, time-bounded platform records.

No network, no waiting, no fetches, no writes, and never a retry decision.
"""
from collections import Counter, defaultdict
from datetime import timedelta
import json
import re
import sys
import unicodedata

sys.dont_write_bytecode = True
from audit_queue import instant, safe_text
from check import LIMIT, array, exact, invalid, opaque, public_url, require, unique

DID = re.compile(r"did:plc:[a-z2-7]{24}")
POST_ID = re.compile(r"at://(did:plc:[a-z2-7]{24})/app\.bsky\.feed\.post/[2-7a-j][a-z2-7]{12}")
LINK = "app.bsky.richtext.facet#link"
POST = "app.bsky.feed.post"
STATES = ("error", "accepted", "published", "unknown")
ACTIONS = {
    "observed": "Keep the evidence for this ID. Avoid sending a second copy.",
    "different": "Inspect this record and the approved original. Escalate a confirmed mismatch.",
    "unresolved": "Obtain a fresh, uniquely bound record before deciding. Missing evidence cannot establish failure.",
}


def facets(record):
    """Validate nonoverlapping UTF-8 ranges and extract text link targets only."""
    if (type(record) is not dict or record.get("$type") != POST or
            type(record.get("text")) is not str or type(record.get("facets", [])) is not list):
        raise ValueError("Not a supported post record")
    raw = record["text"].encode()
    ranges = []
    links = []
    for f in record.get("facets", []):
        if type(f) is not dict or type(f.get("index")) is not dict:
            raise ValueError("Missing range")
        a, b = (f["index"].get(k) for k in ("byteStart", "byteEnd"))
        if type(a) is not int or type(b) is not int or not 0 <= a < b <= len(raw):
            raise ValueError("Bad range")
        label = raw[a:b].decode()
        ranges.append((a, b))
        features = f.get("features")
        if not isinstance(features, list) or not features:
            raise ValueError("Missing features")
        targets = []
        for entry in features:
            if type(entry) is not dict or type(entry.get("$type")) is not str:
                raise ValueError("Bad feature")
            if entry["$type"] == LINK:
                target = entry.get("uri")
                if type(target) is not str or not target:
                    raise ValueError("Missing link")
                targets.append(target)
        if targets:
            if (len(targets) != 1 or len(features) != 1 or
                not any(unicodedata.category(c)[0] in "LNPS" for c in label)):
                raise ValueError("Ambiguous target or empty label")
            links.append((targets[0], label))
    ranges.sort()
    if any(b > c for (_, b), (c, _) in zip(ranges, ranges[1:])):
        raise ValueError("Overlapping ranges")
    return links


def examine(expected, references, posts, used, fresh, observed_at):
    if not fresh:
        return "unresolved", "stale_observation"
    if not references:
        return "unresolved", "no_record_id"
    if len(references) > 1:
        return "unresolved", "more_than_one_record_id"
    uri = next(iter(references))
    if used[uri] != 1:
        return "unresolved", "record_id_reused"
    if POST_ID.fullmatch(uri)[1] != expected["account"]:
        return "different", "receipt_points_to_another_account"
    matches = posts.get(uri, [])
    if len(matches) != 1:
        return "unresolved", "record_missing_or_ambiguous"
    post = matches[0]
    if not isinstance(post.get("author"), dict) or post["author"].get("did") != expected["account"]:
        return "unresolved", "unconfirmed_author"
    try:
        record = post.get("record")
        links = facets(record)
        reported = instant(record.get("createdAt"))
    except (ValueError, TypeError, OverflowError):
        return "unresolved", "invalid_record_or_link_ranges"
    if reported > observed_at or not (instant(expected["from"]) <= reported <= instant(expected["until"])):
        return "unresolved", "outside_expected_time"
    if not safe_text(record["text"]):
        return "unresolved", "review_text_encoding"
    if len(links) == 0:
        return "unresolved", "no_structured_text_link"
    if len(links) > 1:
        return "unresolved", "multiple_text_links"
    if links[0][0] != expected["url"]:
        return "different", "text_link_changed"
    if "text" in expected and record["text"] != expected["text"]:
        return "different", "copy_changed"
    if "media" in expected:
        embed = record.get("embed") or {}
        if not isinstance(embed, dict):
            return "unresolved", "unconfirmed_media"
        if embed.get("$type") == "app.bsky.embed.recordWithMedia":
            embed = embed.get("media")
        kind = expected["media"]
        if (not isinstance(embed, dict) or embed.get("$type") != "app.bsky.embed." + kind
                or not embed.get(kind)):
            return "unresolved", "unconfirmed_media"
        if kind == "video" and not isinstance(embed[kind], dict):
            return "unresolved", "unconfirmed_media"
        if kind == "images" and not (isinstance(embed[kind], list)
                and all(isinstance(i, dict) and isinstance(i.get("image"), dict)
                        and i["image"] for i in embed[kind])):
            return "unresolved", "unconfirmed_media"
    return "observed", "supplied_fields_match"


def evaluate(data, counts_only=False):
    exact(data, "as_of observed_at max_age_minutes expected attempts response")
    as_of = instant(data["as_of"])
    observation = instant(data["observed_at"])
    age = data["max_age_minutes"]
    require(type(age) is int and 1 <= age <= 10080 and observation <= as_of)
    fresh = as_of - observation <= timedelta(minutes=age)
    items = {}
    for item in array(data["expected"], high=25):
        exact(item, "id account from until url", "text media")
        k = opaque(item["id"])
        require(k not in items and type(item["account"]) is str and DID.fullmatch(item["account"]))
        public_url(item["url"])
        require(instant(item["from"]) <= instant(item["until"]))
        if "text" in item:
            require(safe_text(item["text"]))
        if "media" in item:
            require(item["media"] in ("video", "images"))
        items[k] = item
    refs = defaultdict(set)
    claims = defaultdict(set)
    for a in array(data["attempts"], low=0, high=125):
        exact(a, "id state uri")
        k = opaque(a["id"])
        require(k in items and a["state"] in STATES)
        claims[k].add(a["state"])
        if a["uri"] is not None:
            require(type(a["uri"]) is str and POST_ID.fullmatch(a["uri"]))
            refs[k].add(a["uri"])
    used = Counter(u for group in refs.values() for u in group)
    require(len(used) <= 25)
    exact(data["response"], "posts")
    posts = defaultdict(list)
    for p in array(data["response"]["posts"], low=0, high=25):
        require(type(p) is dict and type(p.get("uri")) is str and POST_ID.fullmatch(p["uri"]))
        require(p["uri"] in used)
        posts[p["uri"]].append(p)
    rows = {}
    notes = defaultdict(list)
    for k, item in items.items():
        label, reason = examine(item, refs[k], posts, used, fresh, observation)
        rows[k] = label
        notes[reason].append(k)
        if label == "observed" and "error" in claims[k]:
            notes["record_found_despite_error"].append(k)
        if label != "observed" and "published" in claims[k]:
            notes["publication_claim_needs_review"].append(k)
    return {
        "scope": "Supplied Bluesky records only. Times and freshness come from the caller.",
        "counts": {s: list(rows.values()).count(s) for s in ACTIONS},
        **({} if counts_only else {"ids_by_result": {
            kind: [rid for rid, status in rows.items() if status == kind] for kind in ACTIONS
        }}),
        "by_reason": {k: (len(v) if counts_only else v) for k, v in notes.items()},
        "actions": ACTIONS,
        "retry_authorized": False,
        "limits": "A match covers the stated record ID, account, time window and one structured destination. "
                  "Copy and media kind are checked only when requested. It cannot establish current visibility, "
                  "media identity, absence of duplicates, working links, clicks or attribution."
    }


def main():
    try:
        require(sys.argv[1:] in ([], ["--counts-only"]))
        raw = sys.stdin.buffer.read(LIMIT + 1)
        require(len(raw) <= LIMIT)
        data = json.loads(raw, object_pairs_hook=unique, parse_constant=invalid)
        answer = evaluate(data, counts_only=bool(sys.argv[1:]))
    except (ValueError, TypeError, OverflowError, RecursionError):
        print(json.dumps({"decision": "invalid", "message": "Check sanitized inputs against the Bluesky receipt guide.",
                          "retry_authorized": False}))
        return 2
    print(json.dumps(answer, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
