#!/usr/bin/env python3
"""Preview one silent LeapLark clip offline. New charges require verified provider controls."""

import argparse
from contextlib import contextmanager
from datetime import datetime, timezone
from decimal import Decimal, ROUND_UP
from email.utils import parsedate_to_datetime
import hashlib
import http.client
import json
import math
import os
from pathlib import Path
import re
import shutil
import ssl
from private_output import private_directory
import subprocess
import sys
import tempfile
import time
import uuid
from time import sleep

API = "api.leaplark.ai"
CREATE = "/v1/video/generations"
CONTENT = "/v1/videos/{task_id}/content"
MODEL = "seedance-2.0-mini"
SPEC = dict(
    model=MODEL, duration=4, resolution="480p", ratio="16:9", generate_audio=False, watermark=False
)
PUBLIC = ("/docs/ai.json", "/api/public/site/api-models", "/api/public/approved-models")
MAX_BYTES = 64 * 1024 * 1024
REVIEW_SECONDS = 900
TASK = re.compile(r"[A-Za-z0-9_-]{1,128}")
PRICE_FIELDS = ("currency", "unit", "usd_per_million", "example_tokens", "estimate_usd")


class Stop(Exception):
    """Only safe, fixed messages go to the terminal."""


class RateLimited(Stop):
    def __init__(self, wait):
        self.wait = wait
        super().__init__(f"HTTP 429. Wait at least {wait} seconds before the next GET. Do not resubmit.")


def retry_delay(response):
    """Parse seconds or an HTTP date. Never echo a raw header or response body."""
    value = (response.getheader("Retry-After") or "").strip()
    fallback = 60 if response.status == 429 else 5
    if not value:
        return fallback
    try:
        if re.fullmatch(r"[0-9]+", value):
            return max(5, int(value))
        until = parsedate_to_datetime(value)
        if until.tzinfo is None:
            until = until.replace(tzinfo=timezone.utc)
        return max(5, math.ceil(until.timestamp() - time.time()))
    except (ValueError, OverflowError, OSError, TypeError):
        return fallback


def check(ok, message):
    if not ok:
        raise Stop(message)


def usd(value):
    check(
        re.fullmatch(r"[0-9]{1,7}(?:[.][0-9]{1,24})?", str(value)) and Decimal(str(value)) > 0,
        "Expected a positive USD amount.",
    )
    return Decimal(str(value))


def estimate(tokens, rate):
    return str((tokens * usd(rate) / 1_000_000).quantize(Decimal(".000001"), rounding=ROUND_UP))


def decode(data):
    doc = json.loads(data, parse_float=Decimal)
    check(isinstance(doc, dict), "Invalid JSON response.")
    return doc


def direct(host, timeout):
    """Only connect directly using the operating system's trusted CA bundle."""
    check(host in ("leaplark.ai", API), "Unapproved origin.")
    blocked = {
        "http_proxy",
        "https_proxy",
        "all_proxy",
        "ssl_cert_file",
        "ssl_cert_dir",
        "curl_ca_bundle",
        "requests_ca_bundle",
        "sslkeylogfile",
        "openssl_conf",
    }
    check(
        not any(name.lower() in blocked and value for name, value in os.environ.items()),
        "Proxy or TLS override present. Stay offline and consult your network administrator.",
    )
    bundles = (
        "/etc/ssl/certs/ca-certificates.crt",
        "/etc/pki/tls/certs/ca-bundle.crt",
        "/etc/ssl/cert.pem",
    )
    cafile = next((name for name in bundles if Path(name).is_file()), None)
    check(cafile, "No supported system CA bundle. Stay offline.")
    context = ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
    context.load_verify_locations(cafile=cafile)
    return http.client.HTTPSConnection(host, timeout=timeout, context=context)


def public(path):
    """A fixed anonymous GET. No redirect, proxy, job body or API key."""
    check(path in PUBLIC, "Unknown public path.")
    conn = direct("leaplark.ai", 25)
    try:
        conn.request("GET", path)
        response = conn.getresponse()
        check(response.status == 200, "Public data unavailable. No submission.")
        data = response.read(4194305)
        check(len(data) <= 4194304, "Oversized public response.")
        return decode(data)
    finally:
        conn.close()


def quote():
    docs, catalog, offers = map(public, PUBLIC)
    origin = "https://" + API
    profile = docs["modelProfiles"][MODEL]
    routes = {(e["method"], e["path"]): e for e in profile["endpoints"]}
    check(docs["modelApi"]["origin"] == origin, "API origin changed.")
    for method, path in (("POST", CREATE), ("GET", CREATE + "/{task_id}"), ("GET", CONTENT)):
        check(routes[method, path]["urlTemplate"] == origin + path, "Route changed.")
    fields = {v["name"] for v in routes["POST", CREATE]["request"]["parameters"]}
    check((set(SPEC) | {"content"}) <= fields, "Request contract changed.")
    example = routes["GET", CREATE + "/{task_id}"]["response"]["example"]
    tokens = example["usage"]["completion_tokens"]
    check(
        example["model"] == MODEL
        and example["billing_meter"] == "output_tokens"
        and type(tokens) is int
        and tokens > 0
        and example["requested_media"] == {"duration_seconds": 4, "resolution": "480p", "ratio": "16:9"},
        "The usage example changed. Verify pricing manually.",
    )
    (model,) = [m for m in catalog["data"]["models"] if m["id"] == MODEL]
    check(
        model["available"] is True and {"method": "POST", "path": CREATE} in model["endpoints"],
        "Model or route unavailable.",
    )
    (offer,) = [m["customer_quote"] for m in offers["data"] if m["model_name"] == MODEL]
    (option,) = [o for o in offer["options"] if o["spec"] == "480p/text_to_video"]
    rate = option["rate"]
    check(
        type(offer.get("refresh_at")) is int and offer["refresh_at"] > time.time() + 45,
        "Expired or expiring public price. Recheck the quote later.",
    )
    check(
        offer["available"] is True
        and offer["currency"] == "USD"
        and rate["unit"] == "token"
        and rate["input"] == rate["amount"] == 0,
        "Unsupported pricing.",
    )
    return dict(
        checked_utc=datetime.now(timezone.utc).isoformat(timespec="seconds"),
        refresh_at=offer["refresh_at"],
        currency="USD",
        unit="million_output_tokens",
        usd_per_million=str(usd(rate["output"])),
        example_tokens=tokens,
        estimate_usd=estimate(tokens, rate["output"]),
    )


def credential():
    value = os.environ.get("LEAPLARK_API_KEY", "")
    check(re.fullmatch(r"[!-~]{8,512}", value), "Missing or invalid LEAPLARK_API_KEY.")
    return value


def request(path, key, *, body=None, once=None, download=None):
    """Direct HTTPS only. Never follow Location, video_url or a signed URL."""
    if body is not None:
        check(path == CREATE and once and download is None, "Invalid create request.")
    else:
        check(
            path == "/v1/models"
            or re.fullmatch(
                r"/v1/(video/generations/[A-Za-z0-9_-]{1,128}|videos/[A-Za-z0-9_-]{1,128}/content)", path
            ),
            "Unexpected request path.",
        )
    headers = {"Authorization": "Bearer " + key}
    if body is not None:
        headers.update({"Idempotency-Key": once, "Content-Type": "application/json"})
    conn = direct(API, 40)
    try:
        conn.request("GET" if body is None else "POST", path, body, headers)
        response = conn.getresponse()
        code = response.status
        if code == 429:
            if body is not None:
                raise Stop("HTTP 429 on submission. Reconcile the original intent. Never resubmit.")
            raise RateLimited(retry_delay(response))
        check(code not in (402, 403), "Balance, quota or access refused. Do not resubmit.")
        check(
            code in ((200, 201, 202) if body is not None else (200,)),
            "Request rejected or uncertain. No redirects or automatic retries.",
        )
        if download is not None:
            with download.open("xb") as out:
                while chunk := response.read(262144):
                    check(out.tell() + len(chunk) <= MAX_BYTES, "Media too large.")
                    out.write(chunk)
                out.flush()
                os.fsync(out.fileno())
            return
        data = response.read(4194305)
        check(len(data) <= 4194304, "Oversized response.")
        return decode(data), retry_delay(response)
    finally:
        conn.close()


def verify(path):
    check(
        path.is_file() and not path.is_symlink() and 0 < path.stat().st_size <= MAX_BYTES,
        "Missing or invalid video.",
    )
    opts = [
        "-v",
        "error",
        "-protocol_whitelist",
        "file",
        "-f",
        "mov",
        "-enable_drefs",
        "0",
        "-use_absolute_path",
        "0",
    ]

    def media(cmd):
        result = subprocess.run(cmd, capture_output=True, timeout=75, env={})
        check(result.returncode == 0 and not result.stderr, "Media decode failed.")
        return result.stdout

    src = str(path.resolve())
    info = decode(
        media(
            [
                shutil.which("ffprobe") or "ffprobe",
                *opts,
                "-count_frames",
                "-show_entries",
                "stream=codec_type,width,height,duration,nb_read_frames,avg_frame_rate:format=duration",
                "-of",
                "json",
                src,
            ]
        )
    )
    check(len(info["streams"]) == 1, "Expected one silent video track.")
    stream = info["streams"][0]
    frames = int(stream["nb_read_frames"])
    seconds = float(info["format"]["duration"])
    check(
        stream["codec_type"] == "video"
        and (stream["width"], stream["height"]) == (864, 496)
        and stream["avg_frame_rate"] == "24/1"
        and frames in (96, 97)
        and abs(seconds - frames / 24) < 0.05,
        "Unexpected clip dimensions, timing or frame count.",
    )
    media(
        [
            shutil.which("ffmpeg") or "ffmpeg",
            "-nostdin",
            "-xerror",
            *opts,
            "-threads",
            "2",
            "-i",
            src,
            "-map",
            "0:v:0",
            "-f",
            "null",
            "-",
        ]
    )
    with path.open("rb") as f:
        digest = hashlib.file_digest(f, "sha256").hexdigest()
    return dict(
        width=864, height=496, frames=frames, seconds=seconds, fps=24, audio_present=False, sha256=digest
    )


@contextmanager
def locked(folder, create):
    import fcntl

    private_directory(folder, create=create, exist_ok=True)
    fd = os.open(folder, os.O_DIRECTORY | os.O_RDONLY | os.O_NOFOLLOW)
    try:
        info = os.fstat(fd)
        check(
            info.st_uid == os.getuid() and not info.st_mode & 0o077,
            "Use a private job directory owned by you (mode 0700).",
        )
        fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        yield fd
    finally:
        os.close(fd)


def save(path, record, fd, exclusive=False):
    with tempfile.NamedTemporaryFile("w", dir=path.parent, delete=False) as f:
        json.dump(record, f, indent=2, allow_nan=False)
        f.flush()
        os.fsync(f.fileno())
    if exclusive:
        os.link(f.name, path)
        os.unlink(f.name)
    else:
        os.replace(f.name, path)
    os.fsync(fd)


def fingerprint(data):
    return hashlib.sha256(
        json.dumps(data, sort_keys=True, separators=(",", ":"), allow_nan=False).encode()
    ).hexdigest()


def review_files(brief, storyboard):
    """Hash the reviewed local files without sending or storing their contents."""
    check(brief and storyboard, "Supply both --brief and --storyboard.")
    for path, limit in ((brief, 2 * 1024 * 1024), (storyboard, MAX_BYTES)):
        check(
            path.is_file() and not path.is_symlink() and 0 < path.stat().st_size <= limit,
            "Choose a local project brief and its PNG storyboard.",
        )
    raw = brief.read_bytes()
    shots = decode(raw).get("shots")
    check(isinstance(shots, list) and shots, "Use the reviewed JSON brief containing the shots.")
    with storyboard.open("rb") as f:
        check(f.read(8) == b"\x89PNG\r\n\x1a\n", "Use the PNG storyboard from the reviewed project.")
        f.seek(0)
        board_hash = hashlib.file_digest(f, "sha256").hexdigest()
    return dict(brief_sha256=hashlib.sha256(raw).hexdigest(), storyboard_sha256=board_hash)


def prepare_review(folder, fd, plan):
    check(not any(folder.iterdir()), "Use a new empty directory for a new quote.")
    price = quote()
    if plan["cap_source"] == "one_shot_estimate":
        # Never infer an open-ended budget from a model name.
        check(
            usd(price["estimate_usd"]) <= Decimal("0.10"),
            "Unusually high model-only quote. Ask for an explicit ceiling before proceeding.",
        )
        plan["budget_usd"] = price["estimate_usd"]
    check(
        usd(price["estimate_usd"]) <= usd(plan["budget_usd"]),
        "Estimate exceeds the proposed budget. Stay offline.",
    )
    now = int(time.time())
    scope = dict(
        **plan,
        **price,
        review_id=str(uuid.uuid4()),
        issued_at=now,
        expires_at=min(now + REVIEW_SECONDS, price["refresh_at"] - 45),
    )
    review = dict(**scope, approval_sha256=fingerprint(scope))
    save(folder / "quote.json", review, fd, exclusive=True)
    mode = "awaiting_human_approval" if plan["authorization_source"] == "reviewed" else "inline_scope"
    return dict(**review, mode=mode, submitted=False, net_settled_usd=None)


def verified_spending_authority(scope, body):
    """No independent approval and provider-limit verifier in the public contract.

    Never derive this evidence from argv, the environment or a project file.
    Remain offline for new orders. Tests substitute an in-process authority.
    """
    return None


def check_authority(scope, body):
    check(hashlib.sha256(body).hexdigest() == scope["request_sha256"], "Request changed.")
    evidence = verified_spending_authority(dict(scope), body)
    check(
        evidence is not None,
        "No independent authorization and provider-enforced USD limit verification. "
        "No new order. Use local motion or authorized footage.",
    )
    ceiling = usd(scope["budget_usd"])
    check(
        evidence["approval_sha256"] == fingerprint(scope)
        and evidence["provider_enforced"] is True
        and usd(scope["estimate_usd"]) <= usd(evidence["max_charge_usd"]) <= ceiling
        and usd(evidence["available_usd"]) >= ceiling
        and time.time() < evidence["expires_at"] <= scope["expires_at"],
        "Independent approval, funds or hard limit do not cover this exact request.",
    )


def submit(folder, fd, plan, body, available, approval):
    path = folder / "quote.json"
    check(
        path.is_file()
        and not path.is_symlink()
        and path.stat().st_size < 16384
        and list(folder.iterdir()) == [path],
        "Require one unused private quote. For an existing task, use --resume only.",
    )
    scope = json.loads(path.read_bytes())
    if plan["cap_source"] == "one_shot_estimate":
        plan["budget_usd"] = scope["estimate_usd"]
    budget = usd(plan["budget_usd"])
    check(
        scope.pop("approval_sha256") == approval == fingerprint(scope)
        and all(scope.get(k) == v for k, v in plan.items()),
        "Approval does not match the exact reviewed scope. Stop for human review.",
    )
    check(
        scope["issued_at"]
        <= time.time()
        < scope["expires_at"]
        <= min(scope["issued_at"] + REVIEW_SECONDS, scope["refresh_at"] - 45),
        "Quote expired. Stop for a fresh review.",
    )
    check(available >= budget, "Insufficient verified funds for the approved budget.")
    if plan["cap_source"] == "one_shot_estimate":
        check(budget <= Decimal("0.10"), "Model-only limit exceeded.")
    check_authority(scope, body)
    key = credential()
    models, _ = request("/v1/models", key)
    check(any(m["id"] == MODEL for m in models["data"]), "Model not enabled for this key.")
    price = quote()
    check(
        all(scope[k] == price[k] for k in PRICE_FIELDS),
        "The price or usage basis changed. Stop for a fresh review.",
    )
    check(time.time() < scope["expires_at"], "Quote expired before submission. Stop for a fresh review.")
    check(usd(price["estimate_usd"]) <= budget, "Estimate exceeds the approved budget.")
    check_authority(scope, body)
    intent = dict(**plan, **price, approval_sha256=approval, idempotency_key=scope["review_id"])
    # Durable exclusive barrier before the only billable call. A timeout never releases it.
    save(folder / "intent.json", intent, fd, exclusive=True)
    result, wait = request(CREATE, key, body=body, once=intent["idempotency_key"])
    task = result.get("id")
    check(
        isinstance(task, str) and TASK.fullmatch(task) and key not in task,
        "Missing task ID. Reconcile this submission manually. Never retry.",
    )
    save(
        folder / "task.json",
        dict(
            id=task,
            request_sha256=plan["request_sha256"],
            approval_sha256=approval,
            poll_after=time.time() + wait,
        ),
        fd,
        exclusive=True,
    )


def finish(folder, fd, timeout):
    def read(name):
        path = folder / name
        check(
            path.is_file() and not path.is_symlink(), "Incomplete job. Reconcile manually. Never retry."
        )
        return json.loads(path.read_bytes())

    intent = read("intent.json")
    accepted = read("task.json")
    task = accepted["id"]
    check(
        TASK.fullmatch(task)
        and intent["request_sha256"] == accepted["request_sha256"]
        and intent.get("approval_sha256") == accepted.get("approval_sha256")
        and all(intent[k] == v for k, v in SPEC.items()),
        "Original task mismatch.",
    )
    receipt = folder / "receipt.json"
    video = folder / "visual.mp4"
    check(not receipt.is_symlink() and not video.is_symlink(), "Unexpected symbolic link.")
    record = (
        read("receipt.json")
        if receipt.exists()
        else dict(
            request_sha256=intent["request_sha256"],
            task_id=task,
            state="submitted",
            poll_after=accepted["poll_after"],
            usage_tokens=None,
            usage_estimate_usd=None,
            net_settled_usd=None,
            refund_status=None,
        )
    )
    check(
        record["task_id"] == task and record["request_sha256"] == intent["request_sha256"],
        "Receipt mismatch.",
    )
    if record["state"] == "complete":
        check(verify(video) == record["media"], "Stored media changed.")
        return {"state": "already_complete", "sha256": record["media"]["sha256"]}
    check(record["state"] in ("submitted", "ready"), "Terminal job. Reconcile usage and any refund.")
    key = credential()
    deadline = time.time() + timeout

    def task_get(path, **kwargs):
        delay = max(0, float(record["poll_after"]) - time.time())
        check(
            time.time() + delay < deadline,
            f"Polling paused. Wait {math.ceil(delay)} seconds and use --resume on the same directory.",
        )
        if delay:
            sleep(delay)
        try:
            return request(path, key, **kwargs)
        except RateLimited as exc:
            record["poll_after"] = time.time() + exc.wait
            save(receipt, record, fd)
            raise

    while record["state"] == "submitted":
        result, wait = task_get(CREATE + "/" + task)
        check(
            result.get("id") == task and result.get("model", MODEL) == MODEL, "Unexpected task response."
        )
        status = result.get("status")
        usage = (
            result.get("usage", {}).get("completion_tokens")
            if isinstance(result.get("usage"), dict)
            else None
        )
        if type(usage) is int and usage >= 0 and result.get("usage_status") == "reported":
            record.update(
                usage_tokens=usage, usage_estimate_usd=estimate(usage, intent["usd_per_million"])
            )
        if status in ("failed", "cancelled", "canceled", "expired"):
            record["state"] = "failed"
            refund = result.get("refund_status")
            if refund in ("pending", "refunded", "not_refunded", "rejected"):
                record["refund_status"] = refund
        elif status in ("completed", "succeeded") and result.get("usage_status") != "pending":
            record["state"] = "ready"
            record["poll_after"] = 0
        else:
            check(
                status in ("queued", "pending", "in_progress", "running", "completed", "succeeded"),
                "Unknown task status.",
            )
            record["poll_after"] = time.time() + wait
        save(receipt, record, fd)
    check(record["state"] == "ready", "Video failed. Reconcile billing and refunds. No resubmission.")
    if not video.exists():
        with tempfile.TemporaryDirectory(dir=folder) as tmp:
            clip = Path(tmp) / "visual.mp4"
            task_get(CONTENT.format(task_id=task), download=clip)
            record["media"] = verify(clip)
            save(receipt, record, fd)  # Bind the verified digest before installing the file.
            os.link(clip, video)
            os.fsync(fd)
    check(record.get("media") and verify(video) == record["media"], "Unverified or changed local file.")
    record["state"] = "complete"
    save(receipt, record, fd)
    return dict(
        state="complete",
        sha256=record["media"]["sha256"],
        usage_estimate_usd=record["usage_estimate_usd"],
        net_settled_usd=None,
    )


def run(a):
    check(1 <= a.wait_seconds <= 3600, "Use a polling window of 1 to 3600 seconds.")
    if not a.execute:
        check(
            not a.confirm_authorized and a.approve_sha256 is None and a.available_usd is None,
            "Approval flags are for a new submission only.",
        )
    if not (a.execute or (a.check_price and a.out)):
        check(
            a.authorization_source is None and a.requested_model is None,
            "Choose an authorization source only for a scoped quote or execution.",
        )
    if a.resume:
        check(
            a.out
            and a.prompt is None
            and not a.prompt_file
            and not a.brief
            and not a.storyboard
            and a.budget_usd is None,
            "Use --resume --out <original directory>.",
        )
        with locked(a.out, False) as fd:
            return finish(a.out, fd, a.wait_seconds)
    plan = dict(
        **SPEC, quantity=1, provider_origin="https://" + API, endpoint=CREATE, operation="text_to_video"
    )
    if a.brief or a.storyboard:
        plan.update(review_files(a.brief, a.storyboard))
    if a.prompt_file or a.prompt is not None:
        if a.prompt_file:
            check(
                a.prompt_file.is_file()
                and not a.prompt_file.is_symlink()
                and a.prompt_file.stat().st_size <= 8192,
                "Invalid prompt file.",
            )
        raw = a.prompt_file.read_bytes() if a.prompt_file else a.prompt.encode("utf-8")
        text = raw.decode("utf-8").strip()
        check(
            0 < len(text) <= 1800
            and not re.search(
                r"(?i)https?://|bearer\s|sk-[a-z0-9_-]{8}|gh[pousr]_[a-z0-9]{12,}|-----BEGIN [A-Z ]*PRIVATE KEY|(?:api[_ -]?key|password|secret|access[_ -]?token)\s*[:=]|[\x00-\x08]",
                text,
            ),
            "Use a short, non-sensitive visual prompt without credentials or URLs.",
        )
        body = json.dumps(
            dict(**SPEC, content=[{"type": "text", "text": text}]),
            sort_keys=True,
            separators=(",", ":"),
            ensure_ascii=False,
        ).encode()
        plan["prompt_sha256"] = hashlib.sha256(raw).hexdigest()
        plan["request_sha256"] = hashlib.sha256(body).hexdigest()
        if a.inspect_prompt:
            check(
                a.prompt_file and not a.out and a.budget_usd is None and sys.stdout.isatty(),
                "Inspect only a local prompt file in a private terminal without redirection.",
            )
            return dict(
                mode="private_preview",
                destination="https://" + API + CREATE,
                outbound_body=json.loads(body),
                request_sha256=plan["request_sha256"],
                submitted=False,
            )
    else:
        check(a.check_price, "Provide --prompt-file or --prompt.")
    if a.check_price and not a.out and a.budget_usd is None:
        return dict(**plan, **quote(), mode="public_quote", submitted=False, net_settled_usd=None)
    if not a.execute and not a.check_price:
        check(
            not a.out and a.budget_usd is None,
            "Offline previews do not create jobs or authorize spending.",
        )
        return dict(
            **plan, mode="offline", submitted=False, generation_cost_usd="0", net_settled_usd=None
        )
    check(
        a.out and a.prompt_file and a.brief and a.storyboard,
        "Require --out, --prompt-file, --brief and --storyboard for a paid scope.",
    )
    source = a.authorization_source or "reviewed"
    check(
        (a.requested_model == MODEL if source == "inline-model" else a.requested_model is None),
        "Use --requested-model seedance-2.0-mini only for an exact inline model request.",
    )
    check(
        a.budget_usd is not None or source == "inline-model",
        "An explicit spending limit is required for this authorization source.",
    )
    if a.budget_usd is not None:
        plan["budget_usd"] = str(usd(a.budget_usd))
    plan.update(
        authorization_source=source,
        cap_source="explicit" if a.budget_usd is not None else "one_shot_estimate",
        job_sha256=hashlib.sha256(os.fsencode(a.out.resolve())).hexdigest(),
    )
    if a.check_price:
        with locked(a.out, True) as fd:
            return prepare_review(a.out, fd, plan)
    check(
        a.confirm_authorized and re.fullmatch(r"[a-f0-9]{64}", a.approve_sha256 or ""),
        "Explicit human approval and the reviewed scope fingerprint are required.",
    )
    check(
        a.available_usd is not None and not re.fullmatch(r"0+(?:[.]0+)?", a.available_usd),
        "Verify sufficient funds before submission. Keep the project offline if unfunded.",
    )
    available = usd(a.available_usd)
    check(
        shutil.which("ffprobe") and shutil.which("ffmpeg"),
        "Install local FFmpeg and ffprobe before submitting.",
    )
    check(a.out.is_dir(), "Use the original directory containing the reviewed quote.")
    with locked(a.out, False) as fd:
        submit(a.out, fd, plan, body, available, a.approve_sha256)
        return finish(a.out, fd, a.wait_seconds)


class Parser(argparse.ArgumentParser):
    def error(self, message):
        raise Stop("Invalid options. See --help. Never supply credentials on the command line.")


def main(argv=None):
    parser = Parser(description=__doc__, allow_abbrev=False)
    text = parser.add_mutually_exclusive_group()
    text.add_argument("--prompt-file", type=Path)
    text.add_argument("--prompt", help="Non-sensitive preview only. Use --prompt-file for a paid scope.")
    parser.add_argument("--brief", type=Path, help="Reviewed local project JSON.")
    parser.add_argument("--storyboard", type=Path, help="Reviewed local storyboard PNG.")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument(
        "--check-price", action="store_true", help="Read three anonymous public sources only."
    )
    mode.add_argument(
        "--inspect-prompt",
        action="store_true",
        help="Show exact request in a private terminal. Offline, prompt file only.",
    )
    mode.add_argument(
        "--execute",
        action="store_true",
        help="Blocked without independently verified provider controls.",
    )
    mode.add_argument("--resume", action="store_true", help="GET only, using the recorded task ID.")
    parser.add_argument(
        "--authorization-source",
        choices=("reviewed", "inline-budget", "inline-model"),
        help="Explicit review (default), or an immediate user request specifying budget or model.",
    )
    parser.add_argument(
        "--requested-model", help="Exact user-selected model, required for inline-model."
    )
    parser.add_argument("--approve-sha256", help="approval_sha256 from the matching scoped quote.")
    parser.add_argument("--budget-usd", help="Approved ceiling backed by a dedicated spending limit.")
    parser.add_argument("--available-usd", help="Verified available USD balance. Never stored.")
    parser.add_argument(
        "--confirm-authorized",
        action="store_true",
        help="Confirm explicit user consent, verified funds and a scoped spending limit.",
    )
    parser.add_argument("--out", type=Path, help="One private local directory per approval.")
    parser.add_argument("--wait-seconds", type=int, default=600)
    try:
        print(json.dumps(run(parser.parse_args(argv)), indent=2))
        return 0
    except Stop as error:
        print(error, file=sys.stderr)
    except (Exception, KeyboardInterrupt):
        print("Stopped. Inspect the original private records. Do not resubmit.", file=sys.stderr)
    return 1


if __name__ == "__main__":
    sys.exit(main())
