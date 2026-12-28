#!/usr/bin/env python3
"""Compare one 4 s, 480p, 16:9 text-to-video clip. Offline unless --check-price is supplied."""

from decimal import Decimal
import json
import sys
import time

import leaplark as ll

MODELS = ("seedance-2.0", "seedance-2.0-fast", ll.MODEL, "seedance-2.5", "seedance-2.5-flash")
SPEC = {"duration_seconds": 4, "resolution": "480p", "ratio": "16:9"}


def row(name, docs, catalog, prices, now, budget):
    profile = docs["modelProfiles"][name]
    routes = {(e["method"], e["path"]): e for e in profile["endpoints"]}
    status = ll.CREATE + "/{task_id}"
    body = routes["POST", ll.CREATE]["request"]["body"]
    sample = routes["GET", status]["response"]["example"]
    tokens = sample["usage"]["completion_tokens"]
    texts = body.get("content", [])
    text_only = (isinstance(body.get("prompt"), str) and not texts) or (
        bool(texts) and all(item["type"] == "text" for item in texts)
    )
    (model,) = [m for m in catalog["data"]["models"] if m["id"] == name]
    (offer,) = [o["customer_quote"] for o in prices["data"] if o["model_name"] == name]
    (rate,) = [o["rate"] for o in offer["options"] if o["spec"] == "480p/text_to_video"]
    if not (
        body["model"] == sample["model"] == name
        and text_only
        and body["duration"] == 4
        and body.get("resolution", body.get("size")) == "480p"
        and body["ratio"] == "16:9"
        and sample["requested_media"] == SPEC
        and sample["billing_meter"] == "output_tokens"
        and sample["usage_status"] == "reported"
        and type(tokens) is int
        and tokens > 0
        and model["available"] is True
        and {"method": "POST", "path": ll.CREATE} in model["endpoints"]
        and offer["available"] is True
        and offer["currency"] == "USD"
        and type(offer["refresh_at"]) is int
        and offer["refresh_at"] > now + 45
        and rate["unit"] == "token"
        and rate["input"] == rate["amount"] == 0
    ):
        raise ValueError("Incomparable terms")
    unit = ll.usd(rate["output"])
    estimate = ll.estimate(tokens, unit)
    return dict(
        model=name,
        example_tokens=tokens,
        usd_per_million=str(unit),
        estimate_usd=estimate,
        within_budget=None if budget is None else Decimal(estimate) <= budget,
        refresh_at=offer["refresh_at"],
        adapter="single_clip" if name == ll.MODEL else "comparison_only",
    )


def compare(online=False, budget=None):
    result = dict(
        mode="public_estimates" if online else "offline",
        submitted=False,
        budget_usd=str(budget) if budget is not None else None,
        free_routes=[
            dict(route=k, generation_cost_usd="0") for k in ("local_motion", "authorized_footage")
        ],
        spec=dict(**SPEC, quantity=1, input="text"),
        models=[],
        excluded=[],
        note="Estimates per clip from example output tokens. Audio settings may vary. No account access or billing. Only seedance-2.0-mini has a single-clip adapter tested with real media. Other models are comparison only.",
    )
    if not online:
        return result
    docs, catalog, prices = map(ll.public, ll.PUBLIC)
    ll.check(docs["modelApi"]["origin"] == "https://" + ll.API, "Unexpected public API origin.")
    now = int(time.time())
    result["checked_at"] = now
    for name in MODELS:
        try:
            result["models"].append(row(name, docs, catalog, prices, now, budget))
        except (ValueError, TypeError, KeyError, ArithmeticError, ll.Stop):
            result["excluded"].append(name)
    result["models"].sort(key=lambda m: (Decimal(m["estimate_usd"]), m["model"]))
    return result


def main(argv=None):
    p = ll.Parser(description=__doc__, allow_abbrev=False)
    p.add_argument(
        "--budget-usd", help="Optional comparison ceiling, including zero. Never authorizes spending."
    )
    p.add_argument(
        "--check-price", action="store_true", help="Read three anonymous public sources only."
    )
    try:
        a = p.parse_args(argv)
        budget = None
        if a.budget_usd is not None:
            budget = Decimal(0) if a.budget_usd in ("0", "0.0", "0.00") else ll.usd(a.budget_usd)
        result = compare(a.check_price, budget)
        print(json.dumps(result, indent=2))
        return int(a.check_price and not result["models"])
    except (Exception, KeyboardInterrupt):
        print(
            "Comparison unavailable. Use --help or run offline. No generation was submitted.",
            file=sys.stderr,
        )
        return 1


if __name__ == "__main__":
    sys.exit(main())
