"""Find old details in local copies. Never edit a guest's message."""
import re
from datetime import date
from plan import pretty, title

TEXT = {".txt", ".md", ".csv", ".html", ".htm", ".tsv"}


def content(path):
    """Return readable text and whether the exact file needs manual review."""
    suffix = path.suffix.lower()
    if suffix not in TEXT | {".ics", ".eml"}:
        return "", True
    try:
        body = path.read_text(encoding="utf-8-sig")
    except UnicodeError:
        return "", True
    calendar = re.search(r"(?im)^\s*(?:BEGIN:(?:VCALENDAR|VEVENT)|(?:DTSTART|DTEND|RRULE|TZID)[;:])", body)
    header = body.lstrip().split("\n\n", 1)[0]
    mail = re.findall(r"(?im)^(from|to|subject|date|cc|reply-to|received|sender):", header.lower())
    mime = re.search(r"(?im)^(?:mime-version|message-id|content-type|content-transfer-encoding):", header)
    is_mail = suffix == ".eml" or mime or len(set(mail)) >= 2
    if is_mail:
        # Keep line numbers but do not treat the email's timestamp as the event date.
        head, sep, rest = body.partition("\n\n")
        body = re.sub(r"(?im)^date:.*$", "", head) + sep + rest
    return body, suffix not in TEXT or bool(calendar or is_mail or "\x00" in body)


def matches(line, old, facts):
    label = line.partition(":")[0].strip().lower()
    for key, value in old.items():
        if not value or (key == "date" and label in ("deadline", "previous date")):
            continue
        current = [v.strip() for v in facts[key].split(";") if v.strip()]
        candidates = [v.strip() for v in value.split(";") if v.strip()]
        if key == "date":
            d = date.fromisoformat(value)
            candidates.extend([pretty(d), f"{d:%B} {d.day}", f"{d.day} {d:%B}", d.strftime("%Y%m%d")])
        # Don't flag "Mill" inside the new name "Mill Hall".
        rest = re.sub(r"https?://\S+", " ", line) if key == "venue" else line
        for part in current:
            rest = re.sub(r"(?<!\w)" + re.escape(part) + r"(?!\w)", " ", rest, flags=re.I)
        for part in candidates:
            end = r"(?=T\d{4}|\W|$)" if key == "date" else r"(?!\w)"
            if re.search(r"(?<!\w)" + re.escape(part) + end, rest, re.I):
                yield key, part
                break


def scan(folder, old, facts):
    hits, skipped = [], []
    for path in sorted(folder.rglob("*")):
        relative = path.relative_to(folder)
        if any(part.startswith(".") for part in relative.parts) or path.is_dir() or relative.as_posix() == "event.json":
            continue
        if path.is_symlink() or not path.is_file() or not path.resolve().is_relative_to(folder.resolve()):
            skipped.append(str(relative))
            continue
        try:
            body, manual = content(path)
            if manual:
                skipped.append(str(relative))
            for i, line in enumerate(body.splitlines(), 1):
                for field, value in matches(line, old, facts):
                    hits.append(dict(file=str(relative), line=i, field=field, value=value))
        except (OSError, UnicodeError):
            skipped.append(str(relative))
    return hits, skipped


def move_report(event, folder, changes):
    if not changes:
        return ["No details changed. Use change --help to see what you can update."]
    old, new = changes["old"], changes["new"]
    facts = event["facts"]
    hits, skipped = scan(folder, old, facts)
    changes.update(matches=hits, skipped=skipped)
    move = any(old.get(k) for k in ("venue", "date", "map", "start", "end"))
    venue = "venue" in old and old["venue"]
    if venue:
        lines = ["The venue changed. Here is everything that still says the old one."]
    else:
        lines = ["Event details changed"]
    for key in old:
        def display(value):
            if not value:
                return "open"
            return pretty(value) + " " + value[:4] if key == "date" else value
        lines.append(f"  {key.title():<10} {display(old[key])} -> {display(new[key])}")
    if any(old.values()):
        lines += ["", "Local files"]
        paths = [f"{h['file']}:{h['line']}" for h in hits]
        width = max(map(len, paths), default=0)
        for path, hit in zip(paths, hits):
            lines.append(f"! {path:<{width}}  {hit['field'].title()}: {hit['value']}")
        if not hits:
            lines.append("  No old details found in the text files checked.")
        lines.extend(f"! Check {p} by hand. Verify dates, time zone, location and any embedded files." for p in skipped)
    if changes["reopened"] or changes["materials"] or (event["show"] or {}).get("stale"):
        lines += ["", "Check again"]
        if changes["reopened"]:
            task_names = list(map(title, changes["reopened"]))
            for i in range(0, len(task_names), 4):
                lines.append(("  Tasks: " if i == 0 else "         ") + ", ".join(task_names[i:i+4]))
        for name in changes["materials"]:
            item = event["materials"][name]
            lines.append(f"  {name}: " + (item.get("file") or "check the live page"))
        if changes["materials"]:
            lines.append("  After review, set stale to false in event.json. Record new approvals.")
        if (event["show"] or {}).get("stale"):
            lines.append("  Check the schedule and slides. Update the version and clear show.stale.")
    if move:
        people = ["host", "crew"]
        for module, field, who in (("talks","speakers","speakers"), ("partners","partners","partners"),
                                   ("pitches","teams","teams and judges")):
            if module in event["modules"] or facts[field]:
                people.append(who)
        if event.get("route") in ("external","speaker"):
            changes["notify"] = ["host"]
            return lines + ["Confirm the slot with the host. The host owns guest notices."]
        changes["notify"] = people + ["guests", "people who shared the event"]
        checks = ["Check the map pin, entrance, seats, venue limit, standing area and sign-up cutoff.",
                  "Open the confirmation email and calendar invite as a guest.",
                  "Check sent alerts and scheduled reminders to avoid two notices."]
        changes["platform"] = checks
        lines += ["", "On the booking platform"] + ["[ ] " + s for s in checks]
        lines += ["", "Who to tell", "  Confirm with: " + ", ".join(people) + ".",
                  "  Then update guests and anyone who shared the event.",
                  "  Check posters, links and QR codes by hand."]
        if not facts["venue"] or not facts["date"]:
            draft = ["Hi! Our meetup plans have changed."]
            if venue:
                draft.append(f"Please do not go to {old['venue']}.")
            draft.append("Look for an update at [place and time].")
        else:
            time = " at " + facts["start"] if facts.get("start") else ""
            if facts.get("end"):
                time += ", room closes " + facts["end"]
            draft = [f"Hi! Our meetup is now at {facts['venue']} on {pretty(facts['date'])}{time}.",
                     "Directions: " + (facts["map"] or "[add the new map and entrance]"),
                     "If you need help finding the entrance, reply to this message."]
        changes["draft"] = "\n".join(draft)
        lines += ["", "Draft for guests - ask before sending", *["  " + s for s in draft]]
    return lines
