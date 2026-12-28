"""Strict, offline HTML-to-assistant handoff. No credentials or approval in JSON."""
import argparse
import base64
import binascii
import json
import math
import struct
from pathlib import Path

SCHEMA = "kling-product-video/v1"
RATIOS = ("16:9", "9:16", "1:1", "3:4", "4:3", "21:9")


def validate_prompt(prompt):
    if not isinstance(prompt, str) or not prompt.strip():
        raise ValueError("视频提示词不能为空")
    english = sum(ord(c) < 128 for c in prompt)
    if english / 26000 + (len(prompt) - english) / 11000 > 1:
        raise ValueError("视频提示词超出可灵 4.0 长度限制")


def decode_image(raw):
    prefix, sep, value = raw.partition(",")
    if not sep or prefix not in ("data:image/png;base64", "data:image/jpeg;base64"):
        raise ValueError("HTML 图片必须是 PNG/JPEG base64 data URL")
    try:
        data = base64.b64decode(value, validate=True)
    except (ValueError, binascii.Error) as exc:
        raise ValueError("HTML 图片 base64 无效") from exc
    image_dimensions(data)
    return data


def image_dimensions(data):
    if not 0 < len(data) <= 30 * 1024**2:
        raise ValueError("图片必须为 30 MB 以内的 PNG/JPEG")
    if data.startswith(b"\x89PNG\r\n\x1a\n") and len(data) >= 24 and data[12:16] == b"IHDR":
        return struct.unpack(">II", data[16:24])
    if data.startswith(b"\xff\xd8"):
        pos = 2
        while pos < len(data):
            if data[pos] != 255:
                break
            while pos < len(data) and data[pos] == 255:
                pos += 1
            if pos >= len(data):
                break
            marker = data[pos]
            pos += 1
            if marker in (0xD8, 0x01) or 0xD0 <= marker <= 0xD7:
                continue
            if marker in (0xD9, 0xDA) or pos + 2 > len(data):
                break
            length = int.from_bytes(data[pos:pos + 2], "big")
            if length < 2 or pos + length > len(data):
                break
            if marker in (0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7, 0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF) and length >= 7:
                height, width = struct.unpack(">HH", data[pos + 3:pos + 7])
                return width, height
            pos += length
    raise ValueError("无法解析 PNG/JPEG 图片尺寸")


def check_frame(raw, ratio):
    if raw.startswith("data:image/"):
        data = decode_image(raw)
    elif "://" in raw:
        raise ValueError("图生视频请使用本地 PNG/JPEG 或 HTML 上传图片，以便核验画幅和尺寸")
    else:
        path = Path(raw)
        if path.suffix.lower() not in (".png", ".jpg", ".jpeg"):
            raise ValueError("关键帧仅支持 PNG/JPEG")
        if path.stat().st_size > 30 * 1024**2:
            raise ValueError("关键帧不能超过 30 MB")
        data = path.read_bytes()
    width, height = image_dimensions(data)
    if min(width, height) < 300 or not 0.4 <= width / height <= 2.5:
        raise ValueError("关键帧宽高至少 300px，宽高比需在 2:5 到 5:2 之间")
    a, b = map(int, ratio.split(":"))
    if not math.isclose(width / height, a / b, rel_tol=0.01):
        raise ValueError(f"图片尺寸 {width}x{height} 不符合所选 {ratio}；请先由用户确认裁切或补白，不可静默改变画幅")


def load_config(cli):
    path = Path(cli.config).resolve()
    if path.stat().st_size > 45 * 1024**2:
        raise ValueError("配置文件过大（最多 45 MB）")
    obj = json.loads(path.read_text(encoding="utf-8"))
    allowed = {"schema", "sku", "action", "prompt", "first", "last", "settings"}
    if not isinstance(obj, dict) or set(obj) - allowed:
        raise ValueError("配置包含未允许字段；不得包含密钥、确认编号、提交开关或任意命令")
    if obj.get("schema") != SCHEMA or obj.get("action") not in ("animate", "text-video"):
        raise ValueError("不支持的配置版本或视频动作")
    validate_prompt(obj.get("prompt"))
    settings = obj.get("settings")
    if not isinstance(settings, dict) or set(settings) != {"duration", "resolution", "aspect_ratio", "dynamic_range"}:
        raise ValueError("settings 必须包含 duration、resolution、aspect_ratio、dynamic_range")
    duration = settings["duration"]
    if type(duration) is not int or not 3 <= duration <= 30:
        raise ValueError("时长必须为 3–30 的整数")
    if settings["resolution"] not in ("720p", "1080p", "4k") or settings["aspect_ratio"] not in RATIOS:
        raise ValueError("清晰度或画幅无效")
    if settings["dynamic_range"] not in ("sdr", "hdr"):
        raise ValueError("动态范围无效")
    if settings["dynamic_range"] == "hdr" and settings["resolution"] == "720p":
        raise ValueError("HDR 仅支持 1080p/4k")
    if not isinstance(obj.get("sku", ""), str) or len(obj.get("sku", "")) > 200:
        raise ValueError("SKU 必须为不超过 200 字符的文本")
    for role in ("first", "last"):
        raw = obj.get(role)
        if raw is not None:
            if not isinstance(raw, str) or not raw.startswith("data:image/"):
                raise ValueError("HTML 配置中的图片必须为内嵌 data URL，不接受任意本地路径")
            check_frame(raw, settings["aspect_ratio"])
    if obj["action"] == "animate" and not obj.get("first"):
        raise ValueError("图生视频缺少商品首帧图")
    if obj["action"] == "text-video" and (obj.get("first") or obj.get("last")):
        raise ValueError("文生视频不接受图片，请改用图生视频")
    return argparse.Namespace(action=obj["action"], prompt_text=obj["prompt"],
        prompt_file=None, state=cli.state, estimate=cli.estimate, dry_run=cli.dry_run,
        submit_approved=cli.submit_approved, duration=duration,
        resolution=settings["resolution"], aspect_ratio=settings["aspect_ratio"],
        dynamic_range=settings["dynamic_range"], first=obj.get("first"), last=obj.get("last"),
        middle=[], reference=[], handoff_sku=obj.get("sku", ""))
