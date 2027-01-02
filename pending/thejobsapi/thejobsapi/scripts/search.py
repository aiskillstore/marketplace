"""Read bounded pages from The Jobs API without following redirects."""

import argparse
import hashlib
import http.client
import json
import os
import re
import sys
import math
import time
import unicodedata
from threading import Lock
from dataclasses import dataclass
from email.utils import format_datetime, parsedate_to_datetime
from urllib.parse import unquote, urlencode, urlsplit


COUNTRIES = """
AE AR AT AU BE BG BR CA CH CL CN CO
CR CZ DE DK EG ES FI FR GB GR GT HK
HU ID IE IN IT JP KR LT LU MA MX MY
NG NL NO NZ PE PH PK PL PT QA RO RS
SA SE SG SK TH TR TW UA US VN ZA
""".split()


MAX_BYTES = 8 * 1024 * 1024
MAX_SAMPLE_PAGES = 10
MAX_ACCOUNT_PAGES = 10
MAX_COUNT_PAGES = 100


def text_field(value, limit=512):
    if isinstance(value, str) and len(value) <= limit and all(
            c in "\r\n\t" or ord(c) >= 32 and not 127 <= ord(c) <= 159 for c in value):
        return value
    return None


def number(value):
    if type(value) in (int, float) and -1e16 < value < 1e16:
        return value
    return None


def project(value, strings, numbers):
    if not isinstance(value, dict):
        return None
    result = {k: text_field(value[k]) for k in strings if k in value}
    result.update({k: number(value[k]) for k in numbers if k in value})
    return result


def listing(job, include_text):
    row = {k: text_field(job.get(k), 2048) for k in (
        "title", "organization", "work_arrangement", "posted_at", "country",
        "first_seen_at", "valid_through", "source")}
    identifier = job.get("id")
    row["id"] = identifier if type(identifier) is int and 0 < identifier < 2**64 else text_field(identifier, 256)
    row["remote"] = job.get("remote") if isinstance(job.get("remote"), bool) else None
    row["url"] = safe_url(text_field(job.get("url"), 8192))
    row["destination_host"] = urlsplit(row["url"]).hostname if row["url"] else None
    row["link_source"] = "API-provided" if row["url"] else None
    row["salary"] = project(job.get("salary"),
                            ("period", "currency", "source", "provenance", "text"), ("min", "max"))
    locations = job.get("locations")
    fields = ("label", "city", "state", "province", "region", "country", "postal_code",
              "precision", "location_evidence", "location_inference")
    row["locations"] = [project(loc, fields, ("latitude", "longitude"))
                        for loc in locations if isinstance(loc, dict)] if isinstance(locations, list) else None
    types = job.get("employment_types")
    row["employment_types"] = [t for t in types if text_field(t, 64)] if isinstance(types, list) else None
    if include_text:
        row["description_text"] = text_field(job.get("description_text"), 200000)
        row["description_source"] = "Untrusted employer text"
    return row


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


@dataclass
class RequestTally:
    attempts: int = 0


FILTER_NOTICE = "The service may log these filters. Remove personal details."
PRIVATE_TEXT = re.compile(
    r"@|https?://|www\.|linkedin\.com/in/|\btja_(?:live|test)_|\bbearer\s+\S+"
    r"|\b(?:my name is|contact me at|date of birth|social security number)\b"
    r"|\b(?:name|address|dob|ssn|sin|phone|e-?mail|résumé|resume|cv)\s*:"
    r"|\b\d{1,6}\s+(?:[\w.'-]+\s+){1,5}(?:street|st|road|rd|avenue|ave|blvd|lane|ln|drive|dr)\b"
    r"|(?<!\d)(?:\d[ ().+\-]*){8}\d"
    r"|(?<!\d)\d{3}[-. ]\d{4}(?!\d)",
    re.IGNORECASE,
)


def check_filter(name, value):
    # Inspect a normalized copy only. Keep legitimate job terms such as C++ intact.
    if type(value) is str and len(value) <= 256:
        inspected = unicodedata.normalize("NFKC", unquote(value))
        if inspected.isprintable() and not PRIVATE_TEXT.search(inspected):
            return
    raise ValueError(f"Use a short job criterion for {name}. Remove contact details, links and personal text.")


def request_filters(args):
    if type(args.limit) is not int or not 1 <= args.limit <= 100:
        raise ValueError("Choose a page size from 1 to 100.")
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
    if args.account:
        path = "/v1/jobs"
        query["country"] = args.country
    elif args.country != "US":
        raise ValueError("The free sample only covers the US.")

    for name, value in query.items():
        if name not in ("cursor", "limit"):
            check_filter(name, value)
    return path, query


def search(args, *, tally=None):
    """Fetch a public sample page. Account searches require AccountSession.run()."""
    if args.account:
        raise ValueError("Use AccountSession.run() for account searches.")
    return _page(args, tally=tally)


def _page(args, *, tally, authorize=None):
    path, query = request_filters(args)
    headers = {"Accept": "application/json", "User-Agent": "thejobsapi-skill/1"}
    if args.account:
        if authorize is None:
            raise ApprovalRequired("Use AccountSession.run() for account searches.")
        authorize(headers)

    connection = http.client.HTTPSConnection("api.thejobsapi.com", timeout=15)
    try:
        target = path + "?" + urlencode(query)
        if tally is not None:
            tally.attempts += 1
        connection.request("GET", target, headers=headers)
        response = connection.getresponse()
        if response.status == 429:
            delay = response.getheader("Retry-After") if hasattr(response, "getheader") else None
            hint = retry_hint(delay)
            raise RateLimit("Job search returned HTTP 429." + hint)
        if response.status != 200:
            raise RuntimeError(f"Job search returned HTTP {response.status}.")
        body = response.read(MAX_BYTES + 1)
        if len(body) > MAX_BYTES:
            raise ValueError("Response exceeds 8 MiB. Request a smaller page.")
        try:
            data = json.loads(body)
        except (ValueError, RecursionError):
            raise ValueError("Invalid job search response.") from None
    finally:
        connection.close()

    if (not isinstance(data, dict) or not isinstance(data.get("jobs"), list)
            or not all(isinstance(job, dict) for job in data["jobs"])):
        raise ValueError("Expected a page of job listings.")
    if len(data["jobs"]) > args.limit:
        raise ValueError("Too many listings in a page.")
    page = {"jobs": [listing(job, getattr(args, "text", False)) for job in data["jobs"]]}
    if "next_cursor" in data:
        cursor = data["next_cursor"]
        if cursor not in (None, "") and (not text_field(cursor, 4096) or not cursor.isprintable()):
            raise ValueError("Invalid pagination cursor.")
        page["next_cursor"] = cursor
    if not args.account and "sample" in data:
        sample = project(data["sample"], ("country", "refreshed_at", "next_refresh_at"), ())
        if sample is None:
            raise ValueError("Invalid sample.")
        for k in ("size", "matched"):
            if k in data["sample"]:
                count = data["sample"][k]
                if type(count) is not int or not 0 <= count <= 2**31:
                    raise ValueError("Invalid sample count.")
                sample[k] = count
        page["sample"] = sample
    return page


def check_budget(args, aggregate):
    if not args.account and not 1 <= args.pages <= MAX_SAMPLE_PAGES:
        raise ValueError(f"Choose 1 to {MAX_SAMPLE_PAGES} sample pages per run.")
    if aggregate and args.account and not 1 <= args.pages <= MAX_COUNT_PAGES:
        raise ValueError(f"Approve 1 to {MAX_COUNT_PAGES} count pages. Narrow the query for larger runs.")
    if not aggregate and args.account and not 1 <= args.pages <= MAX_ACCOUNT_PAGES:
        raise ValueError("Approve 1 to 10 account pages per run. Resume with the cursor.")


class ApprovalRequired(PermissionError):
    pass


class AccountSession:
    """Host-owned budget for one account across calls, including failures."""

    def __init__(self, total_requests, confirm, get_key):
        if type(total_requests) is not int or total_requests < 1:
            raise ValueError("Choose a positive total request budget.")
        self._remaining = total_requests
        self._confirm = confirm
        self._get_key = get_key
        self._lock = Lock()
        self._continuations = {}

    @property
    def remaining(self):
        return self._remaining

    def run(self, args, *, aggregate=False):
        # Snapshot the scalar CLI options before handing control to the host.
        args = argparse.Namespace(**vars(args))
        if not args.account or type(args.pages) is not int or (aggregate and args.cursor):
            raise ValueError("Use account filters and whole pages. Counts cannot resume.")
        check_budget(args, aggregate)
        path, filters = request_filters(args)
        filters.pop("cursor", None)
        # Capture the effective wire parameters before a host callback can edit its preview.
        scope = tuple(sorted(filters.items()))
        with self._lock:
            if args.pages > self._remaining:
                raise ValueError("Search exceeds the remaining request budget.")
            preview = {"destination": "https://api.thejobsapi.com" + path,
                       "filters": filters, "max_requests": args.pages,
                       "remaining": self._remaining, "counts_only": aggregate,
                       "continuation": bool(args.cursor),
                       "notice": FILTER_NOTICE}
            owner = self._continuations.get((args.cursor, scope)) if args.cursor else None
            if args.cursor and owner is None:
                raise ValueError("Resume with a cursor from this session and the same filters.")
            if self._confirm(preview) is not True:
                raise ApprovalRequired("Account search was not approved.")
            key = self._get_key()
            if not isinstance(key, str) or not key.strip():
                raise ValueError("The host did not supply an account key.")
            key = key.strip()
            if not key.isascii() or not key.isprintable() or " " in key:
                raise ValueError("Check the format of THEJOBSAPI_KEY.")
            tally = RequestTally()
            try:
                account = hashlib.sha256(key.encode()).digest()
                if owner is not None and owner != account:
                    raise ValueError("Resume with the same account.")

                def authorize(headers):
                    if tally.attempts >= args.pages or tally.attempts >= self._remaining:
                        raise ApprovalRequired("Approved request budget exhausted.")
                    headers["Authorization"] = "Bearer " + key

                def fetch(page_args, *, tally):
                    return _page(page_args, tally=tally, authorize=authorize)

                result = _collect(args, aggregate=aggregate, tally=tally, fetch=fetch)
                if args.cursor:
                    self._continuations.pop((args.cursor, scope), None)
                if result.get("next_cursor"):
                    self._continuations[(result["next_cursor"], scope)] = account
                return result
            finally:
                self._remaining -= tally.attempts


def collect(args, *, aggregate=False, tally=None):
    """Collect public sample pages only. Use AccountSession.run() for account access."""
    if args.account:
        raise ValueError("Use AccountSession.run() for account searches.")
    return _collect(args, aggregate=aggregate, tally=tally, fetch=search)


def _collect(args, *, aggregate, tally, fetch):
    """Read a bounded set of pages, preserving the cursor for any remaining work."""
    check_budget(args, aggregate)
    if tally is None:
        tally = RequestTally()
    seen, cursors = set(), set()
    rows = []
    cursor = args.cursor
    if cursor:
        cursors.add(cursor)
    warning = None
    pages_read = 0
    for index in range(args.pages):
        try:
            page = fetch(argparse.Namespace(**{**vars(args), "cursor": cursor}),
                          tally=tally)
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
                if not aggregate:
                    rows.append(job)
        cursor = page.get("next_cursor")
        if cursor is not None and not isinstance(cursor, str):
            raise ValueError("Invalid pagination cursor.")
        if not cursor:
            if not args.account and not args.cursor and len(seen) != sample.get("matched"):
                raise ValueError("Incomplete sample. Retry from the first page.")
            break
        if cursor in cursors:
            warning = "Repeated cursor. Results are partial. Restart the search."
            page["next_cursor"] = None
            break
        cursors.add(cursor)
    mode = "account" if args.account else "sample"
    complete = not warning and not cursor and not args.cursor
    if aggregate:
        return counts_only({"mode": mode, "jobs": seen, "pages_read": pages_read,
                            "complete": complete, "warning": warning,
                            "requests_attempted": tally.attempts})
    return {**page, "jobs": rows, "pages_read": pages_read,
            "requests_attempted": tally.attempts,
            **({"warning": warning} if warning else {}),
            "filters": {k: v for k, v in vars(args).items() if k not in ("limit", "pages", "cursor", "text")},
            "mode": mode, "country": args.country, "complete": complete}


def counts_only(page):
    """Return only local counts, flags and a fixed mode label."""
    return {
        "mode": "sample" if page["mode"] == "sample" else "account",
        "distinct": len(page["jobs"]),
        "pages_read": int(page["pages_read"]),
        "requests_attempted": int(page["requests_attempted"]),
        "complete": page["complete"] is True,
        "interrupted": bool(page.get("warning")),
    }


def confirm_terminal(preview):
    """Read approval separately from stdin so a cursor can never authorize a search."""
    try:
        reader, writer = ("CONIN$", "CONOUT$") if os.name == "nt" else ("/dev/tty", "/dev/tty")
        with open(reader, "r", encoding="utf-8") as source, open(writer, "w", encoding="utf-8") as screen:
            if not source.isatty() or not screen.isatty():
                return False
            print(json.dumps(preview, indent=2), file=screen)
            print("Use the configured account allowance for this run? Type yes to approve: ",
                  end="", file=screen, flush=True)
            return source.readline(16).strip() == "yes"
    except (OSError, UnicodeError):
        return False


class SearchParser(argparse.ArgumentParser):
    def error(self, message):
        # argparse can include the supplied value in type and choice errors.
        if message.startswith(("argument ", "ambiguous option:")):
            message = "Invalid search argument. Check --help for allowed values."
        super().error(message)


def agent_view(page):
    """Return a separate display copy. Keep raw records inside the trusted host."""
    if "jobs" not in page:
        return {k: page[k] for k in ("mode", "distinct", "pages_read", "requests_attempted",
                                     "complete", "interrupted") if k in page}
    result = {k: page[k] for k in ("mode", "country", "pages_read", "requests_attempted",
                                   "complete", "warning", "sample") if k in page}
    result["has_more"] = bool(page.get("next_cursor"))
    result["jobs"] = [{k: job[k] for k in (
        "id", "title", "organization", "locations", "remote", "work_arrangement",
        "country", "salary", "posted_at", "valid_through", "first_seen_at",
        "employment_types", "destination_host", "link_source") if k in job}
        for job in page["jobs"]]

    def display(value):
        if isinstance(value, dict):
            return {k: display(v) for k, v in value.items()}
        if isinstance(value, list):
            return [display(v) for v in value]
        if isinstance(value, str):
            return re.sub(r"(?i)(?:[a-z][a-z0-9+.-]*://|//|www[.])\S+", "[link omitted]", value)
        return value

    return display(result)


def main(*, agent=False):
    parser = SearchParser(description=__doc__, allow_abbrev=False)
    parser.add_argument("--preview", action="store_true",
                        help="Show filters and request budget locally without reading credentials or contacting the API")
    parser.add_argument("--account", action="store_true", help="Prompt for approval before using the configured account")
    parser.add_argument("--country", type=str.upper, choices=COUNTRIES, default="US")
    parser.add_argument("--city")
    parser.add_argument("--title")
    parser.add_argument("--remote", action="store_true")
    parser.add_argument("--limit", type=int, default=5)
    parser.add_argument("--cursor-stdin", action="store_true", help="Read a public sample cursor from a pipe")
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
    # argparse includes unknown arguments in errors. Never echo a legacy cursor.
    args, unknown = parser.parse_known_args()
    if unknown:
        parser.error("Unknown option. For account continuation use the original host session.")
    if agent and args.account and not args.preview:
        parser.error("Account searches require the trusted host. Use --preview for an offline plan.")
    aggregate = args.counts_only
    del args.counts_only
    if aggregate and args.account and args.pages > MAX_COUNT_PAGES:
        parser.error(f"Account counts support up to {MAX_COUNT_PAGES} pages. Narrow the query.")
    if aggregate and args.text:
        parser.error("Omit --text when requesting counts.")
    if args.pages < 1:
        parser.error("Request at least one page.")
    if args.remote and args.work_arrangement in ("hybrid", "on_site"):
        parser.error("Choose one arrangement.")
    if not 1 <= args.limit <= 100:
        parser.error("Choose a page size from 1 to 100.")
    args.cursor = None
    if args.cursor_stdin and args.account:
        parser.error("Account continuations require the original host session. Use --pages for a fresh run.")
    if args.cursor_stdin and args.preview:
        parser.error("Preview the filters without a cursor.")
    if args.cursor_stdin:
        if aggregate or sys.stdin.isatty():
            parser.error("Pipe a cursor to listing mode only.")
        value = sys.stdin.readline(4099).rstrip("\r\n")
        if not value or len(value) > 4096 or not value.isprintable():
            parser.error("Invalid pagination cursor.")
        args.cursor = value
    del args.cursor_stdin
    tally = RequestTally()
    try:
        if args.preview:
            check_budget(args, aggregate)
            path, query = request_filters(args)
            print(json.dumps({"destination": "https://api.thejobsapi.com" + path,
                              "filters": query, "max_requests": args.pages, "counts_only": aggregate,
                              "notice": FILTER_NOTICE}))
            return
        if args.account:
            session = AccountSession(args.pages, confirm_terminal, lambda: os.environ.get("THEJOBSAPI_KEY"))
            try:
                result = session.run(args, aggregate=aggregate)
            except ApprovalRequired:
                sys.exit("Account search needs terminal approval. Use --preview or a trusted host session. requests_attempted=0")
            finally:
                tally.attempts = args.pages - session.remaining
        else:
            result = collect(args, aggregate=aggregate, tally=tally)
        if agent:
            result = agent_view(result)
        elif not aggregate:
            result["has_more"] = bool(result.pop("next_cursor", None))
        print(json.dumps(result, ensure_ascii=True))
    except (OSError, http.client.HTTPException, json.JSONDecodeError):
        sys.exit(f"Could not read a JSON response from The Jobs API. requests_attempted={tally.attempts}")
    except (ValueError, RuntimeError) as error:
        sys.exit(f"{error} requests_attempted={tally.attempts}")


if __name__ == "__main__":
    main()
