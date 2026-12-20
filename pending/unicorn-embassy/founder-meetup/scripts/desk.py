"""Read private planning files. Never contact services or modify the inputs."""
import csv
import json
from collections import Counter, defaultdict
from pathlib import Path

from plan import ROOT, parse_date
from show import minutes

PLACES = "id,level,posting_rules,site_timing,name,url,country,city,region,type,audience,free_submission,suggested_days_before,who_can_submit,how_to_submit,watch_out_for,link_checked"


def read(path, required):
    with path.open(encoding="utf-8-sig", newline="") as stream:
        reader = csv.DictReader(stream)
        if not reader.fieldnames or set(required.split(",")) - set(reader.fieldnames):
            raise ValueError("Required CSV headers: " + required)
        if len(set(reader.fieldnames)) != len(reader.fieldnames):
            raise ValueError("Remove duplicate column names.")
        try:
            for row in reader:
                if None in row or None in row.values():
                    raise ValueError(f"Check CSV columns at line {reader.line_num}.")
                yield {k:v.strip() for k,v in row.items()}
        except csv.Error as exc:
            raise ValueError(str(exc)) from exc


def places(a, data):
    """Find listing opportunities in a local directory"""
    if not a.file.is_file():
        raise ValueError("No local directory. Add data/event-places.csv or use --file FILE. Headers: " + PLACES)
    rows = list(read(a.file, PLACES))
    city = (a.city or "").strip().casefold()
    country = (a.country or "").strip().casefold()
    countries = {country} if country else {r["country"].casefold() for r in rows
                                           if r["city"].casefold() == city}
    groups = {"Local": [], "National": [], "Global": []}
    for row in rows:
        nation, place = row["country"].casefold(), row["city"].casefold()
        if nation == "global":
            if country and not city and country != "global":
                continue
            scope = "Global"
        elif (country or city) and nation not in countries:
            continue
        elif place == "all":
            scope = "National"
        elif city and place != city:
            continue
        else:
            scope = "Local"
        if a.kind and a.kind.casefold() not in row["type"].casefold():
            continue
        if a.audience and a.audience.casefold() not in row["audience"].casefold():
            continue
        if a.free and a.free.casefold() != row["free_submission"].casefold():
            continue
        language = row.get("language") or "unknown"
        if a.language and a.language.casefold() not in language.casefold():
            continue
        groups[scope].append(dict(row, scope=scope, language=language))
    data["places"] = [row for group in groups.values() for row in group]
    lines = [f"{len(data['places'])} places. Recheck rules and dates before asking.",
             "Language unknown unless listed. Suggested days are planning advice, not a deadline."]
    for scope, group in groups.items():
        lines.append(f"{scope} ({len(group)})")
        for r in group:
            lines.append("{name} ({city}, {country}) {url} | free: {free_submission} | language: {language} | "
                         "{who_can_submit}: {how_to_submit} | site timing: {site_timing} | "
                         "suggested days before: {suggested_days_before} | {watch_out_for} | "
                         "link checked {link_checked}".format(**r))
    return lines


def floor(a, data):
    """Calculate direct costs, optional extras and peak cash gap from JSON"""
    d = json.loads(a.file.read_text(encoding="utf-8"))
    def money(v):
        if type(v) is not int or v < 0:
            raise ValueError("Use non-negative whole minor units in one currency.")
        return v
    net = sum(money(money(cost)-money(saved)) for cost,saved in d["bills"])
    minimum = net + sum(money(d.get(k,0)) for k in ("work","reserve","blocked"))
    ask = minimum + money(d.get("margin",0))
    balance, gap, at = money(d["cash"]), 0, None
    days = defaultdict(lambda: [0,0])
    for day, outgoing, cleared in d["days"]:
        parse_date(day)
        days[day][0] += money(outgoing)
        days[day][1] += money(cleared)
    if not days:
        raise ValueError("Supply at least one cash date, even for zero outflow.")
    for day,(outgoing,cleared) in sorted(days.items()):
        balance -= outgoing
        if -balance > gap:
            gap, at = -balance, day
        balance += cleared
    hold = gap > money(d["riskLimit"])
    data.update(floor=minimum, ask=ask, gap=gap, at=at, hold=hold)
    return [f"Floor: {minimum}. Ask: {ask}. Peak cash gap: {gap} on {at or 'no day'} (minor units).",
            "BLOCKED: Cash gap exceeds limit. Change payment dates or scope." if hold else "Within cash limit."]


def distribution(a, data):
    """Separate discovery, requests, live placements and measured registrations"""
    states = ("found","asked","live","registrations")
    counts, seen, lines = Counter(), set(), []
    total = 0
    for r in read(a.file,"channel,audience,owner,status,source,asked_on,proof,registrations,check_on"):
        key, state = r["source"], r["status"]
        if not key or key in seen or state not in (*states,"closed"):
            raise ValueError("Use unique source tags and found, asked, live, registrations or closed.")
        seen.add(key)
        if state == "closed":
            if not r["proof"]:
                raise ValueError("Give a reason for closing " + key)
            counts[state] += 1
            continue
        if not all(r[k] for k in ("channel","owner","audience","check_on")):
            raise ValueError("Add channel, owner, audience and check_on for " + key)
        if state != "found":
            parse_date(r["asked_on"])
        if state in ("live","registrations") and not r["proof"]:
            raise ValueError("Add publication proof for " + key)
        if state == "registrations":
            if not r["registrations"].isdecimal():
                raise ValueError("Use an observed count, including zero, for " + key)
            total += int(r["registrations"])
        elif r["registrations"]:
            raise ValueError("Use registrations state for measured results.")
        counts[state] += 1
        lines.append(f"{parse_date(r['check_on'])} {r['owner']} / {key}: {state} - " +
                     dict(found="check fit and ask",asked="check if live",live="measure sign-ups",
                          registrations="check overlap and audience fit")[state])
    observed = total if counts["registrations"] else None
    data.update(counts=dict(counts), attributed=observed)
    amount = observed if observed is not None else "unknown"
    return ["Current states: " + ", ".join(f"{k} {counts[k]}" for k in (*states,"closed")),
            f"Attributed registrations: {amount} (check overlap before treating as unique).", *sorted(lines)]


def tracks(a, data):
    """Check parallel rooms for overflow, timetable and crew conflicts"""
    if a.capacity < 1 or a.transfer < 0:
        raise ValueError("Enter positive venue capacity and non-negative transfer minutes.")
    slots, lines = [], []
    for r in read(a.file,"room,session,start,end,seats,booked,crew"):
        start,end = minutes(r["start"]),minutes(r["end"])
        seats, booked = int(r["seats"]),int(r["booked"])
        crew = [x.strip() for x in r["crew"].split(";")]
        if not all([r["room"],r["session"],*crew]) or start>=end or seats<1 or booked<0:
            raise ValueError("Check session, room, crew IDs, times and seats.")
        if len(set(crew)) != len(crew) or booked>seats:
            lines.append("BLOCKED: Check crew or room capacity: " + r["session"])
        for prev,begin,finish,people in slots:
            same = r["room"]==prev["room"]
            gap = max(start-finish,begin-end)
            if (same and gap<0) or (set(crew)&people and gap<(0 if same else a.transfer)):
                lines.append(f"BLOCKED: Check room or crew transfer: {prev['session']} / {r['session']}")
        slots.append((r,start,end,set(crew)))
    if not slots:
        raise ValueError("Add a session for each room.")
    peak = max(sum(int(r["booked"]) for r,b,e,_ in slots if b<=tick<e) for _,tick,_,_ in slots)
    if peak>a.capacity:
        lines.append("BLOCKED: Simultaneous bookings exceed the venue limit.")
    data.update(peak=peak,sessions=len(slots))
    return [f"{len(slots)} sessions. Peak simultaneous bookings: {peak}/{a.capacity}.", *lines]


TOOLS = {fn.__name__:fn for fn in (floor, places, distribution, tracks)}


def tool_args(p, name):
    if name == "places":
        directory = ROOT/"data/event-places.csv"
        if not directory.exists() and ROOT.parent.name == "skills" and (ROOT.parents[1]/"tools/build_release.py").is_file():
            directory = ROOT.parents[1]/"data/event-places.csv"
        p.add_argument("--file", type=Path, default=directory)
        for k in ("city","country","audience","kind","language","free"):
            p.add_argument("--"+k)
        return
    p.add_argument("file", type=Path)
    if name == "tracks":
        p.add_argument("--capacity", required=True, type=int)
        p.add_argument("--transfer", type=int, default=10)
