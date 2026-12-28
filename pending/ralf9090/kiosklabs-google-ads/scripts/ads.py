"""Local Google ad audit with an explicit, capped Apify run mode."""
import argparse
import json
import os
import re
import sys
import http.client
from pathlib import Path
from urllib.parse import urlsplit

ACTOR = "kiosklabs~google-ads-transparency-scraper"
HOST = "api.apify.com"
DEMO = [
    dict(advertiserId="AR1", creativeId="CR1", advertiserName="Example",
         landingPageSource="creative_preview", landingPageUrl="https://example.org/sale"),
    dict(advertiserId="AR1", creativeId="CR1", advertiserName="Example"),
    dict(advertiserId="AR2", creativeId="CR2", advertiserName="Partner",
         landingPageSource="advertiser_domain_fallback", landingPageUrl="https://example.org"),
]


def valid_url(value):
    if not isinstance(value, str) or re.search(r"[\s\\\x00-\x1f]", value):
        return False
    try:
        u = urlsplit(value)
        return u.scheme in ("http", "https") and bool(u.hostname) and u.username is None
    except ValueError:
        return False


def audit(rows):
    if not isinstance(rows, list):
        raise ValueError("Expected a JSON array.")
    accounts = {}
    invalid = 0
    for row in rows:
        if not isinstance(row, dict) or not all(
            isinstance(row.get(k), str) and re.fullmatch(prefix + "[0-9]+", row[k])
            for k, prefix in (("advertiserId", "AR"), ("creativeId", "CR"))
        ):
            invalid += 1
            continue
        group = accounts.setdefault(row["advertiserId"], {"names": [], "ads": {}})
        ad = group["ads"].setdefault(row["creativeId"], {"preview": [], "youtube": [], "copy": []})
        def add(items, value):
            if isinstance(value, str) and value.strip() and value not in items:
                items.append(value)
        add(group["names"], row.get("advertiserName"))
        page, video = row.get("landingPageUrl"), row.get("youtubeVideoUrl")
        if row.get("landingPageSource") == "creative_preview" and valid_url(page):
            add(ad["preview"], page)
        if valid_url(video) and urlsplit(video).hostname in ("youtube.com", "www.youtube.com", "youtu.be"):
            add(ad["youtube"], video)
        snippets = row.get("adCopySnippets")
        if isinstance(snippets, list):
            for text in snippets[:3]:
                if isinstance(text, str):
                    add(ad["copy"], text[:240])
    ads = [ad for group in accounts.values() for ad in group["ads"].values()]
    return dict(rows=len(rows), unique_pairs=len(ads), invalid=invalid,
                duplicates=len(rows)-invalid-len(ads), with_preview=sum(bool(a["preview"]) for a in ads),
                with_youtube=sum(bool(a["youtube"]) for a in ads),
                counts={k: len(v["ads"]) for k, v in accounts.items()}, accounts=accounts)


def api(path, body=None):
    token = os.environ.get("APIFY_TOKEN")
    if not token:
        raise ValueError("Set APIFY_TOKEN in your environment for live mode.")
    # Use one fixed HTTPS origin. Never forward credentials on a redirect.
    conn = http.client.HTTPSConnection(HOST, timeout=75)
    try:
        conn.request("POST" if body is not None else "GET", "/v2/" + path,
                     body=json.dumps(body).encode() if body is not None else None,
                     headers={"Authorization": "Bearer " + token,
                              "Content-Type": "application/json",
                              "User-Agent": "kiosklabs-google-ads/1.1"})
        response = conn.getresponse()
        if not 200 <= response.status < 300:
            raise ValueError(f"Apify HTTP {response.status}. Check runs before retrying.")
        return json.load(response)
    finally:
        conn.close()


def fetch(payload):
    path = f"acts/{ACTOR}/runs?maxTotalChargeUsd=0.03&waitForFinish=60"
    run = api(path, payload)["data"]
    rid = run["id"]
    print("Apify run:", rid, file=sys.stderr)
    for _ in range(3):
        if run["status"] not in ("READY", "RUNNING"):
            break
        run = api(f"actor-runs/{rid}?waitForFinish=30")["data"]
    if run["status"] != "SUCCEEDED" or not run.get("defaultDatasetId"):
        raise ValueError("No successful dataset. Check the run in Apify Console before retrying.")
    dataset = run["defaultDatasetId"]
    return api(f"datasets/{dataset}/items?format=json&limit={payload['maxAdsPerTarget']}")


def main():
    p = argparse.ArgumentParser(description=__doc__)
    mode = p.add_mutually_exclusive_group(required=True)
    mode.add_argument("--demo", action="store_true")
    mode.add_argument("--file", type=Path)
    mode.add_argument("--domain")
    p.add_argument("--region", default="US", type=str.upper)
    p.add_argument("--limit", default=5, type=int)
    p.add_argument("--video", action="store_true")
    p.add_argument("--run", action="store_true")
    a = p.parse_args()
    if a.run and not a.domain:
        p.error("--run requires a domain")
    if a.demo or a.file:
        rows = DEMO if a.demo else json.loads(a.file.read_text(encoding="utf-8-sig"))
        return dict(source="synthetic" if a.demo else "local", **audit(rows))
    domain = a.domain.lower().strip()
    if len(domain) > 253 or "." not in domain or not all(
        re.fullmatch(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?", part) for part in domain.split(".")
    ):
        p.error("Use one bare domain, e.g. hubspot.com")
    if not 1 <= a.limit <= 20 or not re.fullmatch("[A-Z]{2}", a.region):
        p.error("Use a limit of 1–20 and a two-letter country code")
    payload = dict(domains=[domain], region=a.region, resultType="ads",
                   adFormat="VIDEO" if a.video else "ALL", maxAdsPerTarget=a.limit,
                   includeCreativeDetails=True, analyzeLandingPage=False, downloadMedia=False,
                   onlyNewAds=False)
    if not a.run:
        return dict(source="plan", actor=ACTOR, input=payload, estimated_base_usd=a.limit*0.0015,
                    maximum_usd=0.03, live=False)
    return dict(source="apify", input=payload, **audit(fetch(payload)))


if __name__ == "__main__":
    try:
        print(json.dumps(main(), ensure_ascii=False, indent=2))
    except (ValueError, OSError, KeyError, TypeError, http.client.HTTPException) as error:
        if isinstance(error, ValueError) and not isinstance(error, json.JSONDecodeError):
            sys.exit(str(error))
        sys.exit("File or API error. For live mode check Apify runs before retrying.")
