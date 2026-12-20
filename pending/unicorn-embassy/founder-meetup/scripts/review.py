"""Check declared dependencies, not the truth of arbitrary prose."""
import csv
import hashlib
import json
import re
from datetime import date
from urllib.parse import urlsplit

from desk import read
from show import schedule, seat_check
from plan import title, parse_date, FIELDS, proven
from move import content, matches, scan


def verified(record, external=False):
    if not isinstance(record, dict) or not all(isinstance(record.get(k),str) and record[k].strip()
                                                for k in ("date","by","proof")):
        return False
    try:
        parse_date(record["date"])
        if external:
            url = urlsplit(record.get("url",""))
            return url.scheme in ("http","https") and bool(url.hostname)
    except ValueError:
        return False
    return True


def file_hash(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def duplicate_conflicts(event, root, name, digest, hashes):
    def rights(key):
        people = event["materials"][key].get("includes")
        releases = event.get("permissions", {})
        return (sorted(people) if isinstance(people, list) else None,
                {who: values[key] for who, values in releases.items() if key in values})

    for key, item in event["materials"].items():
        if key == name or item.get("external") or not item.get("file"):
            continue
        other = (root / item["file"]).resolve()
        if not other.is_relative_to(root.resolve()) or not other.is_file():
            continue
        if other not in hashes:
            hashes[other] = file_hash(other)
        if hashes[other] == digest and rights(key) != rights(name):
            yield f"BLOCKED: conflicting participants or permissions for identical files: {key} and {name}"


def inspect(event, root, name, recipient=None, *, attachment=False, hashes=None):
    if hashes is None:
        hashes = {}
    if name not in event["materials"]:
        raise ValueError("Choose a message listed under materials in event.json.")
    item = event["materials"][name]
    lines = []
    uses = item.get("uses")
    if not isinstance(uses, list) or any(k not in FIELDS for k in uses):
        lines.append("BLOCKED: declare uses as a list of known facts")
        uses = []
    facts = {k:event["facts"].get(k) for k in uses}
    snapshot = {k:v for k,v in item.items() if k not in ("approved","stale")}
    snapshot["facts"] = event["facts"]
    for key, value in facts.items():
        if not value:
            lines.append("BLOCKED: set --" + key + " with change")
    people = item.get("includes", [])
    if not isinstance(people, list) or (attachment and "includes" not in item):
        lines.append("BLOCKED: declare includes for " + name + " (empty list if nobody appears)")
        people = []
    attachments = item.get("attachments", [])
    if attachments and (attachment or item.get("external")):
        lines.append("BLOCKED: register each attachment directly on the local message")
    else:
        for filename in attachments:
            path = (root / filename).resolve()
            ids = [k for k, m in event["materials"].items()
                   if m.get("file") and (root / m["file"]).resolve() == path]
            if len(ids) != 1 or name in ids or event["materials"][ids[0]].get("external"):
                lines.append("BLOCKED: register exactly one local material for " + filename)
                continue
            errors, digest = inspect(event, root, ids[0], attachment=True, hashes=hashes)
            lines.extend(line + " (" + filename + ")" for line in errors)
            snapshot.setdefault("_attachments", {})[ids[0]] = digest
    if item.get("external"):
        if not verified(item.get("verified"), external=True) or item.get("stale"):
            lines.append("NOT CHECKED: open the live page and record url, date, by and proof in verified")
        for who in people:
            if event.get("permissions", {}).get(who, {}).get(name) != "yes":
                lines.append("BLOCKED: no release for " + who)
        return lines, None
    filename = item["file"]
    path = (root / filename).resolve()
    if not path.is_relative_to(root.resolve()) or not path.is_file():
        lines.append("BLOCKED: put this file inside the event folder: " + filename)
        return lines, None
    if path not in hashes:
        hashes[path] = file_hash(path)
    digest = hashes[path]
    if attachment or recipient is not None or "includes" in item:
        lines.extend(duplicate_conflicts(event, root, name, digest, hashes))
    snapshot["_files"] = {filename: digest}
    for who in people:
        release = event.get("permissions", {}).get(who, {}).get(name)
        snapshot.setdefault("_releases", {})[who] = release
        if not isinstance(release,dict) or release.get("decision") != "yes" or release.get("version") != digest:
            lines.append(f"BLOCKED: no release for {who} on {name} version {digest}")
    body, manual = content(path)
    if manual:
        proof = event.get("manual_checks",{}).get(filename)
        if not verified(proof) or proof.get("version") != digest:
            lines.append(f"NOT CHECKED: inspect {filename} and record manual_checks version {digest}")
    if body:
        for i, line in enumerate(body.splitlines(), 1):
            where = f"BLOCKED: {filename}:{i} "
            if re.search(r"\{\{|\[[^]]+\](?!\()|\b(?:TBD|TODO)\b", line):
                lines.append(where + "fill in the unfinished text")
            label, _, value = line.partition(": ")
            key = label.lower()
            if ": " in line and key in FIELDS and key not in facts:
                lines.append(where + "add " + key + " to uses")
            if ": " in line and key in facts and value.strip() != str(facts[key]):
                lines.append(where + "wrong " + key + " - use " + (facts[key] or "a confirmed value"))
            for record in event["history"]:
                if key not in facts or ": " not in line:
                    for field, _ in matches(line, record.get("old", {}), event["facts"]):
                        lines.append(where + "old " + field + " - update it or label the earlier date.")
            if key == "weekday" and facts.get("date"):
                if value != date.fromisoformat(facts["date"]).strftime("%A"):
                    lines.append(where + "use " + date.fromisoformat(facts["date"]).strftime("%A"))
            if key in ("attendance", "registrations") and not item.get("count_source"):
                lines.append(where + "add count_source to the record")
            if key == "attendance" and value.isdigit() and not item.get("counted"):
                lines.append(where + "label this as an estimate or record a door count")
            if key in ("map","link") and (urlsplit(value).scheme not in ("https","http") or not urlsplit(value).hostname):
                lines.append(where + "check URL")
    if item.get("stale"):
        lines.append("BLOCKED: review the new version, then set stale to false in event.json")
    if "recipient" in item or recipient is not None:
        if item.get("promises_seat") is not False:
            snapshot["_seats"] = event.get("seats", {})
            if recipient is not None:
                check_data = {}
                lines.extend(seat_check(event, check_data))
                if check_data["seats"].get("flexible"):
                    lines.append("BLOCKED: Standing entry cannot promise a chair. Check the entry terms.")
    if recipient is not None:
        if any(line.startswith("NOT CHECKED") for line in lines):
            lines.append("BLOCKED: complete manual review before approval")
        if not recipient or item.get("recipient") != recipient:
            lines.append("BLOCKED: wrong recipient - check the recipient in event.json")
        for field in ("sender","channel","time","context","decision"):
            if not str(item.get(field) or "").strip():
                lines.append("BLOCKED: add " + field + " to the message record")
        if item.get("decision") != "yes":
            lines.append("BLOCKED: no decision - confirm this offer with the organizer")
        if item.get("delivery") in ("sent","unknown"):
            lines.append("BLOCKED: check prior delivery before any retry")
    version = hashlib.sha256(json.dumps(snapshot,sort_keys=True).encode()).hexdigest()
    if item.get("approved") and item["approved"] != version:
        lines.append("BLOCKED: approval expired - ask again for this version")
    if recipient is not None and not item.get("approved"):
        lines.append("BLOCKED: ask for send approval before recording this version")
    return lines, version


def unselected_logs(root):
    for path in root.iterdir():
        if (path.name.startswith(".") or path.suffix.lower() != ".csv"
                or path.is_symlink() or not path.is_file()):
            continue
        with path.open(encoding="utf-8-sig", errors="replace", newline="") as stream:
            header = next(csv.reader(stream), [])
        if {"partner_id", "promise_id", "promise"} <= set(header):
            yield path.name


def outstanding(event, root):
    log = event.get("promise_log", "promises.csv")
    path = root / log
    pending, seen = [], set()
    if path.name != log or path.suffix.lower() != ".csv" or path.is_symlink():
        raise ValueError("Use a local CSV file in the event folder for promise_log.")
    if "promise_log" in event and not path.is_file():
        pending.append("Missing promise log: " + log + ". Restore it or correct promise_log.")
    if "promise_log" not in event and not path.is_file():
        for filename in unselected_logs(root):
            pending.append("Check " + filename + " and set promise_log to the active ledger.")
    if path.is_file():
        fields = "partner_id,promise_id,promise,owner,due_date,status,live_link_or_file,delivered_to_partner_on"
        for row in read(path, fields):
            key = (row["partner_id"],row["promise_id"])
            if not all(key) or key in seen:
                raise ValueError("Give each partner and promise pair a unique ID in promises.csv.")
            seen.add(key)
            missing = []
            if row["status"].casefold() != "delivered":
                missing.append("delivery")
            if not row["live_link_or_file"] or row["live_link_or_file"].startswith("["):
                missing.append("proof")
            try:
                parse_date(row["delivered_to_partner_on"])
            except ValueError:
                missing.append("delivery date")
            if missing:
                pending.append(f"{'/'.join(key)} {row['promise']} | owner: {row['owner'] or '?'} | "
                               f"due: {row['due_date'] or '?'} | missing: {', '.join(missing)}")
    partners = "partners" in event["modules"] or event["facts"].get("partners")
    if partners and not seen and not event.get("promises") and not (
            isinstance(event.get("no_promises"), str) and event["no_promises"].strip()):
        pending.append("Provide the promise log or record why there are no commitments in no_promises.")
    # Older folders can still contain outstanding JSON records. Never hide one.
    for promise in event.get("promises", []):
        if (promise.get("partner_id"),promise.get("promise_id")) in seen:
            pending.append("Reconcile duplicate records in promises.csv and event.json: " + promise["item"])
        else:
            missing = []
            if not str(promise.get("proof") or "").strip():
                missing.append("proof")
            if promise.get("delivered") is not True:
                missing.append("delivery")
            if missing:
                pending.append(f"{promise['item']} | owner: {promise.get('owner') or '?'} | "
                               f"due: {promise.get('due_date') or '?'} | missing: {', '.join(missing)}")
    return pending


def check(event, root, close=False):
    out = []
    hashes = {}
    for name in event["materials"]:
        errors, _ = inspect(event, root, name, hashes=hashes)
        out.extend(f"{line} ({name})" for line in errors)
    # Include loose copies too, even if the organizer never registered them.
    declared = {item.get("file") for item in event["materials"].values()}
    previous = [r["old"] for r in event["history"] if r.get("old")]
    for old in previous or [{}]:
        hits, skipped = scan(root, old, event["facts"])
        for h in hits:
            level = "BLOCKED" if h["file"] in declared else "REVIEW"
            where = f"{level}: {h['file']}:{h['line']} "
            if not any(line.startswith((where+"wrong "+h["field"], where+"old "+h["field"])) for line in out):
                out.append(where + "old " + h["field"] + " - check this copy.")
        for p in skipped:
            if p in declared:
                continue
            path = root / p
            proof = event.get("manual_checks",{}).get(p)
            if path.is_symlink() or not path.is_file():
                out.append("NOT CHECKED: remove link or unreadable file: " + p)
                continue
            version = file_hash(path)
            if not verified(proof) or proof.get("version") != version:
                out.append(f"NOT CHECKED: inspect {p} and record manual_checks version {version}")
    if any(set(old) & {"date","start","end","venue","map"} for old in previous):
        if not verified(event.get("manual_checks",{}).get("platform")):
            out.append("NOT CHECKED: verify live listings, ticket settings and alerts, or record why absent in manual_checks.platform")
    if not event["materials"]:
        out.append("NOT CHECKED: add files under materials in event.json to check them")
    if not event["facts"]["date"]:
        out.append("BLOCKED: set --date with change")
    if "room" in event["tasks"] and not event["facts"]["venue"]:
        out.append("BLOCKED: set --venue with change")
    if event["show"]:
        if any(event["facts"].get(k) and event["facts"][k] != event["show"][k] for k in ("start","end")):
            out.append("BLOCKED: Align show times with the event facts.")
        out.extend(s for s in schedule(event["show"]) if s.startswith(("BLOCKED","NOT CHECKED")))
    if close:
        if "public" in event["modules"] and event["registration_open"] is not False:
            out.append("BLOCKED: check that all listings are closed, then set registration_open to false")
        for gap in outstanding(event, root):
            out.append("BLOCKED: outstanding item: " + gap)
        for key,task in event["tasks"].items():
            if not proven(event, key):
                out.append("REVIEW: open task - " + title(key))
    return list(dict.fromkeys(out))
