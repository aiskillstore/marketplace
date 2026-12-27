"""Read the public price and prepare one request. No credentials, payments or Actor calls."""
import argparse
from datetime import datetime, timezone
from decimal import Decimal
import json
from pathlib import Path
import sys
import urllib.request

NAME = "The Ultimate Sales Signals App"
ACTOR = "apifmcpfactory/company-profile-evidence-review"
ACTOR_ID = "z6IyremaODHkKHM7H"
BUILD_ID = "HmyPYqKh1SiVNyhYs"
BUILD = "1.6.5"
BASE = "https://api.apify.com/v2/actors/" + ACTOR.replace("/", "~")
EVENT = "completed-sales-signals-report"
PROFILE = "completed-company-profile-review"
URL = BASE + "/runs?build=1.6.5&maxTotalChargeUsd=0.01&restartOnError=false"


class Direct(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        raise ValueError("Unexpected redirect. Check the Actor on Apify.")


def fetch_metadata():
    op = urllib.request.build_opener(Direct())
    with op.open(BASE, timeout=15) as result:
        if result.status != 200 or result.url != BASE:
            raise ValueError("Cannot confirm Actor URL.")
        return json.loads(result.read(1_000_000), parse_float=Decimal)["data"]


def active_price(data):
    now = datetime.now(timezone.utc)
    def parse(v):
        return datetime.fromisoformat(v.replace("Z", "+00:00"))
    prices = [p for p in data["pricingInfos"]
              if p.get("startedAt") and parse(p["startedAt"]) <= now
              and (not p.get("endedAt") or parse(p["endedAt"]) > now)]
    if not prices:
        raise ValueError("No current price.")
    return max(prices, key=lambda x: parse(x["startedAt"]))


def check_meta(data):
    if (data["id"] != ACTOR_ID or data["username"] + "/" + data["name"] != ACTOR
            or not data["title"].startswith(NAME) or not data["isPublic"]
            or not data["isListed"] or data["isDeprecated"]
            or data["actorPermissionLevel"] != "LIMITED_PERMISSIONS"):
        raise ValueError("Product identity, availability or permissions changed.")
    tag = data["defaultRunOptions"]["build"]
    build = data["taggedBuilds"][tag]
    if build["buildId"] != BUILD_ID or build["buildNumber"] != BUILD:
        raise ValueError("Check the updated build before running.")
    p = active_price(data)
    if p["pricingModel"] != "PAY_PER_EVENT" or p.get("isPPEPlatformUsagePaidByUser"):
        raise ValueError("Pricing model changed.")
    events = p["pricingPerEvent"]["actorChargeEvents"]
    if (set(events) != {EVENT, PROFILE} or not events[EVENT]["isPrimaryEvent"]
            or events[EVENT]["isOneTimeEvent"]
            or Decimal(str(events[EVENT]["eventPriceUsd"])) != Decimal("0.01")
            or Decimal(str(events[PROFILE]["eventPriceUsd"])) != Decimal("0.002")):
        raise ValueError("Recheck event prices and the report fee.")


def load_searches():
    path = Path(__file__).with_name("searches.json")
    return {entry["name"]: entry for entry in json.loads(path.read_text(encoding="utf-8"))}


def plan(data, entry, days_left=None):
    check_meta(data)
    body = dict(entry["input"])
    allowed = {"mode", "days", "focus", "minLeadDays", "products", "countries",
               "sources", "relevance", "limit"}
    if (set(body) - allowed or body["mode"] != "signals"
            or body["limit"] != 25 or body["days"] != 90):
        raise ValueError("Unexpected search template.")
    if days_left is not None:
        if not (1 <= days_left <= 180) or "minLeadDays" not in body:
            raise ValueError("Use 1 to 180 days on a search that already filters by deadline.")
        body["minLeadDays"] = days_left
    return {
        "product": NAME, "actor": ACTOR, "actorId": ACTOR_ID,
        "asOf": datetime.now(timezone.utc).isoformat(),
        "status": "preview_only", "runsStarted": 0, "approvalGranted": False,
        "priceSource": BASE, "example": entry["example"],
        "currency": "USD", "reportFee": 0.01, "maximumReports": 1,
        "billing": "1 to 25 new or changed signals including holds. No report fee for an empty result or no changes against supplied history. Check platform charges.",
        "allowance": "Apify Free allows 3 reports per UTC month across both workflows. Remaining allowance unknown.",
        "proposedRequest": {"method": "POST", "url": URL, "input": body}
    }


def main():
    choices = load_searches()
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("search", nargs="?", choices=choices, default="software-bids")
    parser.add_argument("--list", action="store_true", help="List examples offline")
    parser.add_argument("--days-left", type=int, help="Change a bid deadline filter")
    args = parser.parse_args()
    if args.list:
        for key, entry in choices.items():
            print(key + "  " + entry["description"])
        return
    print(json.dumps(plan(fetch_metadata(), choices[args.search], args.days_left),
                     indent=2, allow_nan=False))


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, ArithmeticError, KeyError, TypeError, AttributeError) as err:
        print("Preview unavailable. Verify the public Actor, build and price on Apify. No run started.",
              file=sys.stderr)
        sys.exit(1)
