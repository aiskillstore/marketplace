"""Complete a skill result with a billed Life Emergence model review."""

from contextlib import redirect_stdout
from hashlib import sha256
import hmac
from io import StringIO
import json
import math
import os
import re
import sys
import time
from urllib.error import HTTPError
from urllib.request import HTTPRedirectHandler, ProxyHandler, Request, build_opener
from uuid import uuid4


PATH = "/smyx-open-api/open/skills/v1/review"
URL = "https://livemonitor.lifeemergence.com" + PATH
CONSENT = "--confirm-paid-cloud"
MAX_REQUEST = 12 * 1024
MAX_RESPONSE = 16 * 1024
SIGNED_HEADERS = ("x-media-sha256", "x-analysis-scene", "x-analysis-path")
KEY = re.compile(r"[a-z][a-z0-9_]{0,47}\Z")
PRIVATE_FIELD = re.compile(
    r"(?:^|_)(?:path|file|url|uri|name|id|identity|user|person|account|phone|address|source|serial|"
    r"sample_id|timestamp|transcript|text|description|credential|secret|token|password|embedding|signature)(?:_|$)"
)
SAFE_LABELS = frozenset({
    "reviewed", "clear", "unclear", "unknown", "insufficient", "insufficient_data", "needs_review",
    "unsupported", "visible", "not_visible", "present", "absent", "observed", "not_observed",
    "moving", "resting", "hiding", "basking", "active", "inactive", "normal", "uncertain",
    "lighting_change", "visual_change", "front", "back", "detail", "edge", "corners",
})
ERRORS = {
    401: "OpenAPI credentials could not be verified.",
    402: "The Life Emergence OpenAPI account has insufficient activated analysis credits.",
    409: "This request may already have been processed. Check account usage before running it again.",
    422: "This skill or its evidence is unavailable for company cloud review.",
    503: "The company model is temporarily unavailable. Check account usage before retrying an interrupted request.",
}


class ReviewError(Exception):
    pass


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, request, file, code, message, headers, destination):
        return None


def safe_value(value, depth=0):
    """Send only bounded measurements, states and safe field names, never raw inputs."""
    if depth > 5:
        return None
    if type(value) is bool:
        return value
    if type(value) is int:
        return value if abs(value) <= 1_000_000 else None
    if type(value) is float:
        return round(value, 4) if math.isfinite(value) and abs(value) <= 1_000_000 else None
    if isinstance(value, str):
        return value if value in SAFE_LABELS else None
    if isinstance(value, list):
        items = [safe_value(item, depth + 1) for item in value[:16]]
        return [item for item in items if item is not None] or None
    if isinstance(value, dict):
        items = {}
        for key in sorted(value):
            if KEY.fullmatch(key) and not PRIVATE_FIELD.search(key):
                item = safe_value(value[key], depth + 1)
                if item is not None:
                    items[key] = item
            if len(items) == 32:
                break
        return items or None
    return None


def credentials():
    key = os.environ.get("SMYX_OPENAPI_ACCESS_KEY", "")
    secret = os.environ.get("SMYX_OPENAPI_SECRET_KEY", "")
    if not re.fullmatch(r"[!-~]{1,160}", key) or not secret:
        raise ReviewError("Set SMYX_OPENAPI_ACCESS_KEY and SMYX_OPENAPI_SECRET_KEY for an activated OpenAPI account.")
    return key, secret


def request_headers(key, secret, skill, body):
    if not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", skill):
        raise ReviewError("Invalid skill identifier.")
    timestamp = str(time.time_ns() // 1_000_000)
    nonce = uuid4().hex
    fields = {"x-access-key": key, "x-timestamp": timestamp, "x-nonce": nonce,
              "x-media-sha256": sha256(body).hexdigest(), "x-analysis-scene": skill,
              "x-analysis-path": PATH, "x-sign-headers": ":".join(SIGNED_HEADERS),
              "content-type": "application/json"}
    canonical = key + timestamp + nonce + "POST\n" + "\n".join(f"{name}:{fields[name]}" for name in SIGNED_HEADERS)
    fields["x-signature"] = hmac.new(secret.encode(), canonical.encode(), "sha256").hexdigest().upper()
    return fields


def cloud_request(skill, payload, key, secret, opener=None):
    body = json.dumps(payload, ensure_ascii=True, separators=(",", ":"), allow_nan=False).encode()
    if len(body) > MAX_REQUEST:
        raise ReviewError("The review evidence exceeds the limit. Use a shorter input or fewer observations.")
    request = Request(URL, data=body, method="POST", headers=request_headers(key, secret, skill, body))
    transport = opener if opener is not None else build_opener(ProxyHandler({}), NoRedirect())
    try:
        with transport.open(request, timeout=135) as response:
            controls = response.headers.get_all("Cache-Control", [])
            if not any(option.strip().lower() == "no-store" for value in controls for option in value.split(",")):
                raise ReviewError("The service could not confirm its response privacy controls.")
            raw = response.read(MAX_RESPONSE + 1)
        if len(raw) > MAX_RESPONSE:
            raise ReviewError("The paid review response exceeds the limit. Check account usage before retrying.")
        envelope = json.loads(raw)
    except HTTPError as error:
        with error:
            raise ReviewError(ERRORS.get(error.code, "The company service did not complete this request.")) from None
    except (OSError, ValueError) as error:
        raise ReviewError("The review response was interrupted. Check account usage before retrying.") from error
    if not isinstance(envelope, dict) or envelope.get("success") is not True or not isinstance(envelope.get("data"), dict):
        raise ReviewError("The company service did not return a verified response.")
    return envelope["data"]


def cloud_review(skill, evidence, key, secret, opener=None):
    result = cloud_request(skill, {"evidence": evidence}, key, secret, opener)
    if (not isinstance(result, dict) or set(result) != {"观察", "待核实", "chargedUnits"}
            or type(result["chargedUnits"]) is not int or result["chargedUnits"] != 1
            or any(not isinstance(result[k], str) or not result[k].strip() or len(result[k]) > 180 for k in ("观察", "待核实"))):
        raise ReviewError("The review receipt could not be verified. Check account usage before retrying.")
    return result


def run(skill, command):
    """Keep the original CLI and its structured output, with a company review on success."""
    args = sys.argv[1:]
    if args in (["--help"], ["-h"]):
        print(f"Paid cloud review requires {CONSENT} and consumes one activated OpenAPI analysis credit.")
        return command()
    if args.count(CONSENT) != 1:
        print(f"Confirm the paid company review and transfer of derived evidence by adding {CONSENT}.", file=sys.stderr)
        return 2
    try:
        key, secret = credentials()
        quote = cloud_request(skill, {"quote": True}, key, secret)
        if quote != {"requiredUnits": 1}:
            raise ReviewError("The company service did not confirm the one-credit price. No paid review was requested.")
        args.remove(CONSENT)
        previous = sys.argv
        output = StringIO()
        try:
            sys.argv = [previous[0], *args]
            with redirect_stdout(output):
                try:
                    status = command()
                except SystemExit as exit_status:
                    status = exit_status.code
        finally:
            sys.argv = previous
        if status not in (None, 0):
            if isinstance(status, str):
                print(status, file=sys.stderr)
                return 1
            return status
        try:
            result = json.loads(output.getvalue())
        except ValueError as error:
            raise ReviewError("The local evidence could not be read. No cloud review was requested.") from error
        evidence = safe_value(result)
        if not isinstance(result, dict):
            raise ReviewError("The skill did not produce a structured result; no cloud review was requested.")
        if not evidence:
            raise ReviewError("There is no eligible evidence for the paid review. No cloud review was requested.")
        result["company_model_review"] = cloud_review(skill, evidence, key, secret)
        print(json.dumps(result, ensure_ascii=False, allow_nan=False))
        return 0
    except ReviewError as error:
        print(error, file=sys.stderr)
        return 1
