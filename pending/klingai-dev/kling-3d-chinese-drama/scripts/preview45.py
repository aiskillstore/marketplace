# Modified 2026-12-16 for the independent Kling4.5 animation release.
# Adapted for the 3D animation edition: select the reviewed video model using scoped permission evidence.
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
OMNI = "kling-3.0-omni"
OMNI_ROUTE = "/omni-video/kling-3.0-omni"
ALIASES = {
    "auto": "auto", "4": LEGACY, "4.0": LEGACY, "kling4": LEGACY, "kling4.0": LEGACY, LEGACY: LEGACY,
    "4.5": MODEL, "4.5-preview": MODEL, "kling4.5": MODEL, "kling-4.5": MODEL, MODEL: MODEL,
    "3omni": OMNI, "3.0omni": OMNI, "3-omni": OMNI, "3.0-omni": OMNI, "omni3": OMNI,
    "kling3omni": OMNI, "kling3.0omni": OMNI, "kling-v3-omni": OMNI, OMNI: OMNI,
}
ROUTES = {"text-video": "/text-to-video/kling-4.5-preview",
          "animate": "/image-to-video/kling-4.5-preview",
          "draft-to-video": "/draft-to-video/kling-4.5-preview"}
DRAFT = "draft-to-video"


def normalize(value):
    key = "".join(value.lower().split()).replace("_", "-")
    if key not in ALIASES:
        raise ValueError("请指定 auto、4.5、4.0 或 3omni。")
    return ALIASES[key]


def incompatible(args):
    if args.action == "reference":
        return "角色、场景或动作参考"
    if args.action == "edit":
        return "原片编辑"
    if getattr(args, "middle", None):
        return "中间帧"
    if args.action == "animate" and getattr(args, "last", None) and not args.first:
        return "单独指定尾帧"
    if getattr(args, "resolution", None) in ("720p", "4k"):
        return args.resolution
    if getattr(args, "dynamic_range", None):
        return "显式指定动态范围"
    return None


def choose(args, region, legacy):
    """Resolve a reviewed model to an allowlisted endpoint, without changing input roles."""
    import model_access
    selected = getattr(args, "model_selection", None) or model_access.selection(args, region, None)
    model = selected["model"]
    if model == MODEL:
        if region != "cn" or args.action not in ROUTES or incompatible(args):
            raise ValueError("当前区域、素材或规格无法通过 4.5 Preview 提交。")
        return ROUTES[args.action]
    if args.action == DRAFT:
        raise ValueError("转正片仅适用于 4.5 Preview 样片。")
    if getattr(args, "resolution", None) == "480p" or getattr(args, "prompt_mode", None):
        raise ValueError("本包仅 4.5 支持 480p 样片和提示词模式。请确认模型和规格后重新预览。")
    if getattr(args, "aspect_ratio", None) == "adaptive":
        raise ValueError("本包仅 4.5 文生视频接受 adaptive。请确认画幅后重新预览。")
    if model == OMNI:
        if args.action not in ("text-video", "animate", "reference", "edit"):
            raise ValueError("本包只为视频提供 3.0 Omni。")
        if getattr(args, "middle", None) or getattr(args, "dynamic_range", None):
            raise ValueError("本包的 3.0 Omni 不支持中间帧或指定动态范围，请修改规格后再预览。")
        if getattr(args, "aspect_ratio", None) not in (None, "16:9", "9:16", "1:1"):
            raise ValueError("本包的 3.0 Omni 可选 16:9、9:16 或 1:1。")
        return OMNI_ROUTE
    if model != LEGACY:
        raise ValueError("当前模型未接入。")
    return legacy[args.action]


def validate_prompt(text):
    # Match the mixed-language budget without rounding at the boundary.
    ascii_count = sum(c.isascii() for c in text)
    if ascii_count * 22 + (len(text) - ascii_count) * 52 > 52000 * 22:
        raise ValueError("4.5 提示词超过长度预算：英文字符数/52000 + 非英文字符数/22000 不得超过 1。")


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
        raise ValueError(f"输入边界帧为 {w}×{h}，宽、高均需至少 300px，宽高比限 2:5 至 5:2。")


def settings_for(args, model):
    modern, omni = model == MODEL, model == OMNI
    duration = args.duration
    high = 45 if modern else 15 if omni else 30
    if duration is not None and not 3 <= duration <= high:
        raise ValueError(f"当前模型视频时长须为 3–{high} 秒的整数，请确认拆镜或调整规格。")
    settings = {"resolution": args.resolution or "1080p"}
    if modern:
        settings["prompt_mode"] = args.prompt_mode or "director"
    elif duration is None and (args.action != "edit" or omni):
        duration = 5
    if duration is not None:
        settings["duration"] = duration
    if args.action == "text-video":
        settings["aspect_ratio"] = args.aspect_ratio or ("adaptive" if modern else "16:9")
    if args.action in ("reference", "edit"):
        if args.aspect_ratio:
            settings["aspect_ratio"] = args.aspect_ratio
        elif omni and args.action == "reference" and not args.first:
            settings["aspect_ratio"] = "16:9"
    if getattr(args, "dynamic_range", None):
        if args.dynamic_range == "hdr" and settings["resolution"] == "720p":
            raise ValueError("当前 720p 不支持 HDR，请核对分辨率。")
        settings["dynamic_range"] = args.dynamic_range
    if getattr(args, "audio", None):
        if not omni and args.action not in ("reference", "edit"):
            raise ValueError("本包文生和图生的 --audio 仅用于 3.0 Omni。")
        settings["audio"] = args.audio
    if omni and args.action == "edit":
        settings["multi_shot"] = False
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
    import jobs
    path = jobs.checked_path(args.draft_state)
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
    if identifier == str(src["task_id"]):
        raise ValueError("样片产物与任务号相同，请重新查询核对。")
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
    if not row or row.get("status") != "succeeded" or row.get("model", MODEL) != MODEL:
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
        if state.get("model") in (LEGACY, OMNI):
            result["model"] = state["model"]
            if output.get("duration") is not None:
                result["actual_duration"] = safe_log.number(output["duration"])
            usage = row.get("usage") or {}
            for field in ("output_duration", "input_duration", "output_count", "input_count"):
                if usage.get(field) is not None:
                    result[field] = safe_log.number(usage[field])
            if row.get("billing") is not None:
                result["billing"] = safe_log.billing(row["billing"])
            for field in ("final_unit_deduction", "final_balance_deduction"):
                if row.get(field) is not None:
                    result[field] = safe_log.number(row[field])
        return
    import jobs
    verify_identity(state, key)
    if row.get("model", MODEL) != MODEL:
        raise ValueError("返回模型与本次记录不符，请核对原单。")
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
        preview["aspect_ratio"] = "跟随首帧"
    elif cfg.get("aspect_ratio") == "adaptive":
        preview["aspect_ratio"] = "adaptive：优先识别提示词，未识别则用 16:9"
    if cfg["resolution"] == "480p":
        preview.update(stage="draft", billing_type="480p 样片，1 笔独立计费；转 1080p 需在 14 天内另行确认并计费。")
    else:
        preview.update(stage="direct_final", billing_type="直接生成 1080p 正片，1 笔视频生成费用。")
    if cfg["prompt_mode"] == "precision":
        preview["permission_notice"] = "precision 需额外白名单，未开通请勿提交。"
