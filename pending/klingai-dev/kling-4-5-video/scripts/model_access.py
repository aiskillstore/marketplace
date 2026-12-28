# 2026-12-17: Isolate permission evidence for kling-4-5-video.
# Adapted for Video Studio: frames and legacy input constraints.
"""Per-credential, per-operation evidence for choosing Kling 4.5 Preview.
No remote probing, no log of API responses, and no access based on login alone.
"""
import hashlib
import hmac
import json
import os
import stat
import time

import jobs
import vault

ACTIONS = ("text-video", "frames", "draft-to-video")
AUTO = ACTIONS[:2]
MAX_AGE = 900
HOST_FIELD = "KLING_45_ACCESS"


class ResourceDenied(Exception):
    """The requested resource returned Kling business code 1103."""


def _scope(identity, action):
    key, source, epoch = identity
    scope = json.dumps(["kling-4-5-video", "cn", "kling-4.5-preview",
                        source, epoch, action], separators=(",", ":")).encode()
    return hmac.digest(key.encode(), scope, "sha256")


def _path(secret):
    name = "access45-" + hashlib.sha256(secret).hexdigest() + ".json"
    return vault.root() / "secure-v1" / name


def _tag(secret, when, status):
    return hmac.new(secret, f"{when}:{status}".encode(), hashlib.sha256).hexdigest()


def _recent(secret, now):
    # A dry run must not create a directory or access the system keychain.
    path = _path(secret)
    if vault.root().is_symlink() or path.parent.is_symlink():
        return None
    try:
        meta = path.lstat()
    except FileNotFoundError:
        return None
    if (not stat.S_ISREG(meta.st_mode) or meta.st_size > 512 or
            (os.name != "nt" and (meta.st_uid != os.getuid() or meta.st_mode & 0o077))):
        raise ValueError()
    record = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(record, dict):
        raise ValueError()
    when, status = record.get("time"), record.get("state")
    if (type(when) is not int or status not in ("granted", "denied", "unknown")
            or not hmac.compare_digest(_tag(secret, when, status), record.get("tag", ""))):
        raise ValueError()
    return (when, status) if 0 <= now - when < MAX_AGE else None


def remember(identity, region, action, status):
    """Use only the response of an already approved real creation, never a receipt file."""
    if region != "cn" or action not in ACTIONS or status not in ("granted", "denied", "unknown"):
        return
    try:
        secret = _scope(identity, action)
        path = _path(secret)
        vault.private()
        with jobs.state_lock(path):
            if path.is_symlink():
                return
            when = int(time.time())
            jobs.save(path, {"time": when, "state": status, "tag": _tag(secret, when, status)})
    except (OSError, ValueError, TypeError, RuntimeError):
        # Optional cache failure must never cause a second submission or hide a task ID.
        return


def _host(raw, identity, action, now):
    """Optional contract with a trusted host, not a Kling API response."""
    if not raw or len(raw) > 2048:
        return None
    obj = json.loads(raw)
    if not isinstance(obj, dict) or obj.get("region") != "cn":
        return None
    when, allowed = obj.get("checked_at"), obj.get(action)
    if action == 'frames' and 'animate' in obj:
        if 'frames' in obj and allowed is not obj['animate']:
            return None
        allowed = obj['animate']
    if (type(when) is not int or not 0 <= now - when < MAX_AGE or type(allowed) is not bool
            or not hmac.compare_digest(jobs.key_hash(identity[0]), obj.get("key_sha256", ""))):
        return None
    return when, "granted" if allowed else "denied"


def check(identity, region, action):
    if region != "cn" or action not in ACTIONS:
        return "unsupported", "region_or_action"
    if not identity or not identity[0]:
        return "unknown", "no_identity"
    now = int(time.time())
    try:
        recent = _recent(_scope(identity, action), now)
        if HOST_FIELD in os.environ:
            host = _host(os.environ[HOST_FIELD], identity, action, now)
            if not host:
                return "unknown", "unverified_host"
            # A denial takes priority over an earlier or concurrent host grant.
            if host[1] == "denied" or not recent or recent[1] == "granted" or host[0] > recent[0]:
                return host[1], "host"
        if recent:
            return recent[1], "recent_response"
    except (OSError, TypeError, ValueError, RuntimeError):
        return "unknown", "unverified"
    return "unknown", "no_evidence"


def selection(args, region, identity):
    """Choose once for both the request settings and the reviewed route."""
    action = args.action
    requested = getattr(args, "model", None) or "auto"
    if action not in ACTIONS or requested in ("4.0", "kling-4.0"):
        return {"mode": "explicit" if action in AUTO else "fixed", "access_45": "not_checked",
                "reason": "用户指定 Kling 4.0。" if action in AUTO else "该操作使用 Kling 4.0。"}
    if action in AUTO and (getattr(args,'middle',None) or args.resolution in ('720p','4k')):
        if requested != 'auto':
            raise ValueError('4.5 不支持中间帧、720p 或 4k，请修改规格或另选 4.0。')
        return {'mode':'auto','access_45':'unsupported','source':'input_constraints',
                'reason':'本次含中间帧或指定了 720p / 4k，仅使用原 4.0 路线。'}
    status, source = check(identity, region, action)
    mode = "draft" if action == "draft-to-video" else ("auto" if requested == "auto" else "explicit")
    if mode != "auto":
        if status == "denied":
            raise ValueError("当前账号无此项 4.5 权限，未提交。请核对权限或另选可用方案并重新预览。")
        reason = "沿用原 4.5 样片转正。" if mode == "draft" else "用户明确指定 Kling 4.5 Preview。"
        if status == "unknown":
            reason += "当前无法确认此项权限，提交可能被拒绝，不会自动换模型。"
    elif status == "granted":
        reason = ("宿主已确认当前账号有此项 4.5 权限。" if source == "host" else
                  "当前凭据近 15 分钟有同类 4.5 请求获受理，本次默认用 4.5 Preview。")
    elif status == "denied":
        reason = "当前账号没有此项 4.5 权限，默认使用 Kling 4.0。"
    elif status == "unsupported":
        reason = "国际区默认使用 Kling 4.0。"
    else:
        reason = "无法确认当前账号的 4.5 权限，默认使用 Kling 4.0。"
    return {"mode": mode, "access_45": status, "source": source, "reason": reason}
