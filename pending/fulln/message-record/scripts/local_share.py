"""Prepare only the files and display fields selected for a public share."""

import base64
import hashlib
import json
import mimetypes
from pathlib import Path

MAX_SNAPSHOT = 128 * 1024
MAX_IMAGE = 4 * 1024 * 1024
MAX_IMAGES_TOTAL = 5 * 1024 * 1024
MAX_REPORT_HTML = 24 * 1024 * 1024
SNAPSHOT_FIELDS = {"title", "summary", "stats", "quotes", "speakers"}


def report_marker(code: str) -> str:
    # A public document identifier, independent of the private device credential.
    tag = hashlib.sha256(("message-record-html:" + code).encode()).hexdigest()
    return f'<meta name="message-record-id" content="{tag}">'


def report_html_payload(path, generated_hashes, marker, *, request_key=None):
    """Return an explicitly confirmed report HTML payload, preserving exact UTF-8 bytes."""
    with Path(path).open("rb") as source:
        raw = source.read(MAX_REPORT_HTML + 1)
    if len(raw) > MAX_REPORT_HTML:
        raise ValueError("报告 HTML 最多 24 MiB")
    try:
        text = raw.decode("utf-8")
    except UnicodeDecodeError as exc:
        raise ValueError("报告 HTML 必须是 UTF-8 文件") from exc
    digest = hashlib.sha256(raw).hexdigest()
    if digest not in generated_hashes and marker not in text[:4096]:
        # Older Windows clients cached the digest before writing CRLF on disk.
        lf_digest = hashlib.sha256(raw.replace(b"\r\n", b"\n")).hexdigest()
        if lf_digest not in generated_hashes:
            raise ValueError("这份 HTML 不是该聊天记录生成的报告，或文件已被修改")
    return {
        "html": text,
        "confirmed": True,
        "request_key": request_key or digest,
    }


def share_payload(snapshot_path, template, image_paths, request_key=None):
    with Path(snapshot_path).open("rb") as source:
        raw = source.read(MAX_SNAPSHOT + 1)
    if len(raw) > MAX_SNAPSHOT:
        raise ValueError("分享内容过大")
    snapshot = json.loads(raw)
    if (
        not isinstance(snapshot, dict)
        or snapshot.keys() - SNAPSHOT_FIELDS
        or not isinstance(snapshot.get("title"), str)
    ):
        raise ValueError("请提供已核对的分享摘要 JSON")
    summary = snapshot.get("summary", "")
    stats = snapshot.get("stats", {})
    speakers = snapshot.get("speakers", [])
    if (
        not isinstance(summary, str)
        or not isinstance(stats, dict)
        or any(type(value) not in (int, float) for value in stats.values())
        or not isinstance(speakers, list)
        or any(not isinstance(speaker, str) for speaker in speakers)
    ):
        raise ValueError("分享摘要只接受文字、数字统计和发言人列表")
    quotes = snapshot.get("quotes", [])
    if not isinstance(quotes, list) or any(
        not isinstance(quote, dict) or quote.keys() != {"speaker", "text"}
        or any(not isinstance(value, str) for value in quote.values())
        for quote in quotes
    ):
        raise ValueError("引文只包含发言人和经确认的原话")

    if len(image_paths) > 12:
        raise ValueError("每份分享最多使用 12 张配图")
    images = []
    total = 0
    for path in image_paths:
        content_type = mimetypes.guess_type(path)[0]
        if content_type not in {"image/png", "image/jpeg", "image/webp"}:
            raise ValueError("配图须为 PNG、JPEG 或 WebP")
        with Path(path).open("rb") as source:
            content = source.read(MAX_IMAGE + 1)
        total += len(content)
        if len(content) > MAX_IMAGE or total > MAX_IMAGES_TOTAL:
            raise ValueError("单张配图最多 4 MiB，合计最多 5 MiB")
        images.append(
            {"content_type": content_type, "data": base64.b64encode(content).decode("ascii")}
        )

    payload = {"template_id": template, "snapshot": snapshot, "images": images}
    encoded = json.dumps(payload, ensure_ascii=False, allow_nan=False).encode()
    return {
        **payload,
        "confirmed": True,
        "request_key": request_key or hashlib.sha256(encoded).hexdigest(),
    }
