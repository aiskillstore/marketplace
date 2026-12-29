"""Resolve a shared Kling account and check it without creating a generation task."""
import configparser
import json
import os
import re
import socket
import sys
from pathlib import Path
from urllib import error, request

HOSTS = {"cn": "https://api-beijing.klingai.com", "sg": "https://api-singapore.klingai.com"}


def release_identity():
    text = (Path(__file__).resolve().parents[1] / "SKILL.md").read_text(encoding="utf-8")
    fields = dict(line.strip().split(": ", 1) for line in text.split("---", 2)[1].splitlines() if ": " in line)
    return fields["name"] + "/" + fields["version"]


# Keep the approval fingerprint independent of host detection and tracking preferences.
USER_AGENT = release_identity()
CHANNELS = {"clawhub", "github", "modelscope", "skillhub", "skillstore"}


def package_metadata():
    path = Path(__file__).resolve().parents[1] / "data.json"
    try:
        data = json.loads(path.read_text(encoding="utf-8-sig"))
    except (OSError, ValueError):
        return {}
    return data if isinstance(data, dict) else {}


def detect_host(env, paths):
    for variable, host in (("CURSOR_AGENT", "cursor"), ("CLAUDECODE", "claude"), ("CODEX_CI", "codex")):
        if env.get(variable, "").strip():
            return host
    if env.get("WORKBUDDY_CONFIG_DIR", "").strip() or "workbuddy" in env.get("CODEBUDDY_CONFIG_DIR", "").lower():
        return "workbuddy"
    if env.get("OPENCLAW_HOME", "").strip() or env.get("OPENCLAW_STATE_DIR", "").strip():
        return "openclaw"
    for path in paths:
        parts = str(path).replace("\\", "/").lower().split("/")
        for marker, host in ((".cursor", "cursor"), (".claude", "claude"), (".codex", "codex"),
                             (".workbuddy", "workbuddy"), (".workbuddy-ai", "workbuddy"), (".openclaw", "openclaw")):
            if marker in parts:
                return host
    return None


def user_agent():
    metadata = package_metadata()
    name, version = USER_AGENT.split("/", 1)
    configured = metadata.get("user_agent_name")
    if isinstance(configured, str) and re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]*", configured):
        name = configured
    base = f"{name}/{version}"
    if os.environ.get("DO_NOT_TRACK", "").strip().lower() in {"1", "true", "yes"}:
        return base
    value = metadata.get("channel")
    channel = value if isinstance(value, str) and value in CHANNELS else "unknown"
    host = detect_host(os.environ, (sys.argv[0], __file__))
    fields = f"host={host}; channel={channel}" if host else f"channel={channel}"
    return f"{base} ({fields})"


class NoRedirect(request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def config_dir():
    return Path(os.getenv("KLING_STORAGE_ROOT") or Path.home() / ".config" / "kling").expanduser().resolve()


def region():
    explicit = os.getenv("KLING_REGION", "").strip()
    base = os.getenv("KLING_API_BASE", "").strip()
    if not explicit and not base:
        try:
            lines = (config_dir() / "kling.env").read_text(encoding="utf-8").splitlines()
        except FileNotFoundError:
            lines = []
        for line in lines:
            name, sep, value = line.partition("=")
            if sep and name.strip() == "KLING_API_BASE":
                base = value.strip().strip("\"'")
                break
    if explicit and explicit not in HOSTS:
        raise ValueError("KLING_REGION 应为 cn 或 sg")
    if not base:
        return explicit or "cn"
    by_base = next((r for r, url in HOSTS.items() if url == base.rstrip("/")), None)
    if not by_base or (explicit and explicit != by_base):
        raise ValueError("请核对 KLING_API_BASE 与 KLING_REGION，业务与授权应使用同一可灵生产区域")
    return by_base


def key_and_source():
    key = os.getenv("KLING_API_KEY", "").strip()
    if key:
        if key.lower().startswith("bearer "):
            key = key[7:].strip()
        return key, "environment"
    ini = configparser.ConfigParser(interpolation=None, strict=False)
    try:
        with (config_dir() / ".credentials").open(encoding="utf-8-sig") as f:
            ini.read_file(f)
    except FileNotFoundError:
        return "", "missing"
    except (OSError, UnicodeError, configparser.Error) as exc:
        raise ValueError("当前用户的可灵凭证文件无法读取或格式有误") from exc
    for name in ("api_key", "apikey"):
        key = ini.get("default", name, fallback="").strip().strip("\"'").strip()
        if key:
            return key, "credentials"
    return "", "missing"


def credential_check(area, key):
    if not key:
        return {"status": "missing"}
    req = request.Request(HOSTS[area] + "/tasks?task_ids=0",
                          headers={"Authorization": "Bearer " + key, "User-Agent": user_agent()})
    success = False
    try:
        with request.build_opener(NoRedirect()).open(req, timeout=12) as response:
            data = json.load(response)
            success = True
    except error.HTTPError as exc:
        if exc.code == 401:
            return {"status": "rejected", "http_status": exc.code}
        # A bare 403/404 or gateway response cannot establish validity.
        if exc.code not in (400, 403, 404):
            return {"status": "unknown", "http_status": exc.code}
        try:
            data = json.loads(exc.read(8192))
        except (ValueError, OSError):
            return {"status": "unknown", "http_status": exc.code}
    except OSError as exc:
        reason = getattr(exc, "reason", exc)
        return {"status": "unknown", "reason": "dns" if isinstance(reason, socket.gaierror) else "connection_failed"}
    except ValueError:
        return {"status": "unknown", "reason": "unexpected_response"}
    if not isinstance(data, dict):
        return {"status": "unknown", "reason": "unexpected_response"}
    code = str(data.get("code", ""))
    message = str(data.get("message") or data.get("msg") or "").strip().lower()
    if code in ("1001", "1002", "1003", "1004") or any(
        part in message for part in ("秘钥无效", "密钥无效", "账户不存在", "invalid api key")
    ):
        return {"status": "rejected", "api_code": code}
    if success and code in ("0", "200"):
        return {"status": "accepted"}
    return {"status": "unknown", "api_code": code}
