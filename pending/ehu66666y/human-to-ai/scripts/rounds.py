"""Join the case file, physical dependencies, capacity and cash by explicit references."""
from copy import deepcopy

import frontdesk
import handoff
import reconcile
import supply
from handoff import instant, require


def review(snapshot, chain, nodes, cash, committed_ids, outlay_ids, unavailable=None):
    state = handoff.check(snapshot)
    point = instant(state["as_of"])
    require(instant(chain.get("as_of")) == point and reconcile.day(cash.get("day")) == point.date(),
            "align snapshot, planning cutoff and opening day")
    graph = supply.graph(nodes)
    # Add all known upstream links. A name with missing provenance cannot carry a firm order.
    scenario = deepcopy(chain)
    uncertain = set()
    for group in ("lots", "shifts"):
        for row in supply.records(scenario.get(group, [])).values():
            route = set(supply.ids(row.get("via")))
            if group == "shifts" and row.get("crew"):
                route.add(handoff.identifier(row["crew"]))
            path = {p for p, children in graph["failure_impact"].items() if route.intersection(children)}
            if not row.get("via") or route - path or path.intersection(graph["gaps"]):
                uncertain.add(row["id"])
                row["via"] = []
            else:
                row["via"] = sorted(path)
    notes, stops = [], []

    def stop(reason, key=None):
        stops.append({"check": reason, "id": key})

    cases = state["cases"]
    jobs = supply.records(scenario.get("jobs"))
    for key, c in cases.items():
        if c["not_yet_evidenced"] and key not in jobs:
            stop("unreviewed_case", key)
    paused = {e["case"] for e in state["holds"].values()}
    paused.update(e["case"] for e in state["active_clues"].values() if e["level"] == "disputed")
    paused.update(t["case"] for t in state["tasks"].values() if t["state"] == "uncertain")
    for key, job in jobs.items():
        case = cases.get(key)
        if key in paused:
            job["dispatch"] = "blocked"
            stop("hold_dispute_or_unknown_action", key)
        if case:
            if job.get("priority") != "firm":
                job["priority"] = "unknown"
                stop("mismatched_commitment", key)
            if job.get("qty") != case["not_yet_evidenced"] or job.get("unit") != case["unit"]:
                job["dispatch"] = "blocked"
                stop("quantity_or_unit_mismatch", key)
            # Missing signatures do not prove work remains. Require a distinct human check.
            checked = case.get("dispatch_check")
            if (not checked or case["dispatch_needs_refresh"] or checked["status"] != "pending" or
                    checked["pending_qty"] != job.get("qty")):
                job["dispatch"] = "unknown"
                stop("independent_dispatch_check_needed", key)
            else:
                notes.append({"id": key, "check_dispatch_text_manually": checked["text"], "ref": checked["ref"]})
        elif key not in state["matters"] or job.get("priority") != "request":
            job["priority"] = "unknown"
            stop("link_job_to_case_or_request", key)
    plan = supply.assess(scenario, unavailable)
    if plan["first_blocked_commitment"]:
        stop("prior_obligation_at_risk", plan["first_blocked_commitment"])
    calendar = reconcile.runway(cash)
    if chain.get("cash_cents") != cash.get("opening_cents") or chain.get("reserve_cents") != cash.get("floor_cents"):
        stop("opening_or_floor_mismatch")
    lines = supply.records(cash.get("entries"))
    all_ids = supply.ids(committed_ids)+supply.ids(outlay_ids)
    require(len(set(all_ids)) == len(all_ids), "cash line reused across obligations")
    require(type(committed_ids) is list and type(outlay_ids) is list, "use explicit arrays of cash IDs")
    for keys, expected, code in (
        (committed_ids, chain.get("committed_cents"), "unreconciled_commitments"),
        (outlay_ids, sum(j["outlay_cents"] for j in plan["jobs"]), "unreconciled_plan_outlay"),
    ):
        if any(k not in lines or lines[k].get("kind") != "out" or lines[k].get("status") not in ("due","possible")
               or lines[k].get("cents") is None or lines[k].get("day") != cash["day"] for k in keys):
            stop(code)
        elif sum(lines[k]["cents"] for k in keys) != expected:
            stop(code)
    unmatched = {handoff.reference(p["ref"]) for p in state["payments"].values() if p["unmatched_cents"]}
    for k, row in lines.items():
        if row.get("kind") == "in" and row.get("status") in ("due", "included") and row.get("ref"):
            if handoff.reference(row["ref"]) in unmatched:
                stop("unassigned_cash_counted", k)
        if row.get("kind") == "out" and row.get("day") == cash["day"] and row.get("status") in ("due","possible"):
            if k not in all_ids:
                stop("same_day_outlay_not_reserved", k)
    if calendar["blocked_by"]:
        stop("cash_schedule_incomplete")
    for name, row in calendar.get("scenarios", {}).items():
        if row["first_breach"]:
            stop("cash_floor_at_risk", name)
    return {"as_of": state["as_of"], "revision": state["revision"], "stops": stops,
            "decision": "pause_and_check" if stops else "human_review_only",
            "agenda": frontdesk.desk(snapshot), "excluded_unknown_paths": sorted(uncertain),
            "substitutes": graph["substitutes"], "unassigned_count": len(unmatched),
            "manual_checks": notes, "plan": plan, "cash": calendar, "authorization": False,
            "limit": "必须核实原文、未发运量、可用余额和现金支出对应行。多个输入无法证明盘点完整。"}
