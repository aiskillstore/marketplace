"""Scoped Kling 4.5 Preview selection; no paid probes or automatic resubmission."""
import base64
import hashlib
import hmac
import json
import os
import stat
import tempfile
import time
from http.client import HTTPException
from pathlib import Path
from urllib.error import HTTPError

import account

MODERN = "kling-4.5-preview"
LEGACY = "kling-4.0"
MODELS = ("auto", "4.0", "4.5", LEGACY, MODERN, "4.5-preview")
MAX_AGE = 900


class ApiRejected(ValueError):
    def __init__(self, code):
        self.code = str(code)
        super().__init__("API code=" + self.code + "; 未自动重发，请核对原任务。")


def scope(key, source, action):
    name = account.USER_AGENT.split("/", 1)[0]
    return hmac.new(key.encode(), json.dumps([name, source, "cn", MODERN, action]).encode(), hashlib.sha256).digest()


def cache_path(secret):
    return account.config_dir() / "access45-v1" / (hashlib.sha256(secret).hexdigest() + ".json")


def tag(secret, when, status):
    return hmac.new(secret, f"{when}:{status}".encode(), hashlib.sha256).hexdigest()


def evidence(area, key, source, action):
    if area != "cn":
        return "unsupported"
    if not key:
        return "unknown"
    now = int(time.time())
    recent = None
    try:
        secret = scope(key, source, action)
        path = cache_path(secret)
        if not account.config_dir().is_symlink() and not path.parent.is_symlink() and path.exists():
            meta = path.lstat()
            if (not stat.S_ISREG(meta.st_mode) or meta.st_size > 512 or
                    (os.name != "nt" and (meta.st_uid != os.getuid() or meta.st_mode & 0o077))):
                return "unknown"
            obj = json.loads(path.read_text(encoding="utf-8"))
            when, status = obj.get("time"), obj.get("state")
            if (type(when) is int and 0 <= now - when < MAX_AGE and status in ("granted", "denied")
                    and hmac.compare_digest(tag(secret, when, status), obj.get("tag", ""))):
                recent = (when, status)
        raw = os.getenv("KLING_45_ACCESS")
        if raw is not None:
            if len(raw) > 2048:
                return "unknown"
            obj = json.loads(raw)
            when = obj.get("checked_at")
            values = [obj[k] for k in (action, "frames", "animate") if k in obj]
            if (obj.get("region") != "cn" or type(when) is not int or not 0 <= now - when < MAX_AGE
                    or not values or not all(type(v) is bool and v is values[0] for v in values)
                    or not hmac.compare_digest(hashlib.sha256(key.encode()).hexdigest(), obj.get("key_sha256", ""))):
                return "unknown"
            host = (when, "granted" if values[0] else "denied")
            if host[1] == "denied" or not recent or recent[1] == "granted" or host[0] > recent[0]:
                return host[1]
        return recent[1] if recent else "unknown"
    except (OSError, ValueError, TypeError, AttributeError):
        return "unknown"


def remember(area, key, source, action, status):
    if area != "cn" or not key or status not in ("granted", "denied"):
        return
    try:
        secret = scope(key, source, action)
        path = cache_path(secret)
        if account.config_dir().is_symlink() or path.parent.is_symlink() or path.is_symlink():
            return
        path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
        os.chmod(path.parent, 0o700)
        when = int(time.time())
        obj = {"time": when, "state": status, "tag": tag(secret, when, status)}
        with tempfile.NamedTemporaryFile("w", encoding="utf-8", dir=path.parent, delete=False) as out:
            tmp = Path(out.name)
            os.chmod(tmp, 0o600)
            json.dump(obj, out)
        try:
            os.replace(tmp, path)
        finally:
            tmp.unlink(missing_ok=True)
    except (OSError, ValueError, TypeError):
        pass  # Optional evidence must never hide a task ID or cause another POST.


def selection(action, requested, area, key, source, body, resolution=None):
    explicit45 = requested in ("4.5", "4.5-preview", MODERN)
    if action == "image":
        if explicit45:
            raise ValueError("本包生图固定使用 Image 4.0，不存在 Image 4.5 接口。")
        return {"model": LEGACY, "route": "/image-generation/" + LEGACY,
                "access_45": "not_applicable", "reason": "角色设定与关键帧生图保留 Image 4.0。"}
    status = evidence(area, key, source, action)
    constrained = resolution in ("720p", "4k")
    if explicit45 and (area != "cn" or constrained or status == "denied"):
        raise ValueError("本次区域、规格或权限不支持 4.5；未提交。请明确选择 4.0 后重新预检并确认。")
    modern = explicit45 or (requested == "auto" and status == "granted" and not constrained)
    model = MODERN if modern else LEGACY
    settings = body["settings"]
    duration = settings.get("duration")
    if type(duration) is not int or not 3 <= duration <= (45 if modern else 30):
        raise ValueError("本次选择 " + model + "，时长须为 3–" + ("45" if modern else "30") + " 整秒；未截短或自动拆镜。")
    if modern:
        text = next((p["text"] for p in body["contents"] if p["type"] == "prompt"), "")
        ascii_count = sum(c.isascii() for c in text)
        if ascii_count * 22 + (len(text) - ascii_count) * 52 > 52000 * 22:
            raise ValueError("4.5 提示词超过混合语言长度预算。")
        for part in body["contents"]:
            if part["type"] in ("first_frame", "last_frame") and not part["url"].startswith("https://"):
                from preview45 import validate_frame
                validate_frame(base64.b64decode(part["url"], validate=True))
        settings.update(resolution=resolution or "1080p", prompt_mode="director")
        reason = "当前操作有有效权限依据，使用 4.5 Preview。" if not explicit45 else "用户指定 4.5 Preview；不自动降级。"
        if status == "unknown":
            reason += "权限尚未核实，已授权的提交可能被拒绝。"
    else:
        if resolution == "480p":
            raise ValueError("本次使用 4.0，不支持 480p；未提交，请重新选择规格或模型。")
        if resolution:
            settings["resolution"] = resolution
        reason = ("用户指定 4.0。" if requested in ("4.0", LEGACY) else
                  "本次规格使用 4.0。" if constrained else
                  "当前区域不接入 4.5，使用 4.0。" if status == "unsupported" else
                  "4.5 无权限或权限尚未核实，提交前兜底为 4.0。")
    return {"model": model, "route": "/image-to-video/" + model, "access_45": status, "reason": reason}


def confirmed(info, expected):
    if expected and expected != info["model"]:
        raise ValueError("模型与用户确认的预检结果不一致；未提交，请重新预检和确认。")


def is_http_denial(exc):
    """Only a structured 403/1103 on a 4.5 creation proves denial."""
    if exc.code != 403:
        return False
    try:
        limit = 64 * 1024
        with exc:
            raw = exc.read(limit + 1)
        if not raw or len(raw) > limit:
            return False
        detail = json.loads(raw)
    except (OSError, HTTPException, ValueError, RecursionError):
        return False
    return isinstance(detail, dict) and str(detail.get("code")) == "1103"


def guarded_api(api, info, key, source, action):
    def call(area, route, current_key, body=None):
        modern_creation = body is not None and route == info["route"] and info["model"] == MODERN
        try:
            row = api(area, route, current_key, body)
        except HTTPError as exc:
            if modern_creation and is_http_denial(exc):
                remember(area, key, source, action, "denied")
                raise ApiRejected(1103) from exc
            raise
        except ApiRejected as exc:
            if modern_creation and exc.code == "1103":
                remember(area, key, source, action, "denied")
            raise
        if modern_creation and isinstance(row, dict) and row.get("id") and row.get("status") in ("submitted", "processing", "succeeded"):
            remember(area, key, source, action, "granted")
        return row
    return call
