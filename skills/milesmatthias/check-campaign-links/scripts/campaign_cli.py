"""Offline command for comparing campaign approvals with queue or delivery evidence."""

import argparse
from datetime import datetime, timedelta, timezone
import json
import sys

sys.dont_write_bytecode = True

import audit_queue
import check
import receipts


class Options(argparse.ArgumentParser):
    def error(self, message):
        # Arguments may contain a mistaken paste. Never echo them.
        raise ValueError("Invalid arguments")


def options(argv):
    parser = Options(
        prog="campaign",
        description="Compare a Postiz queue or supplied Bluesky records with approved posts.",
        epilog="Read one JSON object from stdin. A result never authorizes a send or retry.",
        allow_abbrev=False,
    )
    parser.add_argument("mode", choices=["demo", "queue", "receipts"])
    parser.add_argument("--counts-only", action="store_true", help="Omit job IDs from the report")
    parser.add_argument("--strict", action="store_true", help="Exit 1 when the report needs attention")
    parser.add_argument(
        "--fresh-within", type=int, metavar="MINUTES",
        help="Reject snapshots older than this many minutes relative to the current UTC clock",
    )
    args = parser.parse_args(argv)
    if args.mode == "demo":
        check.require(len(argv) == 1)
    if args.fresh_within is not None:
        check.require(1 <= args.fresh_within <= 10080)
    return args


def sample(name):
    return check.reference(name + ".json")


def demo():
    """Show concrete decisions calculated from bundled fictional evidence."""
    queue = audit_queue.evaluate(sample("queue"))
    records = receipts.evaluate(sample("receipts"))
    labels = {
        "different_provider": "wrong platform",
        "different_account": "wrong account",
        "expected_url_absent": "approved URL missing",
        "paragraphs_collapsed": "paragraph break lost",
        "nbsp_encoding_difference": "check the nonbreaking space",
        "record_found_despite_error": "record present despite a sender error",
        "record_missing_or_ambiguous": "get a fresh record for this ID",
        "text_link_changed": "destination changed",
    }
    print("Check Campaign Links  /  offline example")
    print("\nPostiz queue")
    for decision, ids in queue["ids_by_decision"].items():
        for rid in ids:
            reasons = [reason for reason, rows in queue["exceptions"].items() if rid in rows]
            message = ", ".join(labels.get(reason, reason.replace("_", " ")) for reason in reasons)
            print(f"  {rid}  {decision:10}  {message or 'supplied fields agree'}")
    print("\nBluesky attempts")
    for result, ids in records["ids_by_result"].items():
        for rid in ids:
            notes = [reason for reason, rows in records["by_reason"].items() if rid in rows]
            print(f"  {rid}    {result:10}  " + ", ".join(labels.get(n, n.replace("_", " ")) for n in notes))
    print("\nNo retries authorized. A missing record cannot establish failure.")
    return 0


def compare(args, payload, now):
    """A historical answer uses supplied times. Freshness adds a wall-clock guard."""
    if args.mode == "queue":
        report = audit_queue.evaluate(payload, args.counts_only)
        observed = audit_queue.instant(payload["as_of"])
        attention = report["decision"] != "matched_supplied_fields"
    else:
        report = receipts.evaluate(payload, args.counts_only)
        observed = audit_queue.instant(payload["observed_at"])
        attention = bool(report["counts"]["different"] or report["counts"]["unresolved"]
                         or "record_found_despite_error" in report["by_reason"])

    base = {"check": args.mode, "retry_authorized": False}
    if args.fresh_within is not None:
        # The caller's own freshness limit can be tighter than the command's limit.
        limit = min(args.fresh_within, payload.get("max_age_minutes", args.fresh_within))
        decision_at = audit_queue.instant(payload["as_of"])
        if not (now - timedelta(minutes=limit) <= observed <= decision_at <= now):
            return {**base, "status": "unusable_time",
                    "next": "Obtain a fresh snapshot. Check its UTC offsets and the local clock."}
        if args.mode == "queue" and any(audit_queue.instant(row["at"]) <= now
                                        for row in payload["approved"]):
            return {**base, "status": "time_passed",
                    "next": "A scheduled time has passed. Check delivery separately before any action."}

    return {
        **base,
        "status": "attention" if attention else "checked",
        "evidence_at": observed.isoformat(),
        "time_basis": "supplied" if args.fresh_within is None else "clock_checked",
        **report,
    }


def main(argv=None):
    try:
        args = options(sys.argv[1:] if argv is None else argv)
        if args.mode == "demo":
            return demo()
        raw = sys.stdin.buffer.read(check.LIMIT + 1)
        check.require(len(raw) <= check.LIMIT)
        payload = json.loads(raw, object_pairs_hook=check.unique, parse_constant=check.invalid)
        report = compare(args, payload, datetime.now(timezone.utc))
    except (ValueError, TypeError, OverflowError, RecursionError):
        print(json.dumps({
            "status": "invalid", "retry_authorized": False,
            "next": "Check --help and references/guide.md. Supply one redacted JSON object on stdin.",
        }))
        return 2
    print(json.dumps(report, ensure_ascii=True, separators=(",", ":")))
    if report["status"] in ("unusable_time", "time_passed"):
        return 1
    return int(args.strict and report["status"] == "attention")


if __name__ == "__main__":
    raise SystemExit(main())
