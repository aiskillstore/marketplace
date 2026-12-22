"""Conservative, finite, all-local planning of one shared supply and cash window."""
from handoff import identifier, instant, reference, require, string


def integer(n, low=0, high=10**12):
    require(type(n) is int and low <= n <= high, "integer out of range")
    return n


def collection(rows, maximum=64):
    require(type(rows) is list and len(rows) <= maximum, "expected a bounded list")
    return rows


def ids(items):
    return [identifier(x) for x in collection([] if items is None else items, 32)]


def records(rows):
    out = {}
    for row in collection(rows):
        require(type(row) is dict, "record expected")
        k = identifier(row.get("id"))
        require(k not in out, "duplicate record ID")
        out[k] = row
    return out


def shape(row, allowed):
    require(type(row) is dict and set(row) <= set(allowed.split()), "unknown field; check example")


def graph(nodes):
    """Trace failure upstream even when the same physical source has multiple resellers."""
    data = records(nodes)
    require(data, "need one known link")
    ancestry, gaps = {}, {}
    for k, row in data.items():
        shape(row, "id label upstream evidence substitute")
        string(row.get("label"))
        deps = ids(row.get("upstream", []))
        require(row.get("substitute") != k, "self substitution")
        if row.get("substitute") is not None:
            identifier(row["substitute"])
        if row.get("evidence") is not None:
            string(row["evidence"])
        if row.get("upstream") is None or any(d not in data for d in deps):
            gaps[k] = "上游有未知部分，不能当作独立货源"
        elif not row.get("evidence"):
            gaps[k] = "尚无凭据"
    while len(ancestry) < len(data):
        prior = len(ancestry)
        for k, row in data.items():
            if k in ancestry:
                continue
            ds = row.get("upstream") or []
            if all(d not in data or d in ancestry for d in ds):
                ancestry[k] = {k}.union(*(ancestry.get(d, {d}) for d in ds))
        require(len(ancestry) > prior, "loop in supply map; separate purchase and return flows")
    failure = {}
    for d in sorted(set.union(*ancestry.values())):
        failure[d] = sorted(k for k, path in ancestry.items() if d in path)
    substitutes = {}
    for k, row in data.items():
        alt = row.get("substitute")
        if alt:
            common = ancestry[k].intersection(ancestry.get(alt, set()))
            uncertain = alt not in data or bool((ancestry[k] | ancestry.get(alt, set())) & gaps.keys())
            substitutes[k] = {"backup": alt, "shared": sorted(common),
                              "status": "shared_risk" if common else "unknown" if uncertain else "verify_capacity"}
    return {"gaps": gaps, "failure_impact": failure, "substitutes": substitutes,
            "warning": "只展示已知依赖。两家报价不等于两批货，替代方仍要复核规格、现金、数量和交期。"}


LOT = "id batch item unit qty pack minimum unit_cents fee_cents yield_bps arrival expiry state ref via"
SHIFT = "id crew start end minutes via ref"
JOB = "id priority qty needs shift setup minutes_each freight_cents due split_ok dispatch ref"


def valid_row(row, fields):
    return all(row.get(k) is not None for k in fields.split())


def prepare(doc, outages):
    shape(doc, "format as_of cash_cents reserve_cents committed_cents lots shifts jobs")
    require(doc.get("format") == "supply/1", "expected supply/1")
    now = instant(doc.get("as_of"))
    cash_keys = ("cash_cents", "reserve_cents", "committed_cents")
    for k in cash_keys:
        if doc.get(k) is not None:
            integer(doc[k])
    cash = None if not valid_row(doc, " ".join(cash_keys)) else doc["cash_cents"]-doc["reserve_cents"]-doc["committed_cents"]
    lots, shifts, jobs = (records(doc.get(k, [])) for k in ("lots", "shifts", "jobs"))
    require(jobs, "no jobs yet; start with capture or supply_map")
    exclusions, resources, batches, remaining = {}, set(), {}, {}
    for name, lot in lots.items():
        shape(lot, LOT)
        resources.update(ids(lot.get("via", [])))
        if lot.get("batch") is not None:
            b = reference(lot["batch"])
            batches.setdefault(b, []).append(name)
        if not valid_row(lot, LOT) or not lot["via"]:
            exclusions[name] = "missing_lot_evidence"
            continue
        string(lot["ref"])
        identifier(lot["item"])
        string(lot["unit"])
        for k in ("qty", "pack", "minimum"):
            integer(lot[k], 1, 10**7)
        for k in ("unit_cents", "fee_cents"):
            integer(lot[k], 0, 10**9)
        integer(lot["yield_bps"], 1, 10000)
        if lot["state"] != "confirmed":
            exclusions[name] = "not_confirmed"
        elif instant(lot["expiry"]) <= now:
            exclusions[name] = "expired_quote"
        elif outages.intersection(lot["via"]):
            exclusions[name] = "source_unavailable"
        else:
            instant(lot["arrival"])
    for keys in batches.values():
        if len(keys) > 1:
            for name in keys:
                exclusions[name] = "same_physical_batch_needs_reconciliation"
    windows = {}
    for k, w in shifts.items():
        shape(w, SHIFT)
        resources.update(ids(w.get("via", [])))
        if not valid_row(w, SHIFT) or not w["via"]:
            continue
        string(w["ref"])
        crew = identifier(w["crew"])
        resources.add(crew)
        a, b = instant(w["start"]), instant(w["end"])
        require(a < b, "invalid shift")
        integer(w["minutes"], 0, int((b-a).total_seconds()//60))
        require(all(b <= start or a >= end for start, end in windows.get(crew, [])),
                "same crew in overlapping shifts")
        windows.setdefault(crew, []).append((a, b))
        if a >= now and crew not in outages and not outages.intersection(w["via"]):
            remaining[k] = w["minutes"]
    require(outages <= resources, "outage ID not in supply map")
    for k, j in jobs.items():
        shape(j, JOB+" unit")
        if j.get("unit") is not None:
            string(j["unit"])
        require(j.get("priority") in ("firm", "request", "unknown"), "invalid priority")
        if j.get("qty") is not None:
            integer(j["qty"], 1, 100000)
        for f in ("freight_cents", "minutes_each", "setup"):
            if j.get(f) is not None:
                integer(j[f], 1 if f == "minutes_each" else 0)
        if j.get("split_ok") is not None:
            require(type(j["split_ok"]) is bool, "split consent must be boolean or null")
        if j.get("due") is not None:
            instant(j["due"])
        if j.get("shift") is not None:
            identifier(j["shift"])
        if j.get("ref") is not None:
            string(j["ref"])
        seen = set()
        for need in collection([] if j.get("needs") is None else j["needs"], 16):
            shape(need, "item unit each")
            require(identifier(need.get("item")) not in seen, "combine repeated material first")
            seen.add(need["item"])
            string(need.get("unit"))
            integer(need.get("each"), 1, 10000)
    return now, cash, lots, exclusions, shifts, remaining, jobs, sorted(resources)


def usable(lot, ordered):
    return ordered * lot["yield_bps"] // 10000


def choices(lot, used, wanted):
    """Enumerate legal batches including leftover paid stock. No per-unit rounding up."""
    ordered, consumed = used
    pack = lot["pack"]
    minimum = 1 if ordered else (lot["minimum"] + pack-1)//pack
    maximum = (lot["qty"] - ordered)//pack
    previous = usable(lot, ordered) - consumed
    yield min(previous, wanted), 0, 0
    if previous >= wanted:
        return
    for steps in range(minimum, maximum+1):
        extra = steps * pack
        good = usable(lot, ordered+extra) - consumed
        if good > previous:
            cost = extra*lot["unit_cents"] + (0 if ordered else lot["fee_cents"])
            yield min(good, wanted), cost, extra
            previous = good
        if good >= wanted:
            break


def material(keys, wanted, lots, usage, budget):
    """Minimum cost for this item and job only. Fail closed on unbounded search."""
    states = {0: (0, 0, [])}
    for k in keys:
        lot = lots[k]
        upper = min((lot["qty"]-usage[k][0])//lot["pack"]+1,
                    2+(wanted*10000 + lot["yield_bps"]-1)//lot["yield_bps"]//lot["pack"])
        budget[0] -= upper + len(states)*min(upper, wanted+1)
        require(budget[0] >= 0, "planning limit exceeded; split the horizon or use larger units")
        options = list(choices(lot, usage[k], wanted))
        updated = {}
        for n, (cost, units, lines) in states.items():
            for good, pay, extra in options:
                take = min(good, wanted-n)
                target = n+take
                score = (cost+pay, units+extra)
                if target not in updated or score < updated[target][:2]:
                    new = [{"lot": k, "order": extra, "use": take, "cost_cents": pay, "ref": lot["ref"]}] if take or extra else []
                    updated[target] = (*score, lines+new)
        states = updated
    return states.get(wanted)


def assess(doc, unavailable=None):
    outages = set(ids([] if unavailable is None else unavailable))
    now, cash, lots, exclusions, shifts, remaining, jobs, resources = prepare(doc, outages)
    usage = {k: (0, 0) for k in lots}
    results, priority_hold, budget = [], None, [3000000]
    starting = cash
    order = sorted(jobs, key=lambda k: ({"unknown":0, "firm":1, "request":2}[jobs[k]["priority"]],
                                         instant(jobs[k]["due"]) if jobs[k].get("due") else now, k))
    for key in order:
        job = jobs[key]
        qty = job.get("qty")
        result = {"id": key, "priority": job["priority"], "asked": qty, "planned": 0,
                  "feasible": None, "issues": [], "materials": [], "outlay_cents": 0}
        results.append(result)
        issues = result["issues"]
        slot = job.get("shift")
        if priority_hold:
            issues.append("prior_obligation_unresolved:"+priority_hold)
        if job["priority"] == "unknown" or job.get("dispatch") != "clear":
            issues.append("confirm_obligation_or_dispatch")
        if not valid_row(job, JOB.replace("split_ok", "")) or not job.get("needs"):
            issues.append("incomplete_job")
        if cash is None or cash < 0:
            issues.append("unknown_or_overdrawn_cash")
        if slot not in remaining:
            issues.append("unverified_or_unavailable_shift")
        elif job.get("due") and instant(shifts[slot]["end"]) > instant(job["due"]):
            issues.append("shift_ends_too_late")
        if issues:
            if job["priority"] != "request" and not priority_hold:
                priority_hold = key
            continue
        start = instant(shifts[slot]["start"])
        supply = []
        for need in job["needs"]:
            item = need["item"]
            eligible = []
            rejected = {}
            for k, lot in lots.items():
                if lot.get("item") != item:
                    continue
                if k in exclusions:
                    rejected[k] = exclusions[k]
                elif lot["unit"] != need["unit"]:
                    rejected[k] = "unit_mismatch"
                elif instant(lot["arrival"]) > start:
                    rejected[k] = "misses_cutoff"
                else:
                    eligible.append(k)
            result["materials"].append({"item": item, "excluded": rejected, "candidates": eligible})
            supply.append((need, sorted(eligible)))
        time_limit = max(0, (remaining[slot]-job["setup"])//job["minutes_each"])
        if time_limit < qty:
            issues.append("capacity")
        def quote(n):
            if not n:
                return 0, [], []
            total, lines, missing = job["freight_cents"], [], []
            for need, eligible in supply:
                alloc = material(eligible, n*need["each"], lots, usage, budget)
                if alloc is None:
                    missing.append(need["item"])
                else:
                    total += alloc[0]
                    lines += alloc[2]
            return total, lines, missing
        total, _, missing = quote(qty)
        issues.extend("material:"+x for x in missing)
        if total > cash:
            issues.append("cash")
            result["cash_gap_at_least_cents"] = total-cash
        lo, hi = 0, min(qty, time_limit)
        while lo < hi:
            mid = (lo+hi+1)//2
            amount, _, absent = quote(mid)
            if absent or amount > cash:
                hi = mid-1
            else:
                lo = mid
        result["feasible"] = lo
        if lo < qty and job["priority"] == "firm":
            priority_hold = key
        if lo < qty and job.get("split_ok") is not True:
            issues.append("no_split_agreement")
            continue
        if lo:
            total, lines, missing = quote(lo)
            require(not missing and total <= cash, "planning verification failed")
            for line in lines:
                k = line["lot"]
                bought, applied = usage[k]
                usage[k] = bought+line["order"], applied+line["use"]
                require(usage[k][0] <= lots[k]["qty"] and usable(lots[k], usage[k][0]) >= usage[k][1],
                        "allocation verification failed")
            remaining[slot] -= job["setup"] + lo*job["minutes_each"]
            cash -= total
            result.update(planned=lo, outlay_cents=total, allocation=lines)
    return {"mode": "what_if_only", "authorized": False, "as_of": doc["as_of"],
            "cash_before_cents": starting, "cash_after_cents": cash, "minutes_left": remaining,
            "jobs": results, "excluded_lots": exclusions, "first_blocked_commitment": priority_hold,
            "dependencies": resources, "unavailable": sorted(outages),
            "warning": "只按已给的增量和时间窗测算。已承诺优先，逐单分配，不保证全局最优。不下单、不转款、不承诺。"}


def stress(doc):
    normal = assess(doc)
    resources = normal["dependencies"]
    require(len(resources) <= 32, "choose targeted outages for more than 32 resources")
    rows = []
    for resource in resources:
        affected = assess(doc, [resource])
        losses = [{"job": b["id"], "before": a["planned"], "after": b["planned"], "issues": b["issues"]}
                  for a, b in zip(normal["jobs"], affected["jobs"]) if b["planned"] < a["planned"]]
        rows.append({"outage": resource, "losses": losses, "blocked_firm": affected["first_blocked_commitment"]})
    return {"baseline": normal, "single_failures": rows,
            "limit": "每次停一个已知依赖，不代表其他环节可靠。组合故障用 supply_plan 的 unavailable。"}
