"""Plain text first. Add marks and colour only at the terminal."""
import os
import sys
from plan import pretty, title, FINISHED


def heading(event):
    facts = event["facts"]
    return " - ".join(filter(None, (event["city"], pretty(facts["date"]), facts["venue"])))


def agenda(mode, rows, today, event):
    if mode == "today":
        lines = [f"Today - {pretty(today)}", "  " + heading(event)]
        for waiting, label in [(False, "Do today"), (True, "Waiting for a reply")]:
            group = [r for r in rows if r["waiting"] == waiting]
            lines += ["", label]
            if not group:
                lines.append("  No replies due." if waiting else "  Nothing due today.")
                continue
            for row in group:
                late = " - overdue since " + pretty(row["due"]) if row["overdue"] else ""
                if waiting and row["status"] == "Waiting for approval":
                    late = " - needs approval" + late
                lines.append(f"{'!' if waiting or late else '[ ]'} {row['title']} ({row['owner']}){late}")
                lines.append("    " + (row["note"] if waiting and row["note"] else row["action"]))
                if not waiting and row["note"]:
                    lines.append("    " + row["note"])
        return lines
    label = {"next":"Next step", "status":"Event plan", "after":"After the meetup"}[mode]
    lines = [label + " - " + heading(event)]
    if not rows:
        if mode == "next" and any(t["status"] not in FINISHED for t in event["tasks"].values()):
            return lines + ["  No task is ready. Run status to check replies and dates."]
        return lines + ["OK: All tasks in this list are complete or marked as not needed."]
    if mode == "after" and any(r["id"] == "day" and not r["blocked_by"] for r in rows):
        lines.append("  First, save the team notes and any optional count. Mark \"Event night\" done.")
    width = max(len(row["title"]) for row in rows)
    group = None
    for row in rows:
        if mode in ("status", "after"):
            due = row["due"]
            date = event["facts"]["date"]
            section = ("No date yet" if not due or not date else "Before the meetup" if due < date
                       else "On the day" if due == date else "Follow-up")
            if section != group:
                lines += ["", section]
                group = section
        finished = row["status"] in FINISHED
        mark = "OK:" if finished else "!" if row["overdue"] or row["waiting"] else "[ ]"
        status = row["status"]
        if row["blocked_by"] and not finished:
            status = "After: " + ", ".join(map(title, row["blocked_by"]))
        due = pretty(row["due"])
        if row["overdue"]:
            status += " (overdue)"
        lines.append(f"{mark:<3} {due:<10}  {row['title']:<{width}}  {row['owner']:<10}  {status}".rstrip())
        if mode != "status":
            lines.append("    " + row["action"])
        if row["note"]:
            lines.append("    " + row["note"])
    return lines


def checks(lines, success):
    if not lines:
        return ["OK: " + success]
    out = []
    for prefix, label in [("BLOCKED: ", "Fix first"), ("NOT CHECKED: ", "Check by hand"),
                          ("REVIEW: ", "Still open")]:
        items = [s.removeprefix(prefix) for s in lines if s.startswith(prefix)]
        if items:
            out.extend(["", label, *["! " + s for s in items]])
    return out


def plain(lines):
    return [s.replace("BLOCKED: ", "! ", 1) if s.startswith("BLOCKED: ") else
            s.replace("REVIEW: ", "! ", 1) if s.startswith("REVIEW: ") else s.rstrip() for s in lines]


def terminal(lines):
    if not sys.stdout.isatty() or os.environ.get("TERM") in ("dumb", ""):
        return "\n".join(lines)
    color = "NO_COLOR" not in os.environ and bool(os.environ.get("TERM"))
    utf = sys.stdout.encoding.lower().replace("-", "") == "utf8"
    result = []
    for i, line in enumerate(lines):
        style = "1" if i == 0 or (i and not lines[i-1]) else ""
        for prefix, symbol, tint in [("OK:", "✓  ", "32"), ("[ ]", "☐  ", "36"), ("!", "!", "33")]:
            if line.startswith(prefix):
                if utf:
                    line = symbol + line[len(prefix):]
                style = tint
                break
        result.append(f"\033[{style}m{line}\033[0m" if style and color else line)
    return "\n".join(result)
