#!/usr/bin/env python3
"""Check one public Launch draft from stdin without fetching or submitting it."""

import ipaddress
import json
import re
import sys
from urllib.parse import quote, urlsplit


MAX_INPUT_BYTES = 64 * 1024
CATEGORIES = (
    "games", "productivity", "developer-tools", "ai", "education",
    "lifestyle", "finance", "social", "utilities", "other",
)
TEXT_LIMITS = {"name": (2, 60), "tagline": (4, 80), "description": (20, 1200)}
FIELDS = (*TEXT_LIMITS, "url", "category", "tools")


def unique_object(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("duplicate key")
        result[key] = value
    return result


def clean_line(text):
    return re.sub(r"[\s\x00-\x1f\x7f-\x9f]+", " ", text).strip()


def public_host(host):
    try:
        address = ipaddress.ip_address(host)
    except ValueError:
        if host.endswith("."):
            host = host[:-1]
        labels = host.split(".")
        return (
            len(labels) >= 2 and len(host) <= 253
            and not host.endswith((".local", ".localhost", ".internal", ".lan", ".home.arpa"))
            and host != "home.arpa"
            and re.fullmatch(r"[a-z]{2,63}|xn--[a-z0-9-]+", labels[-1])
            and all(re.fullmatch(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?", label)
                    for label in labels)
        )
    if isinstance(address, ipaddress.IPv6Address):
        if address.is_site_local:
            return False
        address = address.ipv4_mapped or address
    elif str(address) != host:
        # Some Python versions accept ambiguous leading zeros in IPv4.
        return False
    return address.is_global and not address.is_multicast and not address.is_reserved


def url_issue(url):
    if len(url) > 512:
        return "use at most 512 characters"
    if any(c in url for c in "?#"):
        return "remove queries and fragments, which can expose secrets"
    if re.search(r"[\s\x00-\x1f\x7f-\x9f\\]|%(?![0-9a-fA-F]{2})", url):
        return "remove spaces, control characters, backslashes or invalid escapes"
    try:
        parts = urlsplit(url)
        host = parts.hostname
    except ValueError:
        return "invalid URL syntax"
    if parts.scheme != "https" or not host or not parts.netloc.isascii():
        return "use https:// and a public host in ASCII (punycode for international names)"
    authority = f"[{host}]" if ":" in host else host
    if parts.netloc.lower() not in (authority, authority + ":443"):
        return "remove credentials and use only the default HTTPS port (443)"
    if "%" in host or not public_host(host):
        return "use a public hostname or public IP address"
    # An escaped path can be longer than the text pasted into the form.
    path = quote(parts.path, safe="/%:@!$&'()*+,;=[]")
    if len("https://" + parts.netloc + path) > 512:
        return "use at most 512 bytes after URL encoding"
    return None


def check(draft):
    errors = []
    counts = []
    if draft.keys() - set(FIELDS):
        errors.append("Unexpected field. Only use " + ", ".join(FIELDS) + ".")
    for field in FIELDS:
        value = draft.get(field, "" if field == "tools" else None)
        if not isinstance(value, str):
            errors.append(f"{field}: expected a string")
            continue
        if field == "description":
            value = value.replace("\r\n", "\n")
        try:
            units = len(value.encode("utf-16-le")) // 2
        except UnicodeEncodeError:
            errors.append(f"{field}: invalid Unicode")
            continue

        if field in TEXT_LIMITS:
            minimum, maximum = TEXT_LIMITS[field]
            # Launch keeps paragraph breaks when checking the description.
            if field == "description":
                cleaned = "\n".join(map(clean_line, value.split("\n"))).strip()
            else:
                if "\r" in value or "\n" in value:
                    errors.append(f"{field}: use a single line")
                cleaned = clean_line(value)
            if len(cleaned) < minimum:
                errors.append(f"{field}: need at least {minimum} characters after cleanup")
            if units > maximum:
                errors.append(f"{field}: exceeds {maximum} UTF-16 units")
            counts.append(f"{field} {units}/{maximum}")
        elif field == "url":
            issue = url_issue(value)
            if issue:
                errors.append(f"url: {issue}")
            counts.append(f"url {units}/512")
        elif field == "category":
            if value not in CATEGORIES:
                errors.append("category: choose one of " + ", ".join(CATEGORIES))
        elif field == "tools":
            if units > 240:
                errors.append("tools: exceeds 240 UTF-16 units")
            if re.search(r"[;\r\n]", value):
                errors.append("tools: separate names with commas")
            tools = set()
            for item in value.split(","):
                name = clean_line(item)
                if len(name) > 32:
                    errors.append("tools: each name can have at most 32 characters")
                    break
                if name:
                    tools.add(name.lower())
            if len(tools) > 6:
                errors.append("tools: list at most 6 distinct names")
            counts.append(f"tools {units}/240 ({len(tools)} distinct)")
    return errors, counts


def main():
    raw = sys.stdin.buffer.read(MAX_INPUT_BYTES + 1)
    if len(raw) > MAX_INPUT_BYTES:
        print("Draft exceeds 64 KiB.", file=sys.stderr)
        return 1
    try:
        draft = json.loads(raw.decode("utf-8"), object_pairs_hook=unique_object)
    except (ValueError, RecursionError):
        print("Provide one UTF-8 JSON object with unique keys.", file=sys.stderr)
        return 1
    if not isinstance(draft, dict):
        print("Provide one JSON object.", file=sys.stderr)
        return 1

    errors, counts = check(draft)
    if errors:
        print(*errors, sep="\n", file=sys.stderr)
        return 1
    print("Draft counts (UTF-16 units): " + ", ".join(counts))
    print("Offline checks passed. URL reachability and review eligibility were not checked.")
    print("Nothing was submitted.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
