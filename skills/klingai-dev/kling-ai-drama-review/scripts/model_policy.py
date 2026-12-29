"""Scoped Kling 4.5 Preview selection; no paid probes or automatic resubmission."""
import base64
import hashlib
import hmac
import json
import os
import stat
import tempfile
import time
from pathlib import Path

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
                return recent[1] if recent else "unknown"
            try:
                obj = json.loads(raw)
            except ValueError:
                obj = None
            if not isinstance(obj, dict) or not isinstance(obj.get("key_sha256"), str):
                return recent[1] if recent else "unknown"
            when = obj.get("checked_at")
            values = [obj[k] for k in ((action, "frames") if action == "animate" else (action,)) if k in obj]
            if (obj.get("region") != "cn" or type(when) is not int or not 0 <= now - when < MAX_AGE
                    or not values or not all(type(v) is bool and v is values[0] for v in values)
                    or not hmac.compare_digest(hashlib.sha256(key.encode()).hexdigest(), obj.get("key_sha256", ""))):
                return recent[1] if recent else "unknown"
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


def selection(args, routes, area, key, source):
    action = args.action
    requested = getattr(args, "model", "auto")
    eligible = action in ("text-video", "animate") and not getattr(args, "middle", [])
    resolution = getattr(args, "resolution", None)
    supported = eligible and resolution in ("480p", "1080p") and getattr(args, "dynamic_range", "sdr") == "sdr"
    status = evidence(area, key, source, action) if supported else "not_applicable"
    if requested in ("4.5", "4.5-preview", MODERN):
        if not supported or area != "cn" or status == "denied":
            raise ValueError("当前操作、规格或账号不能使用 4.5，未提交。请重新选择并预览。")
        modern = True
        reason = "用户指定 4.5 Preview，权限未核实时可能被拒绝，不自动重投。"
    elif requested in ("4.0", LEGACY):
        modern, reason = False, "用户指定 4.0。"
    elif not supported:
        modern, reason = False, "图片使用 Image 4.0，720p 视频使用 4.0。"
    elif status == "granted":
        modern, reason = True, "本账号有当前操作的有效权限依据，使用 4.5 Preview。"
    else:
        modern, reason = False, "4.5 权限未确认、已拒绝或区域不支持，提交前选择 4.0。"
    if not modern and (resolution == "480p" or getattr(args, "prompt_mode", None)):
        raise ValueError("4.0 不支持 480p 样片或 4.5 提示词模式，请重新选规格并确认。")
    duration = getattr(args, "duration", None)
    limit = 45 if modern else 30
    if duration is not None and (type(duration) is not int or not 3 <= duration <= limit):
        raise ValueError(f"本次生成仅支持 3–{limit} 秒整数，请调整或拆镜，未自动截短。")
    route = routes[action]
    if modern:
        route = ("/text-to-video/" if action == "text-video" else "/image-to-video/") + MODERN
    return dict(model=MODERN if modern else LEGACY, route=route, access_45=status, reason=reason,
                requested_model=requested, max_post_attempts=1)


def prepare(args, body, info):
    if info["model"] != MODERN:
        return
    text = body.get("prompt") or body["contents"][0]["text"]
    en = sum(c.isascii() for c in text)
    if en * 22 + (len(text) - en) * 52 > 52000 * 22:
        raise ValueError("4.5 提示词超过混合语言长度预算。")
    for p in body.get("contents", []):
        if p["type"] in ("first_frame", "last_frame") and not p["url"].startswith("https://"):
            from preview45 import validate_frame
            validate_frame(base64.b64decode(p["url"], validate=True))
    body["settings"]["prompt_mode"] = getattr(args, "prompt_mode", None) or "director"
    body["settings"].pop("dynamic_range", None)


def check_denial(reply, route, body):
    if body is None or not route.endswith("/" + MODERN) or not isinstance(reply, dict):
        return
    if str(reply.get("code")) != "1103" or reply.get("data") not in (None, {}, []):
        return
    if not any(k in reply for k in ("id","task_id","task_ids","task","tasks","external_id","external_task_id","result","output","outputs")):
        raise ApiRejected(1103)


def guarded_api(api, info, key, source, action):
    def call(area, route, current_key, body=None):
        if current_key != key or route != info["route"] or area != account.region() or (key,source) != account.key_and_source():
            raise ValueError("账号或路由已改变，请重新预览。")
        try:
            row = api(area, route, current_key, body)
        except ApiRejected as exc:
            if info["model"] == MODERN and exc.code == "1103":
                remember(area, key, source, action, "denied")
            raise
        if info["model"] == MODERN and isinstance(row, dict) and row.get("id") and row.get("status") in ("submitted","processing","succeeded"):
            remember(area, key, source, action, "granted")
        return row
    return call
