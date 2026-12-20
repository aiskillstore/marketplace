"""State transitions for one event. No network or account access."""
import hashlib
import json
from datetime import date, datetime, timedelta
from pathlib import Path
import re
from show import minutes, options, policy
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

ROOT = Path(__file__).resolve().parents[1]
FINISHED = {"Done", "Not needed"}
MODULES = {"talks", "partners", "pitches", "recording"}


FIELDS = "date start end venue map partners speakers teams deck".split()
ROUTES = ("own", "cohost", "external", "speaker", "conference", "remote")
CONFERENCE = dict(brief=-120, room=-100, speakers=-85, partner=-90, campaign=-80,
                  page=-75, launch=-70, mix=-42, lineup=-21, media=-18, show=-7, handoff=-4)


def validate_times(facts):
    for key in ("start", "end"):
        if facts.get(key):
            if not re.fullmatch(r"[0-9]{2}:[0-9]{2}", facts[key]):
                raise ValueError("Use HH:MM for --start and --end.")
            minutes(facts[key])
    if facts.get("start") and facts.get("end") and minutes(facts["end"]) <= minutes(facts["start"]):
        raise ValueError("End must be after start on the same local day.")


COUNTS = ("capacity", "confirmed", "held", "offers")


def set_seats(event, args):
    values = {key:getattr(args,key) for key in COUNTS if getattr(args,key) is not None}
    settings = options(args)
    if not values and not settings:
        return False
    if args.command == "new" and "capacity" in values:
        for k in ("confirmed","held","offers"):
            values.setdefault(k, 0)
    if any(v < 0 for v in values.values()) or values.get("capacity") == 0:
        raise ValueError("Use a positive capacity and non-negative counts.")
    seats = event.setdefault("seats", {})
    before = seats.copy()
    note = getattr(args, "note", "").strip()
    if any(values[k] < seats.get(k, 0) for k in values if k != "capacity") and not note:
        raise ValueError("Add --note with evidence for released or reassigned seats.")
    seats.update(values)
    seats.update(settings)
    policy(seats, event.get("format","meetup"), planning=True)
    if values:
        seats.pop("checked_at", None)
    if len(values) == len(COUNTS):
        seats["checked_at"] = datetime.now(ZoneInfo(event["timezone"])).isoformat(timespec="seconds")
    if before and any(before.get(k) != v for k, v in (values | settings).items()):
        event["history"].append(dict(action="seats", before=before, after=seats.copy(), note=note))
    return True


def new(args, path):
    modules = set(filter(None, (m.strip() for m in args.modules.split(","))))
    if not modules <= MODULES:
        raise ValueError("Unknown modules: " + ", ".join(modules - MODULES) + ". Choose talks, partners, pitches or recording.")
    route = args.route
    guest = route in ("speaker", "external")
    if guest and (args.access == "public" or modules - {"partners", "recording"}):
        raise ValueError("Use an organizer route for public registration, talks or pitches.")
    if not guest and (args.access == "public" or (not args.access and args.format != "dinner")):
        modules.add("public")
    if route in ("cohost", "external"):
        modules.add("partners")
    flags = modules | {"all", route}
    if args.remote:
        flags.add("remote")
    if guest:
        flags.add("guest")
    facts = {k: getattr(args, k) for k in FIELDS}
    validate_times(facts)
    tasks = [t for t in SPECS.values() if (t["when"] in flags or
             (t["id"] == "show" and flags.intersection({"remote","pitches","talks","conference"})))
             and (not guest or t["id"] in {"brief","day","retro","media","publish","partner","report",
                                            "exchange","response","slot","handoff"})]
    kickoff = parse_date(args.kickoff) if args.kickoff else local_day(dict(facts=facts, timezone=args.tz))
    if args.kickoff and facts["date"] and kickoff > parse_date(facts["date"]):
        raise ValueError("Choose a kickoff on or before the event date.")
    return dict(schema_version=2, id=path.name, city=args.city, timezone=args.tz,
                format=args.format, route=route, remote="remote" in flags, kickoff=kickoff.isoformat(),
                modules=sorted(modules), facts=facts,
                tasks={t["id"]: {"status": "Not started", "owner": t["owner"]}
                       for t in tasks},
                seats={}, materials={}, history=[], show=None, registration_open=None)


SPECS = {t["id"]: t for t in json.loads((ROOT / "data/tasks.json").read_text())}


def required(event):
    keys = {"brief"}
    if event.get("route") not in ("speaker", "external"):
        keys.update(("room","campaign","launch"))
        if "public" in event["modules"]:
            keys.add("page")
        if event.get("route") == "cohost":
            keys.add("split")
        if event.get("route") == "conference":
            keys.add("risk")
    if event.get("remote"):
        keys.add("handoff")
    return keys


RECHECK = {"speakers", "media", "partner"}


def final_tasks(event):
    keys = {"brief"}
    if event.get("route") not in ("external", "speaker"):
        keys.add("room")
        modules = set(event["modules"])
        if modules & {"public", "pitches", "talks"} or event.get("remote") or event.get("route") == "conference":
            keys.add("show")
        if "pitches" in modules:
            keys.add("lineup")
        if event.get("route") == "conference":
            keys.update(("tracks", "risk"))
        if event.get("route") == "cohost":
            keys.add("split")
    if event.get("remote"):
        keys.add("handoff")
    for module, key in (("talks","speakers"), ("partners","partner"), ("recording","media")):
        if module in event["modules"]:
            keys.add(key)
    return keys | (set(SPECS["handoff"]["needs"]) & event["tasks"].keys())


def rehearsal_version(event, key):
    plan = dict(show=event.get("show"), deck=event["facts"].get("deck"))
    if key == "handoff":
        plan["handover"] = event.get("handover")
    return hashlib.sha256(json.dumps(plan, sort_keys=True).encode()).hexdigest()


def signed_off(event, key):
    task = event["tasks"].get(key, {})
    if task.get("status") != "Done" or not proven(event, key):
        return False
    return key not in ("show", "handoff") or task.get("accepted") == rehearsal_version(event, key)


def proven(event, key):
    task = event["tasks"].get(key, {})
    return (task.get("status") == "Done" or
            (task.get("status") == "Not needed" and key not in required(event) | final_tasks(event))) and bool(
                (task.get("note") or "").strip())


def launch_tasks(event):
    keys = required(event) - {"launch","handoff"}
    keys.update(k for k, t in event["tasks"].items() if t.get("recheck") and k in RECHECK)
    return sorted(k for k in keys if not proven(event, k))


def parse_date(value):
    try:
        day = date.fromisoformat(value)
        if day.isoformat() == value:
            return day
    except ValueError:
        pass
    raise ValueError("Use a real date in YYYY-MM-DD format, for example 2027-03-19.")


def pretty(value):
    if not value:
        return "Date open"
    day = parse_date(value) if isinstance(value, str) else value
    return f"{day:%a} {day.day} {day:%b}"


def local_day(event):
    if event["facts"]["date"]:
        parse_date(event["facts"]["date"])
    try:
        return datetime.now(ZoneInfo(event["timezone"])).date()
    except (ZoneInfoNotFoundError, ValueError):
        raise ValueError("Choose a time zone on this computer, for example Europe/Lisbon or UTC.")


def title(key):
    return SPECS[key]["title"]


def timeline(event, mode, today):
    tasks = event["tasks"]
    when = event["facts"]["date"]
    rows = []
    for key, spec in SPECS.items():
        if key not in tasks:
            continue
        task = tasks[key]
        status = task["status"]
        if status in FINISHED and mode != "status":
            continue
        offset = spec["offset"]
        if event.get("route") == "conference":
            offset = CONFERENCE.get(key, offset)
        due = parse_date(when) + timedelta(days=offset) if when else None
        if due and offset < 0 and event.get("kickoff"):
            kickoff = parse_date(event["kickoff"])
            days = (parse_date(when) - kickoff).days
            if 0 <= days and event.get("route") != "conference" and days < 30:
                # Scale early work; preserve the final week when possible.
                span = min(7, days // 2)
                left = -offset
                lead = (span + ((left-7)*(days-span)+22)//23 if left >= 7 else (left*span+6)//7)
                due = parse_date(when) - timedelta(days=lead)
            elif days >= 0:
                due = max(due, kickoff)
        if key == "brief" and event.get("route") == "conference" and event.get("kickoff") and when:
            due = min(parse_date(event["kickoff"]), parse_date(when))
        if task.get("until"):
            due = parse_date(task["until"])
        waiting = status.startswith("Waiting")
        blockers = [k for k in spec["needs"] if k in tasks and not proven(event, k)]
        urgent = task.get("recheck", False)
        if urgent and mode == "today":
            due = today
        if mode == "after" and spec["offset"] < 0 and key != "campaign":
            continue
        if mode == "next" or (mode == "today" and not urgent):
            if not waiting and blockers:
                continue
            if mode == "next" and waiting:
                continue
            if not waiting and not when and spec["offset"] >= 0:
                continue
            if not waiting and due and due > today:
                if task.get("until") or mode == "today" or spec["offset"] >= 0:
                    continue
        rows.append(dict(id=key, title=title(key), owner=task["owner"], status=status,
                         due=due.isoformat() if due else None, overdue=bool(due and due < today and status not in FINISHED),
                         action=spec["result"], note=task.get("note", ""), waiting=waiting,
                         recheck=urgent, blocked_by=blockers, approval=spec["approval"]))
    rows.sort(key=lambda row: (mode in ("today","next") and not row["recheck"], row["due"] or ""))
    return rows[:1] if mode == "next" else rows


def update(event, args):
    key, cmd = args.task, args.command
    names = {title(k).casefold(): k for k in event["tasks"]}
    key = names.get(key.casefold(), key)
    if key not in event["tasks"]:
        raise ValueError('Run status and use a task name in quotes, for example "Event brief".')
    task = event["tasks"][key]
    if cmd in ("done", "skip", "wait", "later") and not args.note.strip():
        raise ValueError("Add --note with evidence, a reason or the reply you need.")
    status = task["status"]
    if cmd == "unwait" and not status.startswith("Waiting"):
        raise ValueError(f"{title(key)} is not waiting. Run status to see open requests.")
    if status in FINISHED and cmd != "undo":
        raise ValueError(f'Run undo on "{title(key)}" first.')
    if cmd == "skip" and key in required(event) | final_tasks(event):
        raise ValueError("This route requires a decision with proof for " + title(key))
    if cmd == "undo":
        if status in FINISHED and (key in required(event) or key in RECHECK):
            task["recheck"] = True
        task.pop("accepted", None)
        changed = {key}
        pending = [key]
        while pending:
            parent = pending.pop()
            for dep, child in event["tasks"].items():
                if dep not in changed and parent in SPECS[dep]["needs"]:
                    changed.add(dep)
                    pending.append(dep)
                    if child["status"] in FINISHED:
                        child.update(status="In progress", note="Recheck after " + title(key), recheck=True)
        if "room" in changed:
            event.get("seats", {}).pop("checked_at", None)
        if "handoff" in changed:
            event.pop("handover", None)
    if cmd == "done":
        if key == "launch" and launch_tasks(event):
            raise ValueError("Confirm first: " + ", ".join(launch_tasks(event)))
        for dep in SPECS[key]["needs"]:
            if dep in event["tasks"] and not proven(event, dep):
                raise ValueError(f'Confirm "{title(dep)}" first.')
        if key == "room" and not all(event["facts"][k] for k in ("date", "venue")):
            raise ValueError("Set --date and --venue with change first.")
        if key == "handoff":
            missing = sorted(k for k in final_tasks(event) - {"handoff"} if not signed_off(event, k))
            if missing:
                raise ValueError("Confirm the current plan first: " + ", ".join(missing))
        if key in ("show", "handoff"):
            if key == "show" and not event.get("show"):
                raise ValueError("Create the schedule with run-show before confirming rehearsal.")
            task["accepted"] = rehearsal_version(event, key)
        task.pop("recheck", None)
    task.pop("until", None)
    if cmd == "later":
        task["until"] = parse_date(args.until).isoformat()
    waiting = "Waiting for approval" if args.approval else "Waiting for information"
    task.update(status={"done":"Done", "skip":"Not needed", "wait":waiting,
                        "later":"In progress", "unwait":"Not started", "undo":"Not started"}[cmd],
                note=args.note)
    event["history"].append(dict(action=cmd, task=key, **task))
    return dict(id=key, title=title(key), **task)


def change(event, changes):
    facts = event["facts"]
    for k in ("start", "end"):
        facts.setdefault(k, (event.get("show") or {}).get(k, ""))
    old = {k:facts[k] for k,v in changes.items() if v is not None and facts[k] != v}
    if not old:
        return {}
    if "venue" in old and changes.get("map") is None and facts["map"]:
        old["map"] = facts["map"]
        changes["map"] = ""
    facts.update({k:changes[k] for k in old})
    validate_times(facts)
    event.pop("manual_checks", None)
    if old.keys() & {"venue","date","start","end"}:
        seats = event.get("seats", {})
        seats.pop("checked_at", None)
        for key in ("capacity","venue_limit","seating"):
            seats.pop(key, None)
    event.pop("handover", None)
    event["history"].append(dict(action="change", old=old))
    reopened, materials = [], []
    for key, task in event["tasks"].items():
        affected = set(old).intersection(SPECS[key]["uses"])
        if affected and (task["status"] != "Not started" or
                         (key in RECHECK and any(old.get(k) for k in affected))):
            event["history"][-1].setdefault("previous_tasks", {})[key] = task.copy()
            reopened.append(key)
            task.update(status="In progress", recheck=True, note="Check again: " + ", ".join(sorted(affected)) + " changed.")
    for name, item in event["materials"].items():
        # Missing declarations cannot prove a file is unaffected.
        item.pop("approved", None)
        item.pop("verified", None)
        item["stale"] = True
        materials.append(name)
    if old.keys() & {"date","start","end","venue","teams","deck","partners","speakers"} and event["show"]:
        event["show"]["stale"] = True
    return dict(old=old, new={k:facts[k] for k in old}, reopened=reopened, materials=materials)
