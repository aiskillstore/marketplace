#!/usr/bin/env python3
"""PolyLark client for Python 3.10+. No dependencies or local credential store."""
import argparse
from contextlib import contextmanager
import http.client
import json
import os
from pathlib import Path
import re
import stat
import sys
import tempfile
import wave


VERSION = "1.0.1"
MIB = 1024 * 1024
MODE = r"[a-zA-Z][a-zA-Z0-9_-]{0,63}"
LANG = r"[a-zA-Z]{2,8}(?:-[a-zA-Z0-9]{1,8}){0,3}"
VERSIONS = ("2025-11-25", "2025-06-18", "2025-03-26")


class ClientError(Exception):
    """Only fixed messages or short error codes are safe to print."""


def error_code(data, fallback):
    value = data.get("error") if isinstance(data, dict) else None
    if isinstance(value, dict):
        value = value.get("code")
    return value if isinstance(value, str) and re.fullmatch("[a-zA-Z_][a-zA-Z_0-9]{0,63}", value) else fallback


def read_json(response):
    raw = response.read(MIB + 1)
    if len(raw) > MIB:
        raise ClientError("Response too large")
    try:
        data = json.loads(raw)
    except (ValueError, RecursionError):
        raise ClientError("Invalid JSON response") from None
    if not isinstance(data, dict):
        raise ClientError("Invalid response")
    return data


@contextmanager
def request(path, token, body=None, headers=None):
    # HTTPSConnection sends to this host only. No proxy, redirect or retry logic.
    connection = http.client.HTTPSConnection("polylark.com", timeout=180)
    try:
        fields = {"Accept": "application/json", "User-Agent": "polylark-skill/" + VERSION, **(headers or {})}
        if token:
            fields["Authorization"] = "Bearer " + token
        connection.request("GET" if body is None else "POST", "/mcp" + path, body, fields)
        with connection.getresponse() as response:
            if not 200 <= response.status < 300:
                message = f"HTTP {response.status}"
                if response.getheader("Content-Type", "").lower().startswith("application/json"):
                    message = error_code(read_json(response), message)
                raise ClientError(message)
            yield response
    finally:
        connection.close()


def tool(token, name, arguments):
    def rpc(method, params, request_id=None, version=None):
        payload = {"jsonrpc": "2.0", "method": method, "params": params}
        headers = {"Content-Type": "application/json", "Accept": "application/json, text/event-stream"}
        if version:
            headers["MCP-Protocol-Version"] = version
        if request_id is not None:
            payload["id"] = request_id
        with request("", token, json.dumps(payload).encode(), headers) as response:
            if request_id is None:
                return
            data = read_json(response)
        if data.get("jsonrpc") != "2.0" or data.get("id") != request_id or not isinstance(data.get("result"), dict):
            raise ClientError("MCP request failed")
        return data["result"]

    init = rpc("initialize", {"protocolVersion": VERSIONS[0], "capabilities": {},
                              "clientInfo": {"name": "polylark-skill", "version": VERSION}}, 1)
    version = init.get("protocolVersion")
    if version not in VERSIONS:
        raise ClientError("Unsupported MCP protocol")
    rpc("notifications/initialized", {}, version=version)
    result = rpc("tools/call", {"name": "polylark_" + name, "arguments": arguments}, 2, version)
    out = result.get("structuredContent")
    if result.get("isError") or not isinstance(out, dict) or "error" in out:
        raise ClientError(error_code(out, "Tool call failed"))
    return out


def live_catalog():
    """Fetch data only. Remote fields cannot change the network destination or run code."""
    with request("/v1/catalog", None, headers={"Cache-Control": "no-cache"}) as response:
        if response.status != 200 or response.getheader("Content-Type", "").split(";")[0].lower() != "application/json":
            raise ClientError("Expected the current PolyLark catalog")
        data = read_json(response)
    invalid = "Invalid or incompatible PolyLark catalog"
    if type(data.get("contract")) is not int or data["contract"] != 1:
        raise ClientError(invalid)
    modes, upload = data.get("modes"), data.get("upload")
    if not isinstance(modes, dict) or not modes or not isinstance(upload, dict):
        raise ClientError(invalid)
    threshold, chunk = upload.get("threshold_bytes"), upload.get("chunk_bytes")
    if type(threshold) is not int or type(chunk) is not int or not 0 < chunk <= threshold <= 64 * MIB:
        raise ClientError(invalid)
    for mode, spec in modes.items():
        if (not re.fullmatch(MODE, mode) or not isinstance(spec, dict)
                or spec.get("kind") not in ("document", "image", "audio", "video")):
            raise ClientError(invalid)
        for field, pattern in (("formats", r"[a-z0-9]{1,16}"), ("sources", LANG), ("targets", LANG)):
            values = spec.get(field)
            if not isinstance(values, list) or not values or any(
                    not isinstance(v, str) or not re.fullmatch(pattern, v) for v in values):
                raise ClientError(invalid)
        for field in ("max_mib", "max_targets"):
            if type(spec.get(field)) is not int or not 0 < spec[field] <= 2**31:
                raise ClientError(invalid)
        if "max_seconds" in spec and (type(spec["max_seconds"]) not in (int, float)
                                      or not 0 < spec["max_seconds"] <= 2**31):
            raise ClientError(invalid)
        if "pcm16_mono_hz" in spec and (spec["kind"] != "audio" or type(spec["pcm16_mono_hz"]) is not int
                                        or not 0 < spec["pcm16_mono_hz"] <= 384000):
            raise ClientError(invalid)
    return modes, threshold, chunk


def wav_help(rate):
    return (f"Use mono {rate} Hz PCM16 WAV. If conversion is authorized, "
            f"convert locally with ffmpeg -n -i INPUT -vn -ac 1 -ar {rate} -c:a pcm_s16le OUTPUT.wav")


def check_audio(file, spec):
    rate = spec.get("pcm16_mono_hz")
    try:
        with wave.open(file, "rb") as wav:
            if rate and (wav.getnchannels(), wav.getsampwidth(), wav.getframerate(), wav.getcomptype()) != (1, 2, rate, "NONE"):
                raise ClientError(wav_help(rate))
            if "max_seconds" in spec and not 0 < wav.getnframes() <= spec["max_seconds"] * wav.getframerate():
                raise ClientError(f"Audio must be nonempty and at most {spec['max_seconds']} seconds")
    except (wave.Error, EOFError, ValueError):
        raise ClientError(wav_help(rate) if rate else "Invalid WAV file") from None
    file.seek(0)


def quote(token, args):
    modes, threshold, chunk_size = live_catalog()
    ext = args.file.suffix.lower().lstrip(".")
    if ext == "jpeg" and not any(ext in spec["formats"] for spec in modes.values()):
        ext = "jpg"
    matches = [name for name, spec in modes.items() if ext in spec["formats"]]
    if not matches:
        if ext in ("mp3", "m4a", "aac", "flac", "opus", "ogg", "aiff"):
            for spec in modes.values():
                if "wav" in spec["formats"] and "pcm16_mono_hz" in spec:
                    raise ClientError(wav_help(spec["pcm16_mono_hz"]))
        raise ClientError("Unsupported format. Run catalog for current options")
    if args.mode is None and len(matches) != 1:
        raise ClientError("Choose --mode from " + ", ".join(matches))
    mode = args.mode if args.mode is not None else matches[0]
    if mode not in matches:
        raise ClientError("Mode unavailable for this format. Run catalog for current options")
    spec = modes[mode]
    source = "auto" if args.source is None else args.source
    if source not in spec["sources"]:
        raise ClientError("Specify a supported --source for this mode")
    targets = args.targets.split(",")
    if (len(set(targets)) != len(targets) or source in targets or len(targets) > spec["max_targets"]
            or any(t not in spec["targets"] for t in targets)):
        raise ClientError("Check target codes and count against the catalog. Use distinct targets different from the source")
    headers = {"Content-Type": "application/octet-stream", "X-Document-Type": ext,
               "X-Translation-Mode": mode, "X-Source": source, "X-Targets": args.targets}
    if args.file.is_symlink() or not args.file.is_file():
        raise ClientError("Choose a regular local file")
    with args.file.open("rb") as file:
        info = os.fstat(file.fileno())
        size = info.st_size
        if not stat.S_ISREG(info.st_mode) or not 0 < size <= spec["max_mib"] * MIB:
            raise ClientError(f"Choose a nonempty {spec['kind']} up to {spec['max_mib']} MiB")
        if spec["kind"] == "audio" and ext == "wav":
            check_audio(file, spec)
        # The v1 service accepts ranges only for video. File contents and
        # video timing are validated at the service before a quote is issued.
        part = chunk_size if spec["kind"] == "video" and size > threshold else size
        if part > 64 * MIB:
            raise ClientError("Single upload exceeds the client memory limit")
        if size > 4096 * part:
            raise ClientError("Too many upload chunks")
        for start in range(0, size, part):
            end = min(start + part, size)
            chunk = file.read(end - start)
            if len(chunk) != end - start or os.fstat(file.fileno()).st_mtime_ns != info.st_mtime_ns:
                raise ClientError("File changed during upload")
            if part != size:
                headers["Content-Range"] = f"bytes {start}-{end-1}/{size}"
            with request("/upload", token, chunk, headers) as response:
                result = read_json(response)
            if end < size:
                handle = result.get("upload_id")
                if (not isinstance(handle, str) or not re.fullmatch(r"[A-Za-z0-9._~-]{1,4096}", handle)
                        or result.get("received") != end or result.get("total") != size):
                    raise ClientError("Invalid upload acknowledgment")
                headers["X-Upload-Id"] = handle
    if not result.get("quote_id") or type(result.get("credits")) is not int or result["credits"] <= 0:
        raise ClientError(error_code(result, "Invalid quote"))
    return result


def download(token, job, output):
    if os.path.lexists(output):
        raise ClientError("Output already exists")
    with request("/files/" + job, token, headers={"Accept": "application/octet-stream"}) as response:
        if response.status != 200 or response.getheader("Content-Type", "").split(";")[0] != "application/octet-stream":
            raise ClientError("Expected a translated file")
        expected = response.getheader("Content-Length")
        if expected is not None and not re.fullmatch(r"[0-9]{1,12}", expected):
            raise ClientError("Invalid download length")
        # Publish the completed file without replacing any concurrent writer.
        with tempfile.TemporaryDirectory(dir=output.parent) as directory:
            temporary = Path(directory) / "result"
            with temporary.open("xb") as file:
                while block := response.read(256 * 1024):
                    file.write(block)
                length = file.tell()
            if not length or (expected is not None and length != int(expected)):
                raise ClientError("Incomplete download")
            if os.name == "nt":
                temporary.rename(output)  # Windows rejects an existing destination.
            else:
                os.link(temporary, output)
    return {"job_id": job, "output": str(output), "bytes": length}


def run(args, token):
    if args.command == "catalog":
        if args.mode is not None and not re.fullmatch(MODE, args.mode):
            raise ClientError("Invalid mode name")
        return tool(None, "catalog", {"mode": args.mode} if args.mode else {})
    # Reject unrelated credentials locally before sending anything.
    if not re.fullmatch(r"plk_[A-Za-z0-9_-]{24}\.[A-Za-z0-9_-]{43}", token):
        raise ClientError("Set POLYLARK_TOKEN privately. Manage access at https://polylark.com/mcp/access")
    if args.command == "balance":
        return tool(token, "balance", {})
    if args.command == "quote":
        return quote(token, args)
    if args.command == "submit":
        if args.confirm_credits <= 0 or not re.fullmatch(r"[A-Za-z0-9._~-]{1,16384}", args.quote_id):
            raise ClientError("Provide a quote ID and its exact positive credit total")
        return tool(token, "submit", {"quote_id": args.quote_id, "confirm_credits": args.confirm_credits})
    if not re.fullmatch(r"j[0-9a-f]{18}", args.job_id):
        raise ClientError("Invalid job ID")
    if args.command == "status":
        return tool(token, "status", {"job_id": args.job_id})
    return download(token, args.job_id, args.output)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    parser.add_argument("--version", action="version", version=VERSION)
    commands = parser.add_subparsers(dest="command", required=True)
    catalog = commands.add_parser("catalog", help="Check formats, language pairs and pricing")
    catalog.add_argument("--mode")
    commands.add_parser("balance", help="Check available credits")
    upload = commands.add_parser("quote", help="Upload a file for a quote without starting translation", allow_abbrev=False)
    upload.add_argument("file", type=Path)
    upload.add_argument("--source", help="Language code, defaults to auto where supported")
    upload.add_argument("--targets", required=True, help="Comma-separated codes, e.g. zh,ja")
    upload.add_argument("--mode", help="Required if multiple modes match the file format")
    submit = commands.add_parser("submit", help="Spend credits on an approved quote", allow_abbrev=False)
    submit.add_argument("quote_id")
    submit.add_argument("--confirm-credits", type=int, required=True, help="Exact approved total")
    commands.add_parser("status", help="Check a submitted job").add_argument("job_id")
    save = commands.add_parser("download", help="Save a result to a new local file")
    save.add_argument("job_id")
    save.add_argument("output", type=Path)
    args = parser.parse_args(argv)
    token = "" if args.command == "catalog" else os.environ.get("POLYLARK_TOKEN", "")
    try:
        result = run(args, token)
        code = 0
    except ClientError as exc:
        result, code = {"error": str(exc)}, 1
    except (OSError, http.client.HTTPException):
        result, code = {"error": "Network or local file operation failed"}, 1
    if code and args.command == "submit":
        result["advice"] = "Check your PolyLark account before retrying an uncertain submission."
    text = json.dumps(result, ensure_ascii=True)
    print(text.replace(token, "[redacted]") if len(token) >= 16 else text)
    return code


if __name__ == "__main__":
    sys.exit(main())
