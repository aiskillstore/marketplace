# Modified 2026-12-16: select the reviewed video model using scoped permission evidence.
# 2026-12-15: P0 security update.
"""Kling 4.5 Preview: region policy, input checks and draft hand-off (2026-12-15)."""
import safe_log
import hashlib
import json
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlencode

MODEL = "kling-4.5-preview"
LEGACY = "kling-4.0"
ALIASES = {"4.5": MODEL, "4.5-preview": MODEL, MODEL: MODEL, "4.0": LEGACY, LEGACY: LEGACY}
ROUTES = {"text-video": "/text-to-video/kling-4.5-preview",
          "animate": "/image-to-video/kling-4.5-preview",
          "draft-to-video": "/draft-to-video/kling-4.5-preview"}
DRAFT = "draft-to-video"


def choose(args, region, legacy):
    """Do not route an explicit model request to a different region/version."""
    requested = getattr(args, "model", None)
    auto = requested in (None, "auto")
    access = getattr(args, "model_selection", {}).get("access_45", "unknown")
    eligible = region == "cn" and args.action in ("text-video", "animate") and access == "granted"
    default = MODEL if args.action == DRAFT or eligible else LEGACY
    model = default if auto else ALIASES[requested]
    if model == MODEL:
        if access == "denied":
            raise ValueError("当前账号没有此项 4.5 权限，未提交。")
        if region != "cn":
            raise ValueError("4.5 Preview 仅接入北京区，不跨区提交，也不自动改用 4.0。")
        if args.action not in ROUTES:
            raise ValueError("4.5 Preview 仅支持文生视频、图生视频和样片转正片。")
        return ROUTES[args.action]
    if args.action == DRAFT:
        raise ValueError("转正片仅适用于 4.5 Preview 样片。")
    if auto and args.action in ("text-video", "animate"):
        issue = None
        if getattr(args, "resolution", None) == "480p" or getattr(args, "prompt_mode", None):
            issue = "480p 样片和提示词模式需要 4.5"
        elif getattr(args, "aspect_ratio", None) == "adaptive":
            issue = "4.0 不支持自适应画幅"
        elif (getattr(args, "duration", None) or 0) > 30:
            issue = "4.0 单段最长 30 秒"
        elif args.action == "animate" and (not getattr(args, "first", None) or not getattr(args, "prompt_file", None)):
            issue = "4.0 图生视频需要首帧和提示词"
        if issue:
            raise ValueError("当前默认使用 4.0。" + issue + "。请确认调整方案后重新预览，未提交。")
    if getattr(args, "resolution", None) not in (None, "1080p") or getattr(args, "prompt_mode", None):
        raise ValueError("本包 4.0 不支持 480p 样片和 4.5 提示词模式。")
    if getattr(args, "aspect_ratio", None) == "adaptive":
        raise ValueError("adaptive 只适用于本包的 4.5 Preview 文生视频。")
    return legacy[args.action]


def validate_prompt(text):
    # Match the mixed-language budget without rounding at the boundary.
    ascii_count = sum(c.isascii() for c in text)
    if ascii_count * 22 + (len(text) - ascii_count) * 52 > 52000 * 22:
        raise ValueError("提示词超过 4.5 长度预算：英文字符数/52000 + 非英文字符数/22000 不得超过 1。")


def frame_dimensions(buf):
    if (buf.startswith(b"\x89PNG\r\n\x1a\n") and len(buf) >= 33
            and buf[8:16] == b"\x00\x00\x00\rIHDR"):
        return int.from_bytes(buf[16:20], "big"), int.from_bytes(buf[20:24], "big")
    if buf.startswith(b"\xff\xd8"):
        pos = 2
        while pos < len(buf) and buf[pos] == 255:
            while pos < len(buf) and buf[pos] == 255:
                pos += 1
            if pos + 3 > len(buf):
                break
            marker = buf[pos]
            pos += 1
            if marker in (0xD9, 0xDA):
                break
            if marker == 0x01 or 0xD0 <= marker <= 0xD8:
                continue
            length = int.from_bytes(buf[pos:pos + 2], "big")
            if length < 2 or pos + length > len(buf):
                break
            if 0xC0 <= marker <= 0xCF and marker not in (0xC4, 0xC8, 0xCC) and length >= 8:
                return int.from_bytes(buf[pos+5:pos+7], "big"), int.from_bytes(buf[pos+3:pos+5], "big")
            pos += length
    raise ValueError("无法读取边界帧尺寸，请换用有效的 PNG 或 JPEG。")


def validate_frame(data):
    w, h = frame_dimensions(data)
    if min(w, h) < 300 or 2 * max(w, h) > 5 * min(w, h):
        raise ValueError(f"边界帧为 {w}×{h}，宽、高均需至少 300px，宽高比限 2:5 至 5:2。")


def settings_for(args, modern):
    duration = args.duration
    hi = 45 if modern else 30
    if duration is not None and not 3 <= duration <= hi:
        raise ValueError(f"当前模型视频时长须为 3–{hi} 秒的整数。")
    settings = {}
    if modern:
        settings.update(resolution=args.resolution or "1080p", prompt_mode=args.prompt_mode or "director")
    elif args.action != "remix":
        if duration is None:
            duration = 5
        if getattr(args, "resolution", None) == "1080p":
            settings["resolution"] = "1080p"
    if duration is not None:
        settings["duration"] = duration
    if args.action == "text-video":
        settings["aspect_ratio"] = args.aspect_ratio or ("adaptive" if modern else "16:9")
    return settings


def valid_expiry(value):
    return type(value) is int and 0 < value < 253402300800000


def utc_text(ms):
    return datetime.fromtimestamp(ms / 1000, timezone.utc).isoformat(timespec="milliseconds")


def check_expiry(ms):
    if not valid_expiry(ms):
        raise ValueError("缺少有效的样片转正截止时间，请先用 collect 查询原样片。")
    if ms <= time.time_ns() // 1000000:
        raise ValueError("已超过样片转正片期限，不能提交。下载保留期与转正期限不同。")


def draft_request(args, assets):
    path = Path(args.draft_state).resolve()
    if path == Path(args.state).resolve():
        raise ValueError("正片需要新的任务记录，不得覆盖样片。")
    src = json.loads(path.read_text(encoding="utf-8"))
    cfg = src.get("settings") or {}
    if (src.get("action") not in ("text-video", "animate") or src.get("region") != "cn"
            or src.get("model") != MODEL or src.get("route") != ROUTES[src["action"]]
            or cfg.get("resolution") != "480p" or src.get("status") != "succeeded"
            or not src.get("task_id") or not src.get("credential_sha256")):
        raise ValueError("需要已成功并经 collect 查询的北京区 Kling 4.5 Preview 480p 样片记录。")
    identifier = src.get("draft_id")
    if not isinstance(identifier, str) or not identifier.strip() or identifier != src.get("output_id"):
        raise ValueError("请先查询样片并取得产物 ID，不能用任务号替代。")
    if args.draft_id is not None and args.draft_id != identifier:
        raise ValueError("指定的样片 ID 与查询记录不符。")
    check_expiry(src.get("expires_at"))
    args.source_receipt = src
    assets.append({"type": "draft", "id": identifier, "task_id": src["task_id"],
                   "expires_at": src["expires_at"], "deadline_utc": utc_text(src["expires_at"]),
                   "duration_seconds": src.get("output_duration") or cfg.get("duration") or "沿用原样片计费时长",
                   "aspect_ratio": cfg.get("aspect_ratio", "沿用原边界帧画幅")})
    return {"draft_id": identifier, "settings": {"resolution": "1080p"}}


def verify_identity(src, key):
    if hashlib.sha256(key.encode()).hexdigest() != src.get("credential_sha256"):
        raise ValueError("请使用原样片的可灵凭证，未提交正片。")


def verify_live(src, key, api):
    """Read-only recheck after approval and before any billable POST."""
    verify_identity(src, key)
    check_expiry(src["expires_at"])
    rows = api("cn", "/tasks?" + urlencode({"task_ids": src["task_id"]}), key)
    if not isinstance(rows, list):
        raise ValueError("无法复核原样片，未提交正片。")
    row = next((x for x in rows if str(x.get("id")) == str(src["task_id"])), None)
    if not row or row.get("status") != "succeeded":
        raise ValueError("原样片未成功或不可见，未提交正片。")
    if row.get("external_id") and row["external_id"] != src.get("external_task_id"):
        raise ValueError("样片外部编号不符，请核对原单。")
    video = next((m for m in row.get("outputs") or [] if m.get("type") == "video"
                  and str(m.get("id")) == src["draft_id"]), None)
    if not video or video.get("resolution", "480p") != "480p" or video.get("expires_at") != src["expires_at"]:
        raise ValueError("样片产物或期限不符，请重新查询并预览。")
    current_duration = (row.get("usage") or {}).get("output_duration")
    if current_duration and src.get("output_duration") and str(current_duration) != str(src["output_duration"]):
        raise ValueError("样片计费时长变化，请重新查询并预览。")
    check_expiry(video.get("expires_at"))


def collect_metadata(path, state, row, output, result, key):
    # Never persist signed media links. Keep IDs, actual and billable duration separate.
    if state.get("model") != MODEL:
        return
    import jobs
    verify_identity(state, key)
    if row.get("external_id") and row["external_id"] != state.get("external_task_id"):
        raise ValueError("查询结果与记录的外部任务号不符。")
    info = {"model": MODEL, "status": "succeeded", "resolution": state["settings"]["resolution"]}
    if output.get("id"):
        info["output_id"] = safe_log.identifier(output["id"])
    if output.get("duration") is not None:
        info["actual_duration"] = safe_log.number(output["duration"])
    usage = row.get("usage") or {}
    if usage.get("output_duration") is not None:
        info["output_duration"] = safe_log.number(usage["output_duration"])
    if row.get("billing") is not None:
        result["billing"] = safe_log.billing(row["billing"])
    if info["resolution"] == "480p" and state["action"] in ("animate", "text-video"):
        if (info.get("output_id") and valid_expiry(output.get("expires_at"))
                and output.get("resolution", "480p") == "480p"):
            info.update(draft_id=info["output_id"], expires_at=output["expires_at"],
                        deadline_utc=utc_text(output["expires_at"]))
            result["draft_expired"] = output["expires_at"] <= time.time_ns() // 1000000
        else:
            result["warning"] = "未取得完整样片 ID 和有效期，仅可交付视频，暂不可转正。"
    with jobs.state_lock(path):
        current = json.loads(path.read_text(encoding="utf-8"))
        if any(current.get(k) != state.get(k) for k in ("task_id", "external_task_id", "credential_sha256", "route", "settings")):
            raise ValueError("查询期间任务记录已改变，请核对原单。")
        for k in ("draft_id", "expires_at", "deadline_utc", "output_id"):
            current.pop(k, None)
        current.update(info)
        jobs.save(path, current)
    result.update(info)


def describe(preview, body, args):
    if preview["model"] != MODEL:
        return
    cfg = body["settings"]
    if args.action == DRAFT:
        src = preview["assets"][0]
        preview.update(stage="draft_to_final", draft_id=body["draft_id"], inputs=["draft_id"],
                       duration_seconds=src["duration_seconds"], aspect_ratio="沿用原样片画幅",
                       billing_type="480p 样片转 1080p 正片，新增 1 笔独立计费，每次转换另计。",
                       note="沿用样片的素材、提示词、时长与画幅，不能修改。请核对样片和转正截止时间。")
        return
    if "duration" not in cfg:
        preview["duration_seconds"] = "优先识别提示词，未识别则按 30 秒生成并计费"
    if args.action == "animate":
        preview["aspect_ratio"] = "跟随首帧" if args.first else "跟随尾帧"
    elif cfg.get("aspect_ratio") == "adaptive":
        preview["aspect_ratio"] = "adaptive：优先识别提示词，未识别则用 16:9"
    if cfg["resolution"] == "480p":
        preview.update(stage="draft", billing_type="480p 样片，1 笔独立计费；转 1080p 需在 14 天内另行确认并计费。")
    else:
        preview.update(stage="direct_final", billing_type="直接生成 1080p 正片，1 笔视频生成费用。")
    if cfg["prompt_mode"] == "precision":
        preview["permission_notice"] = "precision 需额外白名单，未开通请勿提交。"
