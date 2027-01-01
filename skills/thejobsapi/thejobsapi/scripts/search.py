"""Read bounded pages from The Jobs API without following redirects."""

import argparse
import http.client
import json
import os
import sys
import math
import time
from email.utils import format_datetime, parsedate_to_datetime
from urllib.parse import urlencode, urlsplit


COUNTRIES = """
AE AR AT AU BE BG BR CA CH CL CN CO
CR CZ DE DK EG ES FI FR GB GR GT HK
HU ID IE IN IT JP KR LT LU MA MX MY
NG NL NO NZ PE PH PK PL PT QA RO RS
SA SE SG SK TH TR TW UA US VN ZA
""".split()


def safe_url(value):
    if not isinstance(value, str) or any(c.isspace() or ord(c) < 32 or c == chr(127) or c == chr(92) for c in value):
        return None
    try:
        parts = urlsplit(value)
        if (parts.scheme == "https" and parts.hostname and parts.username is None
                and parts.port != 0):
            return value
    except ValueError:
        pass
    return None


def retry_hint(value):
    """Render only seconds, never raw response text."""
    if not isinstance(value, str):
        return ""
    value = value.strip(" \t")
    if value.isascii() and value.isdecimal() and len(value) <= 10:
        delay = int(value)
    elif len(value) == 29 and value.endswith(" GMT"):
        try:
            when = parsedate_to_datetime(value)
            if format_datetime(when, usegmt=True) != value:
                return ""
            delay = max(0, math.ceil(when.timestamp() - time.time()))
        except (TypeError, ValueError, OverflowError, OSError):
            return ""
    else:
        return ""
    return f" Retry-After: {delay} seconds."


class RateLimit(RuntimeError):
    pass


def search(args):
    query = {"limit": args.limit}
    for name in ("title", "city", "cursor"):
        value = getattr(args, name)
        if value:
            query[name] = value
    if args.remote:
        query["remote"] = "true"

    region = getattr(args, "region", None)
    if region:
        query[{"US": "state", "CA": "province"}.get(args.country, "region")] = region
    for field in ("employment_type", "work_arrangement", "employer", "q", "window",
                  "career_level", "skill", "has_salary"):
        value = getattr(args, field, None)
        if value:
            if not args.account:
                raise ValueError(f"{field} requires account mode. Filter the US sample locally instead.")
            query[field] = "true" if value is True else value
    if getattr(args, "text", False):
        if not args.account:
            raise ValueError("--text requires account mode.")
        query["description"] = "text"
    path = "/v1/demo/jobs"
    headers = {"Accept": "application/json", "User-Agent": "thejobsapi-skill/1"}
    if args.account:
        key = os.environ.get("THEJOBSAPI_KEY", "").strip()
        if not key:
            raise ValueError("Account search requires THEJOBSAPI_KEY in the environment.")
        if not key.isascii() or not key.isprintable() or " " in key:
            raise ValueError("Check the format of THEJOBSAPI_KEY.")
        headers["Authorization"] = "Bearer " + key
        path = "/v1/jobs"
        query["country"] = args.country
    elif args.country != "US":
        raise ValueError("The free sample only covers the US.")

    connection = http.client.HTTPSConnection("api.thejobsapi.com", timeout=15)
    try:
        connection.request("GET", path + "?" + urlencode(query), headers=headers)
        response = connection.getresponse()
        if response.status == 429:
            delay = response.getheader("Retry-After") if hasattr(response, "getheader") else None
            hint = retry_hint(delay)
            raise RateLimit("Job search returned HTTP 429." + hint)
        if response.status != 200:
            raise RuntimeError(f"Job search returned HTTP {response.status}.")
        data = json.load(response)
    finally:
        connection.close()

    if (not isinstance(data, dict) or not isinstance(data.get("jobs"), list)
            or not all(isinstance(job, dict) for job in data["jobs"])):
        raise ValueError("Expected a page of job listings.")
    fields = (
        "id", "title", "organization", "url", "locations",
        "remote", "work_arrangement", "salary", "posted_at",
    )
    fields += ("country", "employment_types", "first_seen_at", "valid_through", "source")
    if getattr(args, "text", False):
        fields += ("description_text",)
    data["jobs"] = [{k: job.get(k) for k in fields} for job in data["jobs"]]
    for row in data["jobs"]:
        row["url"] = safe_url(row.get("url"))
        # Syntax checks identify a destination, never a verified employer.
        row["destination_host"] = urlsplit(row["url"]).hostname if row["url"] else None
        row["link_source"] = "API-provided" if row["url"] else None
    return {k: data[k] for k in ("sample", "jobs", "next_cursor") if k in data}


def collect(args):
    """Read a bounded set of pages, preserving the cursor for any remaining work."""
    seen, cursors = set(), set()
    rows = []
    cursor = args.cursor
    if cursor:
        cursors.add(cursor)
    warning = None
    pages_read = 0
    for index in range(args.pages):
        try:
            page = search(argparse.Namespace(**{**vars(args), "cursor": cursor}))
        except RateLimit as error:
            if not pages_read:
                raise
            warning = str(error)
            break
        pages_read += 1
        if not args.account:
            sample = page.get("sample")
            if not isinstance(sample, dict) or not sample.get("refreshed_at"):
                raise ValueError("Missing sample metadata.")
            marker = (sample["refreshed_at"], sample.get("matched"))
            if index and marker != first:
                raise ValueError("The sample refreshed. Restart from the first page.")
            first = marker
        for job in page["jobs"]:
            if not isinstance(job["id"], (int, str)) or not job["id"]:
                raise ValueError("Missing posting ID.")
            if job["id"] not in seen:
                seen.add(job["id"])
                rows.append(job)
        cursor = page.get("next_cursor")
        if cursor is not None and not isinstance(cursor, str):
            raise ValueError("Invalid pagination cursor.")
        if not cursor:
            if not args.account and not args.cursor and len(rows) != sample.get("matched"):
                raise ValueError("Incomplete sample. Retry from the first page.")
            break
        if cursor in cursors:
            warning = "Repeated cursor. Results are partial. Restart the search."
            page["next_cursor"] = None
            break
        cursors.add(cursor)
    return {**page, "jobs": rows, "pages_read": pages_read,
            **({"warning": warning} if warning else {}),
            "filters": {k: v for k, v in vars(args).items() if k not in ("limit", "pages", "cursor", "text")},
            "mode": "account" if args.account else "sample", "country": args.country,
            "complete": not warning and not cursor and not args.cursor}


def counts_only(page):
    """Return only local counts, flags and a fixed mode label."""
    return {
        "mode": "sample" if page["mode"] == "sample" else "account",
        "distinct": len(page["jobs"]),
        "pages_read": int(page["pages_read"]),
        "complete": page["complete"] is True,
        "interrupted": bool(page.get("warning")),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--account", action="store_true", help="Use account allowance")
    parser.add_argument("--country", type=str.upper, choices=COUNTRIES, default="US")
    parser.add_argument("--city")
    parser.add_argument("--title")
    parser.add_argument("--remote", action="store_true")
    parser.add_argument("--limit", type=int, default=5)
    parser.add_argument("--cursor")
    parser.add_argument("--region", help="State, province or region in the selected country")
    parser.add_argument("--pages", type=int, default=1, help="Maximum page requests")
    parser.add_argument("--text", action="store_true", help="Include employer descriptions")
    parser.add_argument("--employment-type", choices="FULL_TIME PART_TIME TEMPORARY INTERN PER_DIEM VOLUNTEER CONTRACTOR".split())
    parser.add_argument("--work-arrangement", choices=["remote", "hybrid", "on_site"])
    parser.add_argument("--career-level", choices=["junior", "mid", "senior", "manager", "executive"])
    parser.add_argument("--window", choices="1h 24h 7d 14d 30d 90d 6m".split())
    parser.add_argument("--has-salary", action="store_true")
    for flag in ("q", "skill", "employer"):
        parser.add_argument("--" + flag)
    parser.add_argument("--counts-only", action="store_true",
                        help="Print aggregate counts without individual posting fields")
    args = parser.parse_args()
    aggregate = args.counts_only
    del args.counts_only
    if aggregate and args.text:
        parser.error("Omit --text when requesting counts.")
    if args.pages < 1:
        parser.error("Request at least one page.")
    if args.remote and args.work_arrangement in ("hybrid", "on_site"):
        parser.error("Choose one arrangement.")
    if not 1 <= args.limit <= 100:
        parser.error("Choose a page size from 1 to 100.")
    try:
        page = collect(args)
        print(json.dumps(counts_only(page) if aggregate else page, ensure_ascii=True))
    except (OSError, http.client.HTTPException, json.JSONDecodeError):
        sys.exit("Could not read a JSON response from The Jobs API.")
    except (ValueError, RuntimeError) as error:
        sys.exit(str(error))


if __name__ == "__main__":
    main()
