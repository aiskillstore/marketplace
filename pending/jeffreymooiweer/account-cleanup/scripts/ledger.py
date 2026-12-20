#!/usr/bin/env python3
"""Offline review and reconciliation for a private account inventory. No network I/O."""

import argparse
from copy import deepcopy
from collections import Counter, defaultdict
from datetime import datetime, timezone
from html import escape
import hashlib
import json
import os
from pathlib import Path
import re
import sys

STATES = {
    "found": "Found", "waiting": "Waiting for a reply", "received": "Receipt only",
    "action_required": "Provider asked for a step", "awaiting_update": "Follow-up sent",
    "processing": "Provider is working on it", "needs_user": "Your help needed", "cooling_off": "Waiting period",
    "paused": "On hold", "uncertain": "Submission uncertain", "bounced": "Delivery failed",
    "refused": "Declined", "partial": "Partly completed", "reported": "Reported by you",
    "removed": "Removal confirmed", "not_found": "No account found", "erased": "Records erased",
}
FINAL = {"removed", "not_found", "erased"}
CHOICES = {"keep", "review", "delete"}
BRAND_STATES = {"clear": "nothing open", "active": "still active", "keep": "protected", "unknown": "needs checking"}
EVENTS = {"request", "reminder", "receipt", "reply", "bounce", "outcome", "note", "step", "uncertain"}
PROGRESS = {
    "submitted": ("waiting", "request"),
    "portal_step": ("awaiting_update", "step"),
    "action_required": ("action_required", "reply"),
    "receipt": ("received", "receipt"),
    "processing": ("processing", "reply"),
    "cooling_off": ("cooling_off", "note"),
    "uncertain": ("uncertain", "uncertain"),
}
MAIL_ONLY = {"cooling_off", "uncertain"}
ID = re.compile(r"[A-Za-z][A-Za-z0-9_-]{0,39}\Z")


def require(ok, message):
    if not ok:
        raise ValueError(message)


def object_pairs(pairs):
    obj = dict(pairs)
    require(len(obj) == len(pairs), "Duplicate JSON key")
    return obj


def read(path):
    try:
        return json.loads(Path(path).read_text(encoding="utf-8-sig"), object_pairs_hook=object_pairs)
    except json.JSONDecodeError as exc:
        raise ValueError(f"Invalid JSON at line {exc.lineno}") from None


def write(path, content):
    # Exclusive creation protects the current checkpoint, including through symlinks.
    fd = os.open(path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as out:
        out.write(content)


def stamp(value):
    require(isinstance(value, str) and "T" in value, "Use a timestamp including timezone")
    try:
        dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        raise ValueError("Invalid date or time") from None
    require(dt.tzinfo is not None, "A time offset is required")
    return dt.astimezone(timezone.utc)


def text(value):
    require(isinstance(value, str) and value.strip() and len(value) <= 500, "Use short, non-empty text")
    require(not re.search(r"@|://|[\x00-\x08\x0b-\x1f]|\b(?:password|token|secret|otp)\s*[:=]", value, re.I),
            "Use mailbox labels and safe notes without links or secrets")


def keys(row, required, optional=()):
    require(isinstance(row, dict) and set(required) <= row.keys()
            and row.keys() <= set(required) | set(optional), "Unexpected or missing fields")


def token(value):
    require(isinstance(value, str) and ID.fullmatch(value), "Use short, stable identifiers")


def validate(data):
    keys(data, ["version", "coverage", "profiles"])
    require(type(data["version"]) is int and data["version"] == 1, "Unsupported version")
    require(isinstance(data["coverage"], list) and isinstance(data["profiles"], list), "Expected lists")
    boxes, ids, refs = set(), set(), set()
    labels = set()
    for i, box in enumerate(data["coverage"], 1):
        keys(box, ["mailbox", "through", "status", "scope"], ["label"])
        label = box.get("label", f"Inbox {i}")
        text(label)
        require(len(label) <= 48 and label.strip().casefold() not in labels, "Use distinct short inbox names")
        labels.add(label.strip().casefold())
        token(box["mailbox"])
        require(box["mailbox"] not in boxes, "Repeated coverage label")
        boxes.add(box["mailbox"])
        require(box["status"] in ("complete", "partial", "unavailable"), "Unknown coverage")
        if box["status"] != "unavailable" or box["through"]:
            stamp(box["through"])
        text(box["scope"])
    for row in data["profiles"]:
        keys(row, ["id", "service", "mailbox", "confidence", "evidence", "choice", "state", "next", "events"],
             ["org", "access", "hold", "due", "checked", "label", "options", "followup", "handoff",
              "brand_check", "proposal", "revisit"])
        for name in ("id", "mailbox", "access", "org"):
            if name in row:
                token(row[name])
        require(row["id"] not in ids, "Repeated profile ID")
        ids.add(row["id"])
        require(row["mailbox"] in boxes, "Missing mailbox coverage")
        for field in ("service", "evidence", "next", "hold", "label", "proposal"):
            if field in row:
                text(row[field])
        require(row["choice"] in CHOICES and row["state"] in STATES, "Unknown choice or state")
        if "brand_check" in row:
            check = row["brand_check"]
            keys(check, ["scope", "complete", "through", "others"])
            require(check["scope"] in ("single_personal", "separate", "unknown")
                    and type(check["complete"]) is bool, "Check the account and brand list")
            stamp(check["through"])
            require(isinstance(check["others"], list) and check["others"], "List the other brands")
            names = {row["service"].strip().casefold()}
            for brand in check["others"]:
                keys(brand, ["name", "state", "evidence"])
                text(brand["name"])
                text(brand["evidence"])
                name = brand["name"].strip().casefold()
                require(name not in names and brand["state"] in BRAND_STATES, "Duplicate or invalid brand")
                names.add(name)
        if "handoff" in row:
            require(row["state"] == "needs_user" and row["choice"] != "keep",
                    "Only a current owner step may have a handoff")
            keys(row["handoff"], ["prepared", "resume"])
            for value in row["handoff"].values():
                text(value)
        if "options" in row:
            offered = row["options"]
            require(isinstance(offered, list) and 2 <= len(offered) <= 4, "Offer two to four next steps")
            for label in offered:
                text(label)
                require(label == label.strip() and "\n" not in label and len(label) <= 220,
                        "Keep each next step short and on one line")
            require(len({label.casefold() for label in offered}) == len(offered), "Duplicate next steps")
        require(row["confidence"] in ("confirmed", "likely", "weak"), "Unknown evidence level")
        for name in ("checked", "due", "revisit"):
            if name in row:
                stamp(row[name])
        if "revisit" in row:
            require(row["state"] in {"waiting", "received", "bounced", "awaiting_update", "action_required"},
                    "Use a support opening time only for a pending case")
        require(isinstance(row["events"], list), "Events must be a list")
        last = None
        for event in row["events"]:
            keys(event, ["kind", "at", "ref"], ["note"])
            kind = event["kind"]
            require(kind in EVENTS, "Unknown event type")
            if "note" in event:
                text(event["note"])
            token(event["ref"])
            key = (row["mailbox"], event["ref"])
            require(key not in refs, "Reused event reference in this mailbox")
            refs.add(key)
            at = stamp(event["at"])
            require(last is None or at >= last, "Sort events by time")
            last = at
        if row["state"] in FINAL:
            require(any(e["kind"] == "outcome" and e.get("note") for e in row["events"]),
                    "A final state needs a provider outcome with a note")
        if row["state"] == "waiting":
            require(any(e["kind"] == "request" for e in row["events"]), "A waiting case needs a request")
        if row["state"] in {"action_required", "awaiting_update"}:
            history = [e for e in row["events"] if e["kind"] != "note"]
            expected = "reply" if row["state"] == "action_required" else "step"
            require(history and history[-1]["kind"] == expected and history[-1].get("note")
                    and any(e["kind"] == "request" for e in history[:-1]), "Verify the existing case and step")
    for row in data["profiles"]:
        if "followup" in row:
            saved = row["followup"]
            keys(saved, ["option", "note", "basis"])
            require(saved["basis"] == basis(data, row),
                    f"Review changed circumstances and retire or revise the next step for {row['id']}")
            check_followup(data, row, {k: saved[k] for k in ("option", "note")})
    return data


def fingerprint(data):
    canonical = json.dumps(data, sort_keys=True, separators=(",", ":"), ensure_ascii=True)
    return hashlib.sha256(canonical.encode()).hexdigest()


def key_for(row):
    return row.get("org", row["service"]).casefold().strip()


def needs_user(row):
    last = next((e["kind"] for e in reversed(row.get("events", [])) if e["kind"] != "note"), None)
    return (row["state"] == "needs_user" and row["choice"] == "delete" and row["confidence"] == "confirmed"
            and not ({"hold", "followup", "access", "brand_check"} & row.keys())
            and last not in {"outcome", "uncertain"})


def mail_only_step(row, inbox=None):
    box = inbox or row["mailbox"]
    if row["state"] == "uncertain":
        return f"Check {box} and Sent for proof. Do not sign in or submit again."
    when = ""
    if row.get("due"):
        date = stamp(row["due"])
        when = f" from {date:%d %b %Y at %H:%M} UTC"
    return f"Stay signed out. Signing in may cancel deletion. Check only {box} for confirmation{when}."


def mixed_services(rows):
    """Same service, one confirmed removal and a different open registration."""
    removed, pending = set(), set()
    for row in rows:
        key = row["service"].strip().casefold()
        if row["state"] == "removed":
            removed.add(key)
        elif row["choice"] != "keep" and row["state"] not in FINAL | {"reported"}:
            pending.add(key)
    return removed & pending


def options(data, row, *, inbox=None):
    """Prefer the assistant's case-specific suggestions. Support older registers too."""
    state, service, box = row["state"], row["service"], inbox or row["mailbox"]
    if state in FINAL or row["choice"] == "keep":
        return []
    if "options" in row:
        return row["options"]
    due = f" on or after {row['due'][:10]}" if row.get("due") else " after the stated waiting period"
    history = [event["kind"] for event in row["events"] if event["kind"] != "note"]
    if state == "cooling_off":
        return [f"Stay signed out of {service} until the waiting period ends.",
                f"Check {box} for a final notice{due}, without signing in."]
    if state == "reported":
        return ["Keep my completion report on file. Do not contact the service.",
                f"Check {box} for an existing confirmation only."]
    if "brand_check" in row:
        return ["Check the other brands for open orders, refunds or balances.",
                "Check whether this brand can erase its data separately.",
                "Leave the whole account on hold."]
    if row.get("access"):
        return [f"Check what else depends on {service} before proceeding.",
                "Keep shared access intact and look for a separate privacy option.",
                "Leave this on hold for me."]
    if row.get("hold"):
        return [f"Review what is blocking {service} without changing the account.",
                f"Show me the evidence for the hold in {box}.", "Keep this on hold for me."]
    if state == "uncertain" or (history and history[-1] == "uncertain"):
        return [f"Look for a receipt or a case number in {box}.",
                f"Check whether {service} received the form before considering another submission."]
    if state == "bounced" or (history and history[-1] == "bounce"):
        return [f"Find a verified alternative contact for {service}.",
                "Check whether a successor holds the old records.", "Stop using the failed address and pause."]
    if row["confidence"] != "confirmed":
        return [f"Look for proof of a separate {service} registration in {box}.",
                "Show me the clues so I can tell whether this is mine.", "Leave this unconfirmed."]
    if state == "needs_user":
        return [f"I’ll finish the prepared step for {service} on {box}.",
                "Check for an authorized alternative that does not require me.",
                "Pause this profile and keep working on the rest."]
    if state == "partial":
        return [f"Check which part of the {service} request is still open.",
                "Prepare a follow-up limited to the outstanding part.", "Accept the partial outcome and stop here."]
    if state == "refused":
        return [f"Explain why {service} declined.", "Look for a narrower request that addresses the refusal.",
                "Accept the refusal and stop here."]
    if state == "paused":
        return [f"Review what is blocking {service} without contacting anyone.", "Keep this paused until I say otherwise."]
    if state == "action_required":
        return [f"Verify the step {service} requested and handle it if already approved.",
                f"Check whether {service} offers another way to finish this same case."]
    if state == "awaiting_update":
        return [f"Check {box} for an answer to the last step.",
                f"Look up the existing {service} case without submitting again."]
    if state == "received":
        return [f"Check whether the receipt from {service} includes a required step.",
                "Look for a way to track the existing case without opening another one."]
    if state == "processing" or any(k in history for k in ("reply", "receipt", "outcome")):
        return [f"Wait for the outcome from {service}.",
                f"Review the latest message in {box} for a deadline or an outstanding question."]
    coverage = next(c for c in data["coverage"] if c["mailbox"] == row["mailbox"])
    if coverage["status"] != "complete":
        return [f"Check the missing mail in {box} for earlier activity at {service}.",
                "Leave this pending until the missing mail is available."]
    if "reminder" in history:
        return [f"Check {box} for a reply to the existing reminder.",
                f"Wait for {service} without sending another reminder."]
    if state == "waiting" or "request" in history:
        return [f"Check all folders in {box} for a reply from {service}.",
                f"Review whether one reminder is appropriate{due}." if row.get("due")
                else "Check the response deadline before considering a reminder.",
                "Wait without further contact."]
    return [f"Check the official closure steps for this {service} profile.",
            f"Review the registration evidence in {box} with me.", "Leave it for a later review."]


def basis(data, row):
    """Bind the saved preference to the case, independent of unrelated register edits."""
    context = {k: v for k, v in row.items() if k not in {"followup", "checked", "events"}}
    activity = [e for e in row["events"] if e["kind"] != "note"]
    return fingerprint([context, activity, options(data, row)])


def check_followup(data, row, value):
    offered = options(data, row)
    require(offered, "A protected or completed profile cannot receive a next step")
    keys(value, ["option", "note"])
    option, note = value["option"], value["note"]
    require(isinstance(option, str) and (option == "" or option in offered), "Next step was not offered")
    require(isinstance(note, str) and (option or note.strip()), "Choose an option or write a next step")
    if note:
        text(note)


def response_windows(rows):
    """Count all requests and each reminder round separately, always per profile first."""
    windows = {"all_requests": {}}
    for row in rows:
        events = row["events"]
        reminders = [stamp(e["at"]) for e in events if e["kind"] == "reminder"]
        first = next((stamp(e["at"]) for e in events if e["kind"] == "request"), None)
        ranges = [("all_requests", first, None)] if first else []
        for i, start in enumerate(reminders):
            end = reminders[i + 1] if i + 1 < len(reminders) else None
            ranges.append((f"reminder_{i+1}", start, end))
        for name, start, end in ranges:
            kinds = {e["kind"] for e in events if stamp(e["at"]) > start
                     and (end is None or stamp(e["at"]) < end)}
            status = ("answered" if kinds & {"reply", "outcome"} else
                      "delivery_issue" if "bounce" in kinds else
                      "receipt_only" if "receipt" in kinds else "no_recorded_response")
            windows.setdefault(name, {})[row["id"]] = (key_for(row), status)
    reports = {}
    for name, entries in windows.items():
        groups = defaultdict(set)
        by_status = defaultdict(list)
        for item, (org, status) in entries.items():
            groups[org].add(status)
            by_status[status].append(item)
        organizations = Counter(next(iter(states)) if len(states) == 1 else "mixed"
                                for states in groups.values())
        reports[name] = {"profiles": len(entries), "organizations": len(groups),
                         "by_organization": dict(organizations), "profile_ids": dict(by_status)}
    return reports


def summary(data):
    rows = data["profiles"]
    sends, after, receipts, bounced = set(), set(), set(), set()
    messages = 0
    for row in rows:
        first = None
        org = key_for(row)
        for event in row["events"]:
            kind = event["kind"]
            if kind == "reminder":
                messages += 1
                sends.add(org)
                if first is None:
                    first = stamp(event["at"])
            elif first is not None and stamp(event["at"]) > first:
                if kind in {"reply", "outcome"}:
                    after.add(org)
                elif kind == "receipt":
                    receipts.add(org)
                elif kind == "bounce":
                    bounced.add(org)
    return {
        "profiles": len(rows),
        "services": len({r["service"].strip().casefold() for r in rows}),
        "organizations": len({key_for(r) for r in rows}),
        "by_state": dict(Counter(r["state"] for r in rows)),
        "by_choice": dict(Counter(r["choice"] for r in rows)),
        "needs_user": [r["id"] for r in rows if needs_user(r)],
        "partly_done_services": len(mixed_services(rows)),
        "responses": response_windows(rows),
        "reminders": {
            "messages": messages, "organizations": len(sends), "answered": len(after),
            "receipt_only": len(receipts - after), "delivery_issue_only": len(bounced - after - receipts),
            "no_recorded_response": len(sends - after - receipts - bounced),
        },
    }


def brand_block(row, box, protected, delegated, now):
    """Assess one registration. Permission comes from the current conversation only."""
    check = row.get("brand_check")
    if not check:
        return "Verify what shares this sign-in" if row.get("access") else None
    names = {b["name"].strip().casefold() for b in check["others"]}
    names.add(row["service"].strip().casefold())
    states = {b["state"] for b in check["others"]}
    if "keep" in states or names & protected:
        return "A protected brand needs this account"
    if check["scope"] != "single_personal" or not check["complete"]:
        return "Verify one personal account and all affected brands"
    if "active" in states or "unknown" in states:
        return "Check outstanding business at the other brands"
    through = stamp(check["through"])
    if through != stamp(box["through"]) or through > now or any(stamp(e["at"]) > through for e in row["events"]):
        return "Refresh the brand check for the current mailbox scan"
    if row["id"] not in delegated:
        return "No whole-account delegation for this profile"
    return None


def plan(data, now, *, brand_scope=()):
    """List candidates for manual preflight. This tool cannot authorize or execute actions."""
    return _preflight(data, now, brand_scope)[0]


def _preflight(data, now, brand_scope):
    deferred = {}
    result = {"review_for_closure": [], "review_for_reminder": [], "review_instructions": [],
              "review_support_route": [], "needs_user": [],
              "check_mail_only": [], "hold": {}}
    coverage = {c["mailbox"]: c for c in data["coverage"]}
    groups = defaultdict(list)
    delegated = set(brand_scope)
    require(delegated <= {r["id"] for r in data["profiles"] if "brand_check" in r},
            "Whole-account scope requires a matching brand check")
    protected = set()
    for row in data["profiles"]:
        if row["choice"] == "keep" or row.get("hold") or row["state"] == "paused":
            protected.add(row["service"].strip().casefold())
            protected.update(b["name"].strip().casefold() for b in row.get("brand_check", {}).get("others", []))
        protected.update(b["name"].strip().casefold() for b in row.get("brand_check", {}).get("others", [])
                         if b["state"] == "keep")
        if row.get("access"):
            groups[row["access"].casefold()].append(row)
    for row in data["profiles"]:
        item = row["id"]
        if row["state"] == "needs_user" and row["choice"] != "keep" and not needs_user(row):
            result["hold"][item] = "Review the saved preference or hold before asking for help"
            continue
        if needs_user(row):
            result["needs_user"].append(item)
            continue
        if row["choice"] != "delete" or row["state"] in FINAL:
            continue
        kinds = [e["kind"] for e in row["events"] if e["kind"] != "note"]
        box = coverage[row["mailbox"]]
        if "followup" in row:
            why = "Review the user's next step before proceeding"
        elif row.get("hold"):
            why = "Unresolved dependency"
        elif row["confidence"] != "confirmed":
            why = "Confirm ownership first"
        elif row["state"] in MAIL_ONLY:
            if not row.get("due") or stamp(row["due"]) <= now:
                result["check_mail_only"].append(item)
                continue
            why = mail_only_step(row)
        elif any(other["mailbox"] == row["mailbox"] and key_for(other) == key_for(row)
                 and other["id"] != item and other["state"] not in FINAL and
                 (not row.get("label") or not other.get("label") or row["label"] == other["label"])
                 for other in data["profiles"]):
            why = "Distinguish these registrations first"
        elif len(groups.get(row.get("access", "").casefold(), [])) > 1:
            why = "Resolve shared sign-in as a group"
        elif box["status"] != "complete":
            why = "Complete the mailbox check"
        elif (reason := brand_block(row, box, protected, delegated, now)):
            why = reason
        elif "revisit" in row:
            if stamp(row["revisit"]) <= now:
                result["review_support_route"].append(item)
                continue
            deferred[item] = "support_closed"
            why = "Support is closed until the recorded opening"
        elif row["state"] == "action_required":
            result["review_instructions"].append(item)
            continue
        elif row["state"] == "bounced":
            result["review_support_route"].append(item)
            continue
        elif row["state"] == "found" and not kinds:
            result["review_for_closure"].append(item)
            continue
        elif row["state"] != "waiting" or kinds != ["request"]:
            if row["state"] in {"received", "awaiting_update", "processing"}:
                deferred[item] = row["state"]
            elif row["state"] == "waiting" and kinds[:1] == ["request"] and set(kinds) <= {"request", "reminder"}:
                deferred[item] = "waiting"
            why = "Review the existing case"
        elif "due" not in row or not (next(stamp(e["at"]) for e in row["events"] if e["kind"] == "request") < stamp(row["due"]) <= now):
            deferred[item] = "waiting"
            why = "No due reminder"
        elif "checked" not in row or not (stamp(row["due"]) <= stamp(row["checked"]) <= now):
            why = "Reconcile all folders after the due date"
        elif not (stamp(row["events"][-1]["at"]) <= stamp(row["checked"]) <= stamp(box["through"]) <= now):
            why = "Refresh mailbox coverage and evidence"
        else:
            result["review_for_reminder"].append(item)
            continue
        result["hold"][item] = why
    return result, deferred


def proposed(data):
    """Only vetted review rows. Simulate preflight on copies without changing decisions."""
    candidates = {r["id"] for r in data["profiles"]
                  if r.get("proposal") and r["choice"] == "review" and r["state"] == "found"
                  and not ({"brand_check", "access", "hold", "followup"} & r.keys())}
    if not candidates:
        return []
    snapshot = dict(data, profiles=[dict(r, choice="delete") if r["id"] in candidates else r
                                    for r in data["profiles"]])
    ready = plan(snapshot, datetime.max.replace(tzinfo=timezone.utc))["review_for_closure"]
    return [item for item in ready if item in candidates]


def queue(data, now, *, brand_scope=()):
    """Partition a checkpoint into disjoint work lists. No dispatch or permission inferred."""
    checks, deferred = _preflight(data, now, brand_scope)
    lanes = {k: [] for k in (
        "check_mail_only", "review_instructions", "review_support_route", "review_for_closure",
        "review_for_reminder", "needs_user", "proposed", "undecided", "on_hold", "support_closed",
        "waiting", "received", "awaiting_update", "processing", "stay_signed_out", "reported",
        "protected", "finished")}
    assigned = {item: key for key, items in checks.items() if key != "hold" for item in items}
    candidates = set(proposed(data))
    reasons, openings = {}, {}
    for row in data["profiles"]:
        item, state, choice = row["id"], row["state"], row["choice"]
        reason = checks["hold"].get(item)
        if state in FINAL:
            lane = "finished"
        elif choice == "keep":
            lane = "protected"
        elif state in MAIL_ONLY:
            lane = "check_mail_only" if item in assigned else "stay_signed_out"
        elif state == "reported":
            lane = "reported"
        elif item in assigned:
            lane = assigned[item]
        elif item in candidates:
            lane = "proposed"
        elif row.get("hold") or "followup" in row or state == "paused":
            lane = "on_hold"
        elif choice == "review":
            lane = "undecided"
        elif item in deferred:
            lane = deferred[item]
            if lane == "support_closed":
                openings[item] = row["revisit"]
        else:
            lane = "on_hold"
        if lane == "on_hold":
            reasons[item] = row.get("hold") or reason or row["next"]
        lanes[lane].append(item)
    return {"profiles": len(data["profiles"]), "lanes": lanes, "holds": reasons, "openings": openings}


def apply(data, decisions):
    keys(decisions, ["version", "source", "choices"], ["followups"])
    require(type(decisions["version"]) is int and decisions["version"] == 1
            and decisions["source"] == fingerprint(data), "Stale choices. Generate a fresh review")
    changes = decisions["choices"]
    followups = decisions.get("followups", {})
    data = deepcopy(data)
    rows = {r["id"]: r for r in data["profiles"]}
    require(isinstance(changes, dict) and changes.keys() <= rows.keys(), "Unknown profile in choices")
    require(isinstance(followups, dict) and followups.keys() <= rows.keys(), "Unknown profile in next steps")
    for item, value in changes.items():
        row = rows[item]
        require(value in CHOICES, "Unknown decision")
        require(row["state"] not in FINAL, "A completed profile is locked")
        require(row["choice"] != "keep" or value == "keep",
                "Existing Keep protection requires a direct user instruction")
    for item, value in changes.items():
        row = rows[item]
        if row["choice"] != value or (value == "review" and "proposal" in row):
            row["choice"] = value
            row.pop("proposal", None)
            if "brand_check" in row:
                row["brand_check"]["complete"] = False
            if value == "keep":
                row.pop("followup", None)
                row.pop("options", None)
                row.pop("handoff", None)
                if row["state"] == "needs_user":
                    row.update(state="paused", next="Protected. No further action needed.")
            elif "followup" in row:
                # Changing Review to Delete (or back) must not discard a pause.
                row["followup"]["basis"] = basis(data, row)
    for item, value in followups.items():
        row = rows[item]
        require(options(data, row), "Cannot edit next steps on protected or completed profiles")
        if value is None:
            row.pop("followup", None)
        else:
            check_followup(data, row, value)
            row["followup"] = {**value, "basis": basis(data, row)}
    return validate(data)


def advance(data, update):
    """Record verified intermediate steps without sending anything or inferring closure."""
    keys(update, ["version", "source", "steps"])
    require(type(update["version"]) is int and update["version"] == 1
            and update["source"] == fingerprint(data), "Verify steps against the latest register")
    require(isinstance(update["steps"], list) and update["steps"], "Missing verified steps")
    revised = deepcopy(data)
    rows = {r["id"]: r for r in revised["profiles"]}
    seen = set()
    for step in update["steps"]:
        keys(step, ["id", "mailbox", "stage", "at", "ref", "note"], ["due", "next"])
        row = rows.get(step["id"])
        require(row and row["mailbox"] == step["mailbox"] and row["id"] not in seen,
                "Check the profile and mailbox. Use one step per profile")
        seen.add(row["id"])
        require(row["choice"] == "delete" and row["confidence"] == "confirmed"
                and row["state"] in {"found", "needs_user", "waiting", "received", "processing", "uncertain",
                                     "action_required", "awaiting_update"}
                and not ({"hold", "followup", "access", "brand_check"} & row.keys()),
                "Review protection, conditions and scope first")
        stage = step["stage"]
        require(stage in PROGRESS, "Use only a verified intermediate step")
        state, kind = PROGRESS[stage]
        at = stamp(step["at"])
        require(not row["events"] or stamp(row["events"][-1]["at"]) <= at, "Reconcile earlier events first")
        previous = {e["kind"] for e in row["events"]} - {"note"}
        if stage == "submitted":
            require(not previous and row["state"] in {"found", "needs_user"}, "Check the existing case first")
        if stage in {"portal_step", "action_required"}:
            require("request" in previous, "Match the earlier request first")
        require(("next" in step) == (stage == "action_required"), "Give the exact next step for instructions only")
        if stage == "portal_step":
            require(row["state"] not in {"processing", "awaiting_update", "uncertain"},
                    "Verify new instructions before another outgoing step")
        if stage == "receipt":
            require(row["state"] != "processing" and not previous & {"reply", "step"},
                    "A receipt cannot replace a substantive answer")
        if "due" in step:
            require(stage == "cooling_off" and stamp(step["due"]) > at, "Check the waiting period")
        for field in ("handoff", "options", "due", "checked", "proposal", "revisit"):
            row.pop(field, None)
        if "due" in step:
            row["due"] = step["due"]
        row["events"].append({"kind": kind, "at": step["at"], "ref": step["ref"], "note": step["note"]})
        row.update(state=state, evidence=step["note"])
        row["next"] = (step["next"] if stage == "action_required" else
                       mail_only_step(row) if state in MAIL_ONLY else
                       "Follow the existing request in this inbox. Do not send another one.")
    return validate(revised)


def resolve(data, update):
    """Retire tasks after the assistant verified each provider result. No outbound actions."""
    keys(update, ["version", "source", "outcomes"])
    require(type(update["version"]) is int and update["version"] == 1
            and update["source"] == fingerprint(data), "Verify outcomes against the latest register")
    require(isinstance(update["outcomes"], list) and update["outcomes"], "Missing verified outcomes")
    revised = deepcopy(data)
    rows = {r["id"]: r for r in revised["profiles"]}
    for result in update["outcomes"]:
        keys(result, ["id", "mailbox", "state", "at", "ref", "note"], ["whole_account"])
        row = rows.get(result["id"])
        require(row and row["mailbox"] == result["mailbox"], "Check the profile and mailbox")
        require(row["choice"] != "keep" and row["state"] not in FINAL,
                "A protected or finished profile cannot change")
        require(result["state"] in FINAL, "A final provider result is required")
        if "brand_check" in row:
            require(result.get("whole_account") is True, "Record a brand-only result as partial")
        else:
            require("whole_account" not in result, "Unexpected brand scope")
        text(result["note"])
        token(result["ref"])
        moment = stamp(result["at"])
        event = {"kind": "outcome", "at": result["at"], "ref": result["ref"], "note": result["note"]}
        previous = next((e for e in row["events"] if e["ref"] == event["ref"]), None)
        if previous:
            require(previous["kind"] in {"reply", "outcome"} and stamp(previous["at"]) == moment,
                    "This reference belongs to a different event")
            previous.update(event)
        else:
            row["events"].append(event)
            row["events"].sort(key=lambda e: stamp(e["at"]))
        for field in ("due", "checked", "hold", "handoff", "options", "followup", "proposal", "revisit"):
            row.pop(field, None)
        row.update(state=result["state"], evidence=result["note"], next="Finished. No more action needed.")
    return validate(revised)


def preview(view):
    """Provide a usable, script-free review in attachment viewers."""
    rows = view["rows"]
    parts = ['<h1>Account overview</h1>',
             '<p>Use the filters below. In chat, name the service, inbox and your choice. '
             'Open the downloaded file in a browser to edit or save choices.</p>']
    filters = [("all", "All", len(rows)), ("help", "Needs you", len(view["summary"]["needs_user"])),
               ("proposed", "Suggested", sum("proposal" in r for r in rows)),
               ("waiting", "Stay signed out", sum(r["mail_only"] for r in rows)),
               ("mixed", "Partly done", sum(r["mixed"] for r in rows)),
               ("closed", "Removed", sum(r["state"] == "removed" for r in rows))]
    for mode, label, count in filters:
        selected = ' checked' if mode == 'all' else ''
        parts.append(f'<input type="radio" name="show" id="show-{mode}"{selected}>'
                     f'<label for="show-{mode}">{label} ({count})</label>')
    parts.append('<p class="muted">Counts are profiles. Partly done shows all profiles at a service '
                 'where one is removed and another is still open.</p><section class="cards">')
    for r in sorted(rows, key=lambda row: not needs_user(row)):
        tags = " ".join(tag for tag, match in (("help", needs_user(r)), ("waiting", r["mail_only"]), ("mixed", r["mixed"]),
                                               ("proposed", "proposal" in r),
                                               ("closed", r["state"] == "removed")) if match)
        name = escape(r["service"] + (" · " + r["label"] if r.get("label") else ""))
        status = STATES[r["state"]] if r["state"] in FINAL else (
            "Keep · Protected" if r["choice"] == "keep" else r["choice"].title() + " · " + STATES[r["state"]])
        parts.append(f'<article class="{tags}"><div><h2>{name}</h2>'
                     f'<p class="meta">{escape(r["inbox"])} · {status}</p>'
                     f'<p>{escape(r["evidence"])}</p>')
        if "proposal" in r:
            parts.append('<p><strong>Suggested for deletion</strong> · ' + escape(r["proposal"]) + '</p>')
        if r["choice"] != "keep":
            if r.get("hold"):
                parts.append('<p class="flag">On hold — ' + escape(r["hold"]) + '</p>')
            handoff = r.get("handoff", {})
            if handoff:
                parts.append('<p>' + escape(handoff["prepared"]) + '</p>')
            parts.append('<p><strong>' + escape(r["next"]) + '</strong></p>')
            if handoff:
                parts.append('<p>' + escape(handoff["resume"]) + '</p>')
        if r.get("options"):
            visible = r.get("option_labels", r["options"])
            choices = "".join("<li>" + escape(s) + "</li>" for s in visible)
            names = dict(zip(r["options"], visible))
            selected = " — ".join(escape(names.get(s, s)) for s in r.get("followup", {}).values() if s)
            if selected:
                parts.append('<p>Saved step · ' + selected + '</p>')
            parts.append('<details><summary>Optional next steps</summary><ol type="A">' + choices +
                         '</ol><p>Or write your own in chat.</p></details>')
        parts.append('</div></article>')
    parts.append('<p class="empty">No profiles in this view.</p></section>')
    return "".join(parts)


def review(data, *, demo=False):
    template = (Path(__file__).resolve().parents[1] / "assets" / "review.html").read_text(encoding="utf-8")
    fields = ("id", "service", "label", "mailbox", "confidence", "evidence", "state", "choice", "next", "hold", "handoff")
    coverage = [dict(b, label=b.get("label", f"Inbox {i}")) for i, b in enumerate(data["coverage"], 1)]
    names = {b["mailbox"]: b["label"] for b in coverage}
    view = {"rows": [{key: r[key] for key in fields if key in r} for r in data["profiles"]],
            "source": fingerprint(data), "states": STATES, "closed": sorted(FINAL),
            "coverage": coverage, "summary": summary(data), "demo": demo}
    mixed = mixed_services(data["profiles"])
    view["batch"] = "B-" + view["source"][:8]
    candidates = set(proposed(data))
    for card, row in zip(view["rows"], data["profiles"]):
        card["inbox"] = names[row["mailbox"]]
        if row["id"] in candidates:
            card["proposal"] = row["proposal"]
        card["mixed"] = row["service"].strip().casefold() in mixed
        if row["state"] == "needs_user" and not needs_user(row):
            card.pop("handoff", None)
            card.update(state="paused", next="Review the saved preference or hold before continuing.")
        card["mail_only"] = row["state"] in MAIL_ONLY and row["choice"] != "keep"
        if card["mail_only"]:
            card["next"] = mail_only_step(row, card["inbox"])
        if "brand_check" in row and row["state"] not in FINAL:
            for brand in row["brand_check"]["others"]:
                card["evidence"] += f' · {brand["name"]} ({BRAND_STATES[brand["state"]]}) — {brand["evidence"]}'
        offered = options(data, row)
        if offered:
            card["options"] = offered
            # Keep original keys for old saved choices. Show friendly names for generated suggestions.
            if not row.get("options"):
                card["option_labels"] = options(data, row, inbox=card["inbox"])
            if "followup" in row:
                card["followup"] = {k: row["followup"][k] for k in ("option", "note")}
    packed = json.dumps(view, ensure_ascii=True, separators=(",", ":")).replace("<", r"\u003c")
    require(template.count("__OFFLINE_DATA__") == 1, "Missing review template")
    require(template.count("__PREVIEW__") == 1, "Missing offline preview")
    template = template.replace("__CONTEXT__", "Demo · Fictional accounts" if demo else "Private · Works offline")
    values = {"__PREVIEW__": preview(view), "__OFFLINE_DATA__": packed}
    return re.sub(r"__PREVIEW__|__OFFLINE_DATA__", lambda match: values[match.group()], template)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="action", required=True)
    for name in ("check", "plan", "queue", "review", "apply", "advance", "resolve"):
        cmd = commands.add_parser(name)
        cmd.add_argument("register")
        if name in {"plan", "queue"}:
            cmd.add_argument("--brand-scope", action="append", default=[], metavar="ID",
                             help="Review one profile covered by the user's existing whole-account delegation")
        if name == "apply":
            cmd.add_argument("choices")
        if name == "resolve":
            cmd.add_argument("outcomes")
        if name == "advance":
            cmd.add_argument("steps")
        if name in ("apply", "review", "advance", "resolve"):
            cmd.add_argument("output")
    args = parser.parse_args()
    data = validate(read(args.register))
    if args.action == "check":
        print(json.dumps(summary(data), indent=2))
    elif args.action in {"plan", "queue"}:
        operation = plan if args.action == "plan" else queue
        print(json.dumps(operation(data, datetime.now(timezone.utc), brand_scope=args.brand_scope), indent=2))
    elif args.action == "review":
        write(args.output, review(data))
    elif args.action == "advance":
        write(args.output, json.dumps(advance(data, read(args.steps)), indent=2, ensure_ascii=False) + "\n")
    elif args.action == "resolve":
        write(args.output, json.dumps(resolve(data, read(args.outcomes)), indent=2, ensure_ascii=False) + "\n")
    else:
        write(args.output, json.dumps(apply(data, read(args.choices)), indent=2, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, TypeError, RecursionError) as exc:
        detail = str(exc) if isinstance(exc, ValueError) and not isinstance(exc, UnicodeError) else "Check input, output name and permissions"
        print(f"Stopped. {detail}", file=sys.stderr)
        raise SystemExit(2)
