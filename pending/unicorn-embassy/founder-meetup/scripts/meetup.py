"""Plan a founder meetup in a private folder. Nothing is sent or published."""
import argparse
import json
import shlex
import sys
import tempfile
from pathlib import Path

sys.dont_write_bytecode = True
from display import agenda, checks, heading, plain, terminal
from move import move_report
from plan import ROOT, FINISHED, signed_off, final_tasks, change, local_day, new, pretty, timeline, update
from review import check, inspect, outstanding
from show import pack, registrations, schedule, starter

from plan import FIELDS, ROUTES, COUNTS, launch_tasks, set_seats
from show import seat_check, final_notes, booking_status, options
from desk import TOOLS, tool_args
EDITS = dict(done="Record a result", undo="Reopen a task", wait="Record a reply you need",
             unwait="Stop waiting", later="Set a new due date", skip="Mark a task as not needed")
COMMANDS = dict(**{k:v.__doc__ for k,v in TOOLS.items()}, demo="Try a venue change in a temporary folder", new="Start a meetup",
                adopt="Start in a folder with existing notes", today="See today's work and replies",
                next="Find one available task", status="See all tasks and owners",
                change="Update event details and find old copies",
                registrations="Estimate sign-ups for a guest target",
                check="Check local copies and list manual checks",
                **{"review-message":"Check one message and its approval",
                   "run-show":"See the schedule or create one with --start and --end"},
                delay="Try a late start without saving", pack="Print a role's schedule and notes",
                after="Plan the follow-up", close="Check what is still open",
                **EDITS, selftest="Test the local installation")


class Parser(argparse.ArgumentParser):
    def error(self, message):
        raise ValueError(f"{message}. Try {self.prog} --help.")


def parser():
    cli = Parser(description=__doc__, epilog="Start here: python3 %(prog)s demo")
    subs = cli.add_subparsers(dest="command", required=True, metavar="command")
    for name, hint in COMMANDS.items():
        p = subs.add_parser(name, help=hint, description=hint)
        p.add_argument("--json", action="store_true", help="Return data for an agent")
        p.add_argument("--dry-run", action="store_true", help="Preview without saving")
        if name in ("demo","selftest"):
            continue
        if name in TOOLS:
            tool_args(p, name)
            continue
        if name == "check":
            p.add_argument("--launch", action="store_true", help="Require launch dependencies and proof")
        if name == "close":
            p.add_argument("--strict", action="store_true", help="Fail on manual checks or open tasks too")
        if name in ("registrations","new","adopt","change"):
            p.add_argument("--venue-limit", type=int, help="Maximum guests including standing, after crew")
            p.add_argument("--seating", choices=("seated","standing"), help="Standing requires venue approval and a limit")
            p.add_argument("--ticket", choices=("free","paid"), help="Paid means prepaid")
            p.add_argument("--show-rate", type=int, help="Expected turnout in percent (free 50, paid 80)")
            p.add_argument("--cautious-rate", type=int, help="High turnout in percent (free 65, paid 100)")
        if name == "registrations":
            p.add_argument("--format",default="meetup",help="Dinner and workshop always require seats")
            for k in ("held", "offers", "replacements"):
                p.add_argument("--"+k, type=int, default=0)
            p.add_argument("--waitlisted", type=int, help="Default: unconfirmed applications minus live offers")
            for k in ("target","current","capacity"):
                p.add_argument("--"+k, type=int, required=True,
                               help={"target":"Guests you want", "current":"Sign-ups so far",
                                     "capacity":"Guest seats after crew"}[k])
            p.add_argument("--confirmed", type=int, help="Accepted registrations, excluding the waitlist")
            p.add_argument("--rates", help="Three comparison rates, independent of the booking check")
            continue
        p.add_argument("folder", type=Path, help="Private event folder")
        if name in ("new","adopt","change"):
            for k in COUNTS:
                p.add_argument("--"+k, type=int)
            for k in FIELDS:
                p.add_argument("--"+k, default=None if name=="change" else "",
                               help={"date":"YYYY-MM-DD", "map":"Map link", "venue":"Room name",
                                     "start":"Local HH:MM", "end":"Empty by HH:MM", "deck":"Slide version"}.get(k, "Separate names with semicolons"))
        if name == "change":
            p.add_argument("--note", default="", help="Evidence for any seat releases or transfers")
        if name in ("new","adopt"):
            p.add_argument("--route", choices=ROUTES, default="own")
            p.add_argument("--remote", action="store_true", help="Add a local handover to this route")
            p.add_argument("--access", choices=("public","private"))
            p.add_argument("--kickoff", help="Planning start YYYY-MM-DD, default today")
            p.add_argument("--city", required=True)
            p.add_argument("--tz", required=True, help="Time zone, for example Europe/Lisbon")
            p.add_argument("--modules", default="", help="Choose from talks,pitches,partners,recording")
            p.add_argument("--format", default="meetup", help="Use dinner for a private meal")
        if name in EDITS:
            p.add_argument("task", help='Name from status, for example "Event brief"')
            p.add_argument("--note", default="", help="Evidence, reason or reply needed")
            if name == "wait":
                p.add_argument("--approval", action="store_true", help="Wait for approval")
            else:
                p.set_defaults(approval=False)
            if name == "later":
                p.add_argument("--until", required=True, help="YYYY-MM-DD")
        if name == "review-message":
            p.add_argument("material", help="Message name in event.json")
            p.add_argument("--recipient", required=True)
        if name == "delay":
            p.add_argument("--minutes", type=int, required=True)
        if name == "pack":
            p.add_argument("--final",action="store_true")
            p.add_argument("--role", choices=["host","tech","lead"], required=True)
        if name == "run-show":
            p.add_argument("--start", help="Doors open, e.g. 18:00")
            p.add_argument("--end", help="Room empty, e.g. 20:00")
            p.add_argument("--pitch-mode", choices=("showcase","contest"))
            p.add_argument("--pitch-count", type=int, help="Teams in the round")
            p.add_argument("--judges", type=int, default=0, help="One sheet per team and judge")
            p.add_argument("--clear", type=int, help="Pack-up minutes (default 10)")
    return cli


def demo(test):
    args = parser().parse_args(["new", "practice", "--city", "Lakeport", "--date", "2027-03-19",
                                "--tz", "Europe/Lisbon", "--venue", "Mill", "--modules", "talks",
                                "--map", "https://example.org/mill"])
    event = new(args, args.folder)
    event["materials"] = {"invitation": dict(file="invite.md", uses=["venue","map"]),
                          "reminder": dict(file="reminder.txt", uses=["venue"])}
    with tempfile.TemporaryDirectory() as tmp:
        folder = Path(tmp)
        invite, reminder = folder / "invite.md", folder / "reminder.txt"
        invite.write_text("Meet a founder\nVenue: Mill\nMap: https://example.org/mill")
        reminder.write_text("See you at Mill on Friday!")
        changes = change(event, dict(venue="Loft", map="https://example.org/loft"))
        move_report(event, folder, changes)
        before = check(event, folder)
        invite.write_text("Meet a founder\nVenue: Loft\nMap: https://example.org/loft")
        reminder.write_text("See you at Loft on Friday!")
        for item in event["materials"].values():
            item["stale"] = False
        event["manual_checks"] = {"platform":dict(by="Lead",date="2027-03-12",proof="No live practice pages")}
        remaining = check(event, folder)
    if len(changes["matches"]) != 3 or not before or remaining:
        raise ValueError("The practice move failed. Check the local files and run selftest again.")
    if test:
        if not (ROOT/"templates/host-script.md").is_file():
            raise ValueError("Copy the whole skill folder, including the templates.")
        return ["Local installation", "OK: The venue change and host template both work."]
    return ["Lakeport - a fictional founder meetup", "",
            "Fri 12 Mar - one week to go", "  Our venue, Mill, just cancelled. Loft can take us that night.",
            "  Loft confirmed in writing. Our guests still have the old map.", "",
            "Three places still point to Mill",
            *[f"! {h['file']}:{h['line']}  {h['value']}" for h in changes["matches"]],
            "", "Before you tell guests", "[ ] Fix the invitation, map and reminder.",
            "[ ] Check the ticket page, confirmation email and calendar invite.",
            "[ ] Ask the host and speakers to confirm. Check who got an alert.",
            "", "Draft for guests - nothing sent", *["  " + s for s in changes["draft"].splitlines()],
            "", "After the edits", "OK: Both local files now point to Loft. No old address or map left.",
            "", "Start yours: replace demo with new ../night --city Oslo --tz Europe/Oslo"]

def save(path, event, raw):
    with tempfile.NamedTemporaryFile("w", dir=path.parent, delete=False) as f:
        temp = Path(f.name)
        json.dump(event, f, indent=2, ensure_ascii=False)
    try:
        if path.is_symlink() or path.read_bytes() != raw:
            raise ValueError("The file changed. Run status and check the latest version before retrying.")
        temp.replace(path)
    finally:
        temp.unlink(missing_ok=True)


def launch_issues(event, data, errors):
    errors.extend(seat_check(event, data))
    for key in launch_tasks(event):
        errors.append("BLOCKED: finish " + key + " before launch")
    for key in ("start","end"):
        if not event["facts"].get(key):
            errors.append("BLOCKED: confirm --" + key)
    if "public" in event["modules"] and not any(
            item.get("external") and item.get("entry") is True
            for item in event["materials"].values()):
        errors.append("BLOCKED: log a verified guest path with entry: true")
    return errors


def run(a, data):
    cmd = a.command
    if cmd in TOOLS:
        return TOOLS[cmd](a, data)
    if cmd == "registrations":
        try:
            rates = list(map(int, a.rates.split(","))) if a.rates is not None else None
        except ValueError:
            raise ValueError("Enter whole percentages like --rates 40,50,60.")
        return registrations(a.target, rates, a.current, a.capacity, a.confirmed, data, a.held, a.offers, a.replacements, a.waitlisted, a.format, options(a))
    if cmd in ("demo","selftest"):
        return demo(cmd == "selftest")
    folder = a.folder.resolve()
    path = folder / "event.json"
    arg = shlex.quote(str(a.folder))
    if path.is_symlink():
        raise ValueError("Use a local event.json file inside the event folder, not a link.")
    if cmd in ("new","adopt"):
        if path.exists():
            raise ValueError(f"This event already exists. Run today {arg} to continue.")
        if cmd == "adopt" and not folder.is_dir():
            raise ValueError(f"Choose an existing folder or use new {arg}.")
        if cmd == "new" and folder.exists() and any(folder.iterdir()):
            raise ValueError(f"Choose an empty folder or use adopt {arg} to keep the existing files.")
        event = new(a, folder)
        today = local_day(event)
        set_seats(event, a)
        rows = timeline(event, "next", today)
        data.update(route=event["route"], modules=event["modules"], file=str(a.folder/"event.json"), tasks=rows)
        lines = [f"{event['route'].title()} event in {event['city']} - {pretty(event['facts']['date'])}",
                 "  Event file: " + data["file"]]
        if cmd == "adopt":
            event["existing"] = sorted(p.name for p in folder.iterdir() if p.is_file())
            data["existing"] = event["existing"]
            lines += ["", "Review these files before marking tasks done", *["  " + name for name in event["existing"]]]
        lines += ["", "Start here", "[ ] " + rows[0]["action"],
                  f'  When agreed: done {arg} "Event brief" --note "What you agreed"',
                  f"  Each day: today {arg}", f"  Plan the evening: run-show {arg} --start 18:00 --end 20:00"]
        if event["facts"].get("start") and event["facts"].get("end"):
            lines[-1] = f"  Plan the evening: run-show {arg}"
        if event["route"] in ("speaker","external"):
            lines[-1] = f"  Check your host agreement: status {arg}"
        if event["route"] == "conference":
            lines[-1] = "  Start one tracks.csv for parallel rooms. Check it with tracks FILE."
        if not a.dry_run:
            folder.mkdir(parents=True, exist_ok=True)
            with path.open("x", encoding="utf-8") as f:
                json.dump(event, f, indent=2, ensure_ascii=False)
        return lines
    if not path.is_file():
        raise ValueError(f"No event.json in {arg}. Pick your event folder or run new {arg} --city Oslo --tz Europe/Oslo.")
    raw = path.read_bytes()
    event = json.loads(raw)
    if event["schema_version"] != 2:
        raise ValueError("Use a version 2 event.json. Start a new folder and copy confirmed details.")
    today = local_day(event)
    def remember_log():
        # Only persist a ledger after its path, header and rows have been checked.
        if not a.dry_run and "promise_log" not in event and (folder/"promises.csv").is_file():
            event["promise_log"] = "promises.csv"
            save(path, event, raw)

    data.update(event=event["id"], date=event["facts"]["date"], today=today.isoformat(),
                city=event["city"], timezone=event["timezone"])
    if cmd in ("today","status","next","after"):
        rows = timeline(event, cmd, today)
        data["tasks"] = rows
        lines = agenda(cmd, rows, today, event)
        moved = any(r.get("old") for r in event["history"])
        if cmd == "today" and (moved or event.get("seats")):
            issues = check(event, folder) if moved else []
            if "room" in event["tasks"]:
                issues = seat_check(event, data) + issues
            data["rechecks"] = issues
            if not issues and data.get("seats"):
                lines.append(booking_status(data["seats"]))
            if issues:
                lines = [s for s in lines if "Nothing due today" not in s]
                lines[2:2] = ["", "Check again today", *["! " + s.partition(": ")[2] for s in issues]]
        if cmd == "after":
            pending = outstanding(event, folder)
            remember_log()
            data["outstanding"] = pending
            if pending:
                lines = [lines[0], *pending, *[s for s in lines[1:] if not s.startswith("OK:")]]
            lines += ["", f"  Save delivery proof in the same log. Then run close {arg}."]
        return lines
    if cmd in ("check","close","review-message"):
        if cmd == "review-message":
            errors, version = inspect(event, folder, a.material, a.recipient)
            if version is None:
                errors.append("BLOCKED: Choose a local message file under materials.")
            data["version"] = version
            lines = [f"Message review - {a.material} for {a.recipient}"]
            if version:
                lines.append("  Version: " + version)
            success = "The recorded approval matches this version. Nothing sent."
        else:
            errors = check(event, folder, cmd=="close")
            if cmd == "check" and a.launch:
                if "launch" not in event["tasks"]:
                    raise ValueError("This route does not own invitations.")
                launch_issues(event, data, errors)
                data["can_launch"] = not errors
                data["issues"] = errors
                success = "Ready for human review."
                if not errors:
                    success += " " + booking_status(data["seats"])
                return ["Launch checks - " + heading(event)] + checks(errors,success)
            lines = [("Closing checks" if cmd == "close" else "File checks") + " - " + heading(event)]
            success = "No issues found in the local records checked."
        if cmd == "close":
            remember_log()
            data.update(can_close=not errors, strict=a.strict)
            lines.append("  Ready to close: " + ("no" if errors else "yes"))
        data.update(issues=errors)
        return lines + checks(errors, success)
    if cmd in ("run-show","delay","pack"):
        create = cmd == "run-show" and (not event["show"] or any(v is not None for v in (a.start,a.end,a.clear,a.pitch_count,a.pitch_mode,a.judges or None)))
        if create:
            if event["show"]:
                raise ValueError("A schedule already exists. Edit show in event.json, then run run-show without times.")
            for key in ("start","end"):
                if event["facts"].get(key) and getattr(a,key) and getattr(a,key) != event["facts"][key]:
                    raise ValueError("Use change to update the confirmed --" + key + " first.")
            start = a.start or event["facts"].get("start")
            end = a.end or event["facts"].get("end")
            event["show"] = starter(start, end, 10 if a.clear is None else a.clear, event["modules"], a.pitch_count, a.judges, a.pitch_mode)
            event["facts"].update(start=start, end=end)
        if not event["show"] or not event["show"].get("blocks"):
            raise ValueError(f"Create your first plan: run-show {arg} --start 18:00 --end 20:00")
        delay = getattr(a, "minutes", 0)
        label = {"pack":getattr(a, "role", "").title()+" notes", "delay":f"Starting {delay} min late",
                 "run-show":"Evening plan"}[cmd]
        lines = [label + " - " + heading(event), f"  {event['show']['version']} - {event['timezone']}"]
        lines += schedule(event["show"], delay, data)
        if any(event["facts"].get(k) and event["facts"][k] != event["show"][k] for k in ("start","end")):
            lines.append("BLOCKED: Align show times with the event facts.")
        if cmd == "pack" and a.final:
            data["final"] = False
        if cmd == "pack" and not any(line.startswith("BLOCKED:") for line in lines):
            if a.final or (a.role == "lead" and "room" in event["tasks"]):
                seat_errors = seat_check(event, data)
                if not a.final and not event.get("seats"):
                    seat_errors = [s.replace("BLOCKED:", "REVIEW:") for s in seat_errors]
                lines += seat_errors
            if a.final:
                for key in sorted(final_tasks(event)):
                    if not signed_off(event,key):
                        lines.append("BLOCKED: confirm " + key + " with proof for the current plan")
                lines += final_notes(event, data)
                data["final"] = not any(s.startswith("BLOCKED:") for s in lines)
            if not a.final or data["final"]:
                lines += pack(event, a.role, data)
            lines[0] = ("Final - " if data.get("final") else "Draft - ") + lines[0]
        if create:
            lines += ["", "  Edit times and add crew and cues under show in event.json.",
                      f"  Host notes: pack {arg} --role host"]
            if not a.dry_run:
                save(path, event, raw)
        return lines
    if cmd == "change":
        changes = change(event, {k:getattr(a,k) for k in FIELDS})
        local_day(event)
        data.update(changes=changes, date=event["facts"]["date"])
        lines = move_report(event, folder, changes) if changes else []
        updated = set_seats(event, a)
        if updated or (changes and "room" in event["tasks"]):
            issues = seat_check(event, data)
            lines.extend("! " + issue.removeprefix("BLOCKED: ") for issue in issues)
            if not issues:
                lines.append(booking_status(data["seats"]))
        if not changes and not updated:
            return ["No details changed."]
        if "date" in changes.get("old", {}):
            data["tasks"] = timeline(event, "next", today)
            lines += ["", *agenda("next", data["tasks"], today, event)]
    else:
        if cmd == "done" and a.task.casefold() in ("launch","invitations"):
            seat_errors = seat_check(event, data)
            if seat_errors:
                raise ValueError(" ".join(seat_errors))
        task = update(event, a)
        data["task"] = task
        lines = [task["title"] + " - " + task["status"]]
        if cmd == "done" and task["id"] == "launch":
            warnings = launch_issues(event, data, check(event, folder))
            if warnings:
                data["launch_warnings"] = warnings
                lines += ["Warning: invitations recorded. Resolve before sending more.", *checks(warnings, "")]
        if task.get("until"):
            lines.append("  Due " + pretty(task["until"]))
        if task.get("note"):
            lines.append("  " + task["note"])
        if task["status"] in FINISHED:
            lines += ["", *agenda("next", timeline(event, "next", today), today, event)]
    if not a.dry_run:
        save(path, event, raw)
    return lines

def main():
    data = {}
    try:
        args = parser().parse_args()
        data.update(command=args.command, dry_run=args.dry_run)
        lines = run(args, data)
        code = int(any(s.startswith("BLOCKED:") for s in data.get("issues", lines)))
        if data.get("can_launch") is False or (data.get("strict") and not data["can_close"]):
            code = 1
        if args.dry_run:
            lines = ["Preview - nothing saved", "", *lines]
        result = plain(lines)
    except (OSError, ValueError, KeyError, TypeError, AttributeError, IndexError, OverflowError) as exc:
        if isinstance(exc, json.JSONDecodeError):
            message = f"Fix event.json at line {exc.lineno}, column {exc.colno}: {exc.msg}."
        elif isinstance(exc, KeyError):
            message = f"Check the field {exc} in event.json. See the examples in the command guide."
        elif isinstance(exc, OSError):
            message = f"Check the folder path and file permissions: {exc}."
        elif isinstance(exc, ValueError):
            message = str(exc)
        else:
            message = "Check dates, task names and the show format in event.json against the command guide."
        result, code = ["Could not finish", "! " + message], 2
        data = {"error":message}
    if "--json" in sys.argv[1:]:
        print(json.dumps(dict(code=code, lines=result, **data)))
    else:
        print(terminal(result))
    return code


if __name__ == "__main__":
    sys.exit(main())
