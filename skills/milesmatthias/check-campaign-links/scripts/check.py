"""Check campaign link intent locally. No network, logins, publishing or file writes."""
from datetime import datetime, timezone
import json
from pathlib import Path
import re
import sys
import unicodedata
from urllib.parse import urlsplit

sys.dont_write_bytecode = True


def reference(filename):
    """Read a bundled fixture or policy table from source or the single-file CLI."""
    archive = getattr(getattr(__spec__, "loader", None), "archive", None)
    if archive:
        from zipfile import ZipFile

        with ZipFile(archive) as package:
            return json.loads(package.read("references/" + filename))
    path = Path(__file__).resolve().parents[1] / "references" / filename
    return json.loads(path.read_bytes())


RULES = reference("rules.json")
LIMIT = 2 * 1024 * 1024
X = ("x_post", "x_reply", "x_article")
FORMATS = X + ("linkedin_comment",)
KINDS = ("none", "link", "link_only", "link_with_underscore")
UNSUPPORTED = "unsupported_placement"
CHECK = "verify"
RISK = "hold"
CLEAR = "no_known_link_conflict"


def require(cond):
    if not cond:
        raise ValueError("Unsupported input")


def unique(pairs):
    result = {}
    for k, v in pairs:
        require(k not in result)
        result[k] = v
    return result


def invalid(_):
    raise ValueError("Invalid JSON")


def exact(obj, required, optional=""):
    keys = set(required.split())
    require(type(obj) is dict and keys <= set(obj) <= keys | set(optional.split()))


def count(n, cap=1000000):
    require(type(n) is int and 0 <= n <= cap)
    return n


def opaque(value):
    require(type(value) is str and re.fullmatch(r"[A-Za-z0-9_-]{1,64}", value))
    return value


def array(rows, low=1, high=5000):
    require(type(rows) is list and low <= len(rows) <= high)
    return rows


def new(kind, ids):
    return {
        "check": kind, "policy_as_of": RULES["checked"],
        "refresh_rules_before_live_use": True,
        "snapshot_is_from_another_utc_date": datetime.now(timezone.utc).date().isoformat() != RULES["checked"],
        "account_checked": False,
        "limits": "Link conditions only. No claim of permission, publication, URL safety, clicks, availability or attribution. Never retry or repost from this result.",
        "sources": {i: RULES["sources"][i]["url"] for i in ids}
    }


def group(result, rows):
    # Each decision is keyed by a reason, with no input post content in the result.
    summary = {}
    decisions = {}
    for rid, status, why in rows:
        decisions.setdefault(status, {}).setdefault(why, []).append(rid)
        summary[status] = summary.get(status, 0) + 1
    result["counts"] = summary
    result["rows_by_reason"] = decisions
    return result


def linked_rows(items, decisions):
    # A plain parent can lose its call to action if the only link is in a reply.
    groups = {p["id"]: p["group"] for p in items if "group" in p}
    at_risk = {groups[k] for k, status, _ in decisions if k in groups and status in (CHECK, RISK)}
    for rid, status, why in decisions:
        if groups.get(rid) in at_risk and status not in (RISK, CHECK):
            yield rid, RISK, "review_entire_dependent_group"
        else:
            yield rid, status, why


def postiz(route, items):
    exact(route, "service deployment", "version stripping")
    deployed = route["deployment"]
    version = route.get("version", "unknown")
    setting = route.get("stripping", "unknown")
    require(deployed in ("hosted", "self_hosted") and setting in ("on", "off", "unknown"))
    require(type(version) is str)
    policy = RULES["postiz"].get(version)
    doc = new("postiz", ("ppaid", "pmcpcom", "powner", "pxart", "pifix", "p2338", "preach"))
    if policy:
        doc["sources"].update({"x_source": policy["source_x"], "linkedin_source": policy["source_linkedin"]})
    doc["next"] = ("Keep link-dependent jobs on hold until current settings and draft content are checked. "
                   "A hosted issue report cannot settle a current workspace. Turning off shortening does not disable stripping. "
                   "A reply can also lose the URL. Review every member of the affected thread. "
                   "Do not change the requested format or omit a URL.")
    answers = []
    for row in items:
        rid, place, label = row["id"], row["format"], row["link"]
        if label == "none":
            ans = CLEAR, "no_requested_link"
        elif place == "linkedin_comment":
            if not policy:
                ans = CHECK, "linkedin_version_unconfirmed"
            elif policy["comment_escape"] and label == "link_with_underscore":
                ans = RISK, "older_comment_path_escapes_underscores"
            elif policy["comment_escape"]:
                ans = CHECK, "review_old_comment_escaping"
            else:
                ans = CLEAR, "old_linkedin_comment_escape_removed"
        elif place == "x_article" and policy and policy["article_exception"]:
            ans = CLEAR, "article_body_exempt_from_this_strip_rule"
        elif place == "x_article" and not policy:
            ans = CHECK, "article_behavior_depends_on_build"
        elif setting == "on":
            ans = RISK, ("url_only_may_be_empty" if label == "link_only" else "effective_setting_strips_x_urls")
        elif setting == "off" and policy:
            ans = CLEAR, "this_strip_rule_confirmed_off"
        elif deployed == "hosted":
            ans = CHECK, "hosted_x_link_loss_reported_check_current_saved_copy"
        else:
            ans = CHECK, "verify_effective_strip_setting_and_build"
        answers.append((rid, *ans))
    if any(item["format"] == "x_article" for item in items):
        doc["article"] = ("Check article eligibility, body links, status and account separately. "
                          "A source fix cannot restore URLs previously removed from a saved copy.")
        doc["sources"]["format"] = RULES["sources"]["pxguide"]["url"]
    return group(doc, linked_rows(items, answers))


def adapt(route, items):
    exact(route, "service appsumo_tier method", "available")
    table = RULES["adaptlypost"]
    tier = route["appsumo_tier"]
    method = route["method"]
    require(type(tier) is str and tier in table["appsumo_credits"])
    require(method in ("bulk", "single_default", "single_keep", "unknown"))
    available = count(route["available"]) if "available" in route else None
    doc = new("adaptlypost", ("adpri", "atiming", "appclifile", "aspec", "abulk", "aval", "acreate"))
    doc["next"] = ("Review each clickable X post individually using a supported single-post path with twitterKeepLinks true. "
                   "Validate by account and confirm uncommitted credits for the publication cycle. Never drop a link to reduce cost.")
    plain, links, outside = [], [], []
    for row in items:
        if row["format"] != "x_post":
            outside.append(row["id"])
        else:
            (plain if row["link"] == "none" else links).append(row["id"])
    answers = [(rid, CHECK, UNSUPPORTED) for rid in outside]
    a, b = table["x_plain"], table["x_link"]
    need = a * len(plain) + b * len(links)
    doc["credits_for_supported_rows"] = {"included": table["appsumo_credits"][tier], "uncommitted": available,
                                         "needed_if_preserved": need,
                                         "shortfall": None if available is None else max(0, need - available)}
    if available is not None:
        np = min(len(plain), available // a)
        nl = min(len(links), (available - a * np) // b)
        doc["proposal_if_single_keep_confirmed"] = {
            "plain": plain[:np], "individual_with_flag": links[:nl],
            "hold_for_credits": plain[np:] + links[nl:], "credits_left": available - a * np - b * nl}
    for i, rid in enumerate(plain):
        if available is None:
            ans = CHECK, "unknown_credits"
        elif i >= np:
            ans = RISK, "insufficient_credits"
        else:
            ans = CLEAR, "no_requested_link"
        answers.append((rid, *ans))
    for i, rid in enumerate(links):
        if method == "bulk":
            ans = RISK, "bulk_cannot_request_clickable_links"
        elif method == "single_default":
            ans = RISK, "default_breaks_x_links"
        elif method == "unknown":
            ans = CHECK, "verify_single_post_flag_and_connector"
        elif available is None:
            ans = CHECK, "unknown_credits"
        elif i >= nl:
            ans = RISK, "insufficient_credits"
        else:
            ans = CLEAR, "single_keep_and_credits"
        answers.append((rid, *ans))
    return group(doc, answers)


def upload(route, items):
    exact(route, "service addon", "remaining")
    state = route["addon"]
    require(state in ("active", "absent", "unknown"))
    cap = RULES["upload_post"]["cycle"]
    left = count(route["remaining"], cap) if "remaining" in route else None
    require(state == "active" or left is None)
    doc = new("upload-post", ("upaddon", "upprice"))
    doc["next"] = ("Use one remaining allowance for all profiles on the account. Check the daily X posting allowance separately. "
                   "An exhausted allowance can cause silent link removal. Do not submit a link-only reply.")
    decisions = []
    for row in items:
        if row["format"] not in ("x_post", "x_reply"):
            ans = CHECK, UNSUPPORTED
        elif row["link"] == "none":
            ans = CLEAR, "no_requested_link"
        elif state == "absent" or left == 0:
            ans = RISK, ("url_only_reply_refused" if row["format"] == "x_reply" and row["link"] == "link_only"
                        else "no_shared_link_allowance")
        elif state == "unknown" or left is None:
            ans = CHECK, "verify_addon_and_global_remaining_allowance"
        else:
            left -= 1
            ans = CLEAR, "within_supplied_shared_allowance"
        decisions.append((row["id"], *ans))
    doc["remaining_if_reviewed_subset_runs"] = left
    return group(doc, decisions)


def plan(obj):
    exact(obj, "check route posts")
    route = obj["route"]
    require(type(route) is dict and type(route.get("service")) is str)
    services = {"postiz": postiz, "adaptlypost": adapt, "upload-post": upload}
    service = route["service"]
    require(service in services)
    ids = set()
    for row in array(obj["posts"]):
        exact(row, "id format link", "group" if service == "postiz" else "")
        if "group" in row:
            opaque(row["group"])
        key = opaque(row["id"])
        require(key not in ids and row["format"] in FORMATS and row["link"] in KINDS)
        ids.add(key)
    return services[service](route, obj["posts"])


def public_url(value):
    require(type(value) is str and len(value) <= 2048 and value.startswith("https://"))
    require(not any(c in "<>\"'\\" or c.isspace() or unicodedata.category(c)[0] == "C" for c in value))
    where = urlsplit(value)
    require(where.hostname and where.port in (None, 443) and where.username is None and where.password is None)
    return value


def inspect_text(text, expected):
    # Narrow plain-text evidence. Treat rich text and ambiguous token boundaries as unknown.
    if type(text) is not str or "<" in text or ">" in text or any(unicodedata.category(c) == "Cf" for c in text):
        return CHECK, "unsupported_rich_or_obscured_text"
    if (any(c in text for c in "\x00[]\x60") or re.search(r"(?m)^(?: {4}|\t| *~~~)", text)
            or re.search(r"(?i)(&lt;|&gt;|&#(?:x[0-9a-f]+|[0-9]+);)", text)):
        return CHECK, "review_formatting_or_link_markup"
    tokens = text.split()
    if expected in tokens:
        if (tokens.count(expected) != 1 or len(re.findall(r"(?i)(?:https?://|www\.)", text.replace(expected, "", 1))) or
                any(re.search(r"(?i)(?<![\w@])(?:[a-z0-9-]+\.)+[a-z]{2,}(?:[/:?#]|$)", t)
                    for t in tokens if t != expected)):
            return CHECK, "review_multiple_possible_destinations"
        return "stored_text_match", "exact_url_token_in_supplied_text"
    if expected in text or expected in text.replace("&amp;", "&"):
        return CHECK, "ambiguous_boundary_or_encoding"
    if expected in text.replace("\\_", "_"):
        return RISK, "escaped_underscore_observed"
    if re.search(r"(?i)https?://", text):
        return RISK, "different_url_or_wrapper_review_destination"
    return RISK, "expected_url_absent_from_supplied_text"


def stored(obj):
    exact(obj, "check expected response")
    exact(obj["response"], "posts")
    saved = {}
    for row in array(obj["response"]["posts"], low=0, high=15000):
        exact(row, "id integration content", "state")
        exact(row["integration"], "id providerIdentifier")
        opaque(row["integration"]["id"])
        require(type(row["integration"]["providerIdentifier"]) is str)
        saved.setdefault(opaque(row["id"]), []).append(row)
    used = set()
    results = []
    for expected in array(obj["expected"]):
        exact(expected, "id integration_id url", "group")
        if "group" in expected:
            opaque(expected["group"])
        pid = opaque(expected["id"])
        account = opaque(expected["integration_id"])
        require(pid not in used)
        used.add(pid)
        target = expected["url"]
        if target is None:
            require("group" in expected)
        else:
            public_url(target)
        matches = saved.get(pid, [])
        if len(matches) != 1:
            status, why = CHECK, "missing_or_duplicate_post_id"
        elif matches[0]["integration"] != {"id": account, "providerIdentifier": "x"}:
            status, why = CHECK, "unexpected_channel_or_provider"
        else:
            status, why = ((CLEAR, "no_requested_link") if target is None else
                           inspect_text(matches[0]["content"], target))
        results.append((pid, status, why))
    doc = new("postiz_saved_x", ("preach", "pmcpcom"))
    doc["next"] = ("Compare with the original approved destination. A token match covers only the supplied plain text. "
                   "Inspect wrappers or formatting separately. An absence here does not identify who changed it or prove live failure.")
    doc["stored_rows_outside_manifest"] = sum(len(v) for k, v in saved.items() if k not in used)
    return group(doc, linked_rows(obj["expected"], results))


def forecast(obj):
    exact(obj, "check summary")
    f = obj["summary"]
    exact(f, "scheduled_link_posts covered uncovered uncovered_ids", "credits_needed")
    n, yes, no = [count(f[k]) for k in ("scheduled_link_posts", "covered", "uncovered")]
    ids = [opaque(i) for i in array(f["uncovered_ids"], low=0)]
    require(yes + no == n and len(ids) <= no and len(set(ids)) == len(ids))
    doc = new("opentweet_forecast", ("oxapihelp", "opxprice"))
    doc["forecast_counts"] = {"scheduled_link_posts": n, "covered": yes, "uncovered": no}
    doc["uncovered_ids"] = ids
    doc["unidentified_uncovered_count"] = no - len(ids)
    if "credits_needed" in f:
        doc["reported_credits_needed"] = None if f["credits_needed"] is None else count(f["credits_needed"])
    inconsistent = f.get("credits_needed") is not None and f["credits_needed"] != no
    doc["assessment"] = ("verify_credit_discrepancy" if inconsistent else
                         "verify_incomplete" if no > len(ids) else "hold_listed" if no else "none_flagged_in_forecast")
    doc["next"] = ("Use the current account's link forecast and over-limit rule. Review original timing and URLs for every uncovered row. "
                   "Never project reset times from the public table or assume that uncovered posts vanish. This checks the supplied forecast only.")
    return doc


def evaluate(raw):
    require(len(raw) <= LIMIT)
    payload = json.loads(raw, object_pairs_hook=unique, parse_constant=invalid)
    require(type(payload) is dict)
    modes = {"plan": plan, "postiz_saved_x": stored, "opentweet_forecast": forecast}
    mode = payload.get("check")
    require(type(mode) is str and mode in modes)
    return modes[mode](payload)


def main():
    try:
        require(sys.argv[1:] in ([], ["--compact"]))
        report = evaluate(sys.stdin.buffer.read(LIMIT + 1))
    except (ValueError, TypeError, OverflowError, RecursionError):
        print(json.dumps({"assessment": "invalid", "message": "Use the documented redacted JSON shape. Check identifiers, amounts and field types."}))
        return 2
    if sys.argv[1:]:
        report["sources"] = list(report["sources"])
        print(json.dumps(report, separators=(",", ":")))
    else:
        print(json.dumps(report, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
