"""Can the remaining humans cover fixed appointment windows, including travel buffers?"""
from datetime import timedelta
from handoff import require, identifier, instant, string
from supply import records, shape, integer, ids

LIMIT = 60_000


def coverage(doc, unavailable=None):
    shape(doc, "people appointments")
    people, work = records(doc.get("people")), records(doc.get("appointments"))
    require(people and work and len(people) <= 12 and len(work) <= 32, "use 1–12 people and 1–32 appointments")
    away = set(ids(unavailable))
    require(away <= people.keys(), "use known people IDs only")
    available, waiting, reasons = {}, [], {}
    for k, p in people.items():
        shape(p, "id start end confirmed ref")
        require(p.get("confirmed") is None or type(p["confirmed"]) is bool, "invalid confirmation")
        if k in away or not p.get("confirmed") or not p.get("ref") or not p.get("start") or not p.get("end"):
            waiting.append(k)
            continue
        string(p["ref"])
        a, b = instant(p["start"]), instant(p["end"])
        require(a < b, "invalid availability")
        available[k] = (a, b)
    span, eligible = {}, {}
    for k, w in work.items():
        shape(w, "id label mode start end before after eligible ref")
        string(w.get("label"))
        require(w.get("mode") in ("onsite","approval","review"), "expected one human activity")
        pool = set(ids(w.get("eligible")))
        require(pool <= people.keys(), "unknown person in appointment")
        if any(w.get(n) is None for n in ("start","end","before","after","eligible","ref")):
            reasons[k] = "时间、路途、资格或出处未核"
            continue
        string(w["ref"])
        a, b = instant(w["start"]), instant(w["end"])
        require(a < b, "appointment must have positive length")
        before = integer(w["before"], 0, 1440)
        after = integer(w["after"], 0, 1440)
        require(a.year > 1 and b.year < 9999, "date outside planning window")
        a -= timedelta(minutes=before)
        b += timedelta(minutes=after)
        span[k] = (a, b)
        eligible[k] = sorted(p for p in pool if p in available and available[p][0] <= a and b <= available[p][1])
        if not eligible[k]:
            reasons[k] = "没有已确认、有资格且含路途时间能到场的人"
    overlap = {k: [j for j,(x,y) in span.items() if k != j and max(a,x) < min(b,y)]
               for k,(a,b) in span.items()}
    pairs = [[k,j] for k in sorted(overlap) for j in overlap[k] if k < j and
             len(set(eligible[k]+eligible[j])) == 1 and eligible[k] and eligible[j]]
    out = {"not_counted": sorted(waiting), "gaps": reasons, "eligible": eligible,
           "direct_clashes": pairs, "possible_assignment": None, "authorization": False,
           "limit": "每项由一名已核实的人全程负责。只排所列固定时间。资格、路途和遗漏事项由人复查。"}
    if reasons or pairs:
        out["status"] = "uncovered"
        return out
    count = 0
    assigned = {}

    def solve():
        nonlocal count
        count += 1
        if count > LIMIT:
            return None
        if len(assigned) == len(work):
            return True
        # Search the most constrained item first. Do not assume a backup is free.
        open_slots = {k:[p for p in eligible[k] if all(assigned.get(j) != p for j in overlap[k])]
                      for k in work if k not in assigned}
        task = min(open_slots, key=lambda k:(len(open_slots[k]), -len(overlap[k]), k))
        for person in open_slots[task]:
            assigned[task] = person
            found = solve()
            if found is not False:
                return found
            del assigned[task]
        return False

    result = solve()
    out["status"] = "review_only" if result else "uncovered" if result is False else "search_limit"
    if result:
        out["possible_assignment"] = assigned
    return out


def stress(doc):
    base = coverage(doc)
    rows = []
    for k in sorted(records(doc["people"])):
        if k not in base["not_counted"]:
            r = coverage(doc,[k])
            rows.append({"absent": k, "status": r["status"], "gaps": r["gaps"], "clashes": r["direct_clashes"]})
    return {"baseline": base, "single_absences": rows, "authorization": False}
