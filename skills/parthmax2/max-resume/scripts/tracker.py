#!/usr/bin/env python3
"""Track job applications in a CSV file.

Usage:
  python tracker.py add  --company Acme --role "AI Engineer" [--link URL] [--resume PATH] [--status prepared] [--follow-up-days 7] [--notes "..."] [--file tracker.csv]
  python tracker.py update --company Acme [--role "AI Engineer"] --status interview [--notes "..."] [--file tracker.csv]
  python tracker.py list [--status applied] [--file tracker.csv]
  python tracker.py due  [--file tracker.csv]      # follow-ups due today or earlier

Statuses: prepared, applied, screening, interview, offer, rejected, withdrawn, ghosted
Dates are ISO (YYYY-MM-DD). The file is plain CSV so it opens in any spreadsheet app.
"""
import argparse, csv, sys
from datetime import date, timedelta
from pathlib import Path

FIELDS = ["company", "role", "link", "resume", "status", "applied_on", "follow_up_on", "last_update", "notes"]
STATUSES = ["prepared", "applied", "screening", "interview", "offer", "rejected", "withdrawn", "ghosted"]
OPEN = {"prepared", "applied", "screening", "interview"}

try:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
except Exception:
    pass


def load(path: Path):
    if not path.exists():
        return []
    with path.open(newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def save(path: Path, rows):
    with path.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=FIELDS)
        w.writeheader()
        for r in rows:
            w.writerow({k: r.get(k, "") for k in FIELDS})


def match(rows, company, role=None):
    hits = [r for r in rows if r["company"].lower() == company.lower() and (not role or r["role"].lower() == role.lower())]
    if not hits:
        sys.exit(f"no application found for {company} {role or ''}".strip())
    if len(hits) > 1:
        sys.exit(f"{len(hits)} applications at {company}; pass --role to choose: " + "; ".join(r["role"] for r in hits))
    return hits[0]


def show(rows):
    if not rows:
        print("(none)")
        return
    w = {k: max(len(k), *(len(r.get(k, "")) for r in rows)) for k in ["company", "role", "status", "applied_on", "follow_up_on"]}
    head = "  ".join(k.ljust(min(w[k], 28)) for k in w)
    print(head)
    print("-" * len(head))
    for r in rows:
        print("  ".join(r.get(k, "")[:28].ljust(min(w[k], 28)) for k in w))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["add", "update", "list", "due"])
    ap.add_argument("--file", default="tracker.csv")
    ap.add_argument("--company")
    ap.add_argument("--role")
    ap.add_argument("--link", default="")
    ap.add_argument("--resume", default="")
    ap.add_argument("--status")
    ap.add_argument("--notes")
    ap.add_argument("--follow-up-days", type=int, default=7)
    a = ap.parse_args()
    path = Path(a.file)
    rows = load(path)
    today = date.today().isoformat()

    if a.status and a.status not in STATUSES:
        sys.exit(f"unknown status {a.status!r}; use one of: {', '.join(STATUSES)}")

    if a.cmd == "add":
        if not (a.company and a.role):
            sys.exit("add needs --company and --role")
        status = a.status or "prepared"
        row = {"company": a.company, "role": a.role, "link": a.link, "resume": a.resume, "status": status,
               "applied_on": today if status == "applied" else "",
               "follow_up_on": (date.today() + timedelta(days=a.follow_up_days)).isoformat() if status == "applied" else "",
               "last_update": today, "notes": a.notes or ""}
        rows.append(row)
        save(path, rows)
        print(f"added: {a.company} / {a.role} [{status}]")
    elif a.cmd == "update":
        if not (a.company and a.status):
            sys.exit("update needs --company and --status")
        r = match(rows, a.company, a.role)
        r["status"] = a.status
        r["last_update"] = today
        if a.status == "applied" and not r.get("applied_on"):
            r["applied_on"] = today
            r["follow_up_on"] = (date.today() + timedelta(days=a.follow_up_days)).isoformat()
        if a.status not in OPEN:
            r["follow_up_on"] = ""
        if a.notes:
            r["notes"] = (r.get("notes", "") + " | " if r.get("notes") else "") + f"{today}: {a.notes}"
        save(path, rows)
        print(f"updated: {r['company']} / {r['role']} -> {a.status}")
    elif a.cmd == "list":
        show([r for r in rows if not a.status or r["status"] == a.status])
    elif a.cmd == "due":
        show([r for r in rows if r["status"] in OPEN and r.get("follow_up_on") and r["follow_up_on"] <= today])


if __name__ == "__main__":
    main()
