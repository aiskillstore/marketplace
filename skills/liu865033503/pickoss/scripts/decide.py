#!/usr/bin/env python3
"""Validate a four-way implementation decision against a local PickOSS search packet."""

import argparse
import json
from pathlib import Path

import review

ROUTES = ("reuse", "integrate", "adapt", "build")
TRADEOFFS = ("platform", "privacy", "license", "maturity", "cost", "effort", "maintenance", "risk")


def require(ok, message):
    if not ok:
        raise ValueError(message)


def text(value):
    return isinstance(value, str) and bool(value.strip())


def vector(values, labels, name):
    require(isinstance(values, list) and len(values) == len(labels), f"align {name} with {labels}")
    return zip(labels, values)


def validate_packet(packet):
    require(
        packet.get("schema") in (1, 2) and packet.get("snapshot") == review.fingerprint(packet),
        "changed or invalid packet",
    )
    require(packet["status"] in ("ok", "partial", "failed"), "invalid search status")
    must = packet["must"]
    prefs = packet.get("preferences", [])
    require(isinstance(must, list) and must and all(map(text, must)), "missing requirements")
    require(
        isinstance(prefs, list) and bool(prefs) == (packet["schema"] == 2),
        "preference schema mismatch",
    )
    require(len(set(must)) == len(must), "duplicate requirements")
    require(type(packet["minimum"]) is int and packet["minimum"] >= 0, "invalid star floor")
    names = [r["repo"].lower() for r in packet["candidates"]]
    require(len(set(names)) == len(names), "duplicate repository in packet")


def template(packet):
    validate_packet(packet)
    return dict(
        snapshot=packet["snapshot"],
        inventory="",
        choice=None,
        rationale="",
        next_check="",
        routes={key: dict(status="unknown", why="") for key in ROUTES},
    )


def component(part, packet, candidates, integration):
    name = part["repo"]
    require(
        not set(part)
        - {"repo", "role", "proof", "interface", "license_url", "license_check", "spdx"},
        f"{name}: unexpected component field",
    )
    require(name in candidates, f"{name}: no such repository in this packet")
    c = candidates[name]
    blocked = review.eligible(c, packet["minimum"])
    require(not blocked, f"{name}: {blocked}")
    require(text(part.get("role")), f"{name}: describe what this component provides")
    out = dict(repo=name, url=c["url"], role=part["role"], license=c["license"])
    review.check_license(c, part, out)
    out["evidence"] = [
        review.reference(c, label, ref)
        for label, ref in vector(part["proof"], packet["must"], "component proof")
        if ref is not None
    ]
    require(out["evidence"], f"{name}: no verified contribution")
    if integration:
        out["interface"] = review.reference(c, "interface", part.get("interface"))
    return out


def assess(name, route, packet, candidates):
    status = route["status"]
    require(
        status in ("viable", "blocked", "unknown") and text(route.get("why")),
        f"{name}: give status and reason",
    )
    result = dict(status=status, why=route["why"])
    if status != "viable":
        require(not set(route) - {"status", "why", "basis"}, f"{name}: put unverified leads in why")
        if status == "blocked":
            require(text(route.get("basis")), f"{name}: cite the conflict or use unknown")
            result["basis"] = route["basis"]
        return result

    allowed = {"status", "why", "parts", "preference_proof", *TRADEOFFS}
    if name == "integrate":
        allowed.add("handoff")
    if name in ("build", "adapt"):
        allowed.update(("design", "work"))
    if name == "adapt":
        allowed.add("extension")
    require(not set(route) - allowed, f"{name}: unexpected route field")
    for key in TRADEOFFS:
        require(text(route.get(key)), f"{name}: missing {key}")
        result[key] = route[key]
    parts = route.get("parts", [])
    require(isinstance(parts, list), f"{name}: provide a list of components")
    repos = [p["repo"].lower() for p in parts]
    require(len(set(repos)) == len(parts), f"{name}: duplicate component")
    if name == "integrate":
        require(len(parts) >= 2 and text(route.get("handoff")), "explain the component handoff")
        result["handoff"] = route["handoff"]
    else:
        require(len(parts) == (0 if name == "build" else 1), f"{name}: wrong component count")
    result["parts"] = [component(p, packet, candidates, name == "integrate") for p in parts]
    if name == "adapt":
        base = candidates[parts[0]["repo"]]
        result["extension"] = review.reference(base, "extension", route.get("extension"))
    must = packet["must"]
    covered = {r["must"] for part in result["parts"] for r in part["evidence"]}
    result["verified"] = [m for m in must if m in covered]
    remaining = [m for m in must if m not in covered]
    result["planned"] = []
    if name in ("build", "adapt"):
        require(remaining and text(route.get("work")), f"{name}: specify the gap and proposed work")
        result["work"] = route["work"]
        sources = route.get("design", {})
        require(
            isinstance(sources, dict) and set(sources) == set(remaining),
            f"{name}: document feasibility for each missing requirement {remaining}",
        )
        for m in remaining:
            require(review.url(sources[m]), f"{m}: need a verified HTTPS design source")
            result["planned"].append(dict(must=m, url=sources[m]))
    else:
        require(not remaining, f"{name}: unmet requirements {remaining}")
    result["preferences"] = []
    for label, link in vector(
        route.get("preference_proof", []), packet.get("preferences", []), "preference proof"
    ):
        require(link is None or review.url(link), f"{name}: invalid preference source")
        result["preferences"].append(dict(preference=label, url=link, verified=link is not None))
    return result


def decide(packet, plan):
    """The reviewer makes the judgment. Enforce coverage and preserve uncertainty."""
    validate_packet(packet)
    require(plan["snapshot"] == packet["snapshot"], "wrong snapshot")
    require(isinstance(plan["routes"], dict), "expected a routes object")
    require(text(plan["inventory"]) and text(plan["rationale"]), "inventory and rationale required")
    require(set(plan["routes"]) == set(ROUTES), "assess reuse, integrate, adapt and build")
    candidates = {r["repo"]: r for r in packet["candidates"]}
    routes = {k: assess(k, plan["routes"][k], packet, candidates) for k in ROUTES}
    choice = plan["choice"]
    require(choice is None or choice in ROUTES, "invalid choice")
    if choice:
        require(routes[choice]["status"] == "viable", "choose a viable route or defer")
    incomplete = (
        packet["status"] != "ok"
        or not candidates
        or bool(packet.get("errors"))
        or bool(packet.get("incomplete"))
    )
    unresolved = [k for k in ROUTES if routes[k]["status"] == "unknown"]
    next_check = plan.get("next_check")
    if incomplete or unresolved or not choice:
        require(text(next_check), "identify the next check to resolve uncertainty")
    # Missing alternatives are never affirmative evidence for building from scratch.
    deferred = (
        not choice
        or packet["status"] == "failed"
        or (choice == "build" and (incomplete or unresolved))
    )
    return dict(
        status="pending" if deferred else ("partial" if incomplete or unresolved else "ok"),
        outcome="insufficient_evidence" if deferred else "recommended",
        choice=None if deferred else choice,
        inventory=plan["inventory"],
        requirements=packet["must"],
        preferences=packet.get("preferences", []),
        rationale=plan["rationale"] if not deferred or not choice else None,
        next_check=next_check,
        routes=routes,
        search_status=packet["status"],
        search_incomplete=incomplete,
        unresolved=unresolved,
        snapshot=packet["snapshot"],
    )


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("packet", type=Path)
    mode = ap.add_mutually_exclusive_group(required=True)
    mode.add_argument("--template", action="store_true", help="start a plan for this packet")
    mode.add_argument("plan", type=Path, nargs="?")
    args = ap.parse_args()

    def load(path):
        return json.loads(path.read_text(encoding="utf-8"), object_pairs_hook=review.unique)

    try:
        packet = load(args.packet)
        out = template(packet) if args.template else decide(packet, load(args.plan))
    except (OSError, ValueError, TypeError, KeyError, AttributeError) as exc:
        out = dict(status="failed", error=str(exc))
    print(json.dumps(out, ensure_ascii=False, indent=2))
    return 2 if out.get("status") in ("pending", "failed") else 0


if __name__ == "__main__":
    raise SystemExit(main())
