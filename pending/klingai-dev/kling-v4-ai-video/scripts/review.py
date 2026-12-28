"""Local review of a single chargeable request. The host obtains consent in the chat."""
import hashlib
import json
import secrets
from pathlib import Path
from urllib.parse import urlsplit, urlunsplit

import account
import jobs


def asset_label(media_type, label, source):
    if "://" in source:
        uri = urlsplit(source)
        source = urlunsplit((uri.scheme, uri.netloc, uri.path, "", ""))
    asset = {"type": media_type, "source": source}
    if label is not None:
        asset["id"] = label
    return asset


def digest(value):
    encoded = json.dumps(value, sort_keys=True, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(encoded).hexdigest()


def preview_path(state):
    return state.with_name(state.name + ".review.json")


def cancel(filename):
    state = Path(filename).resolve()
    if not state.parent.exists():
        return {"status": "no_pending_review", "generation_tasks": 0}
    path = preview_path(state)
    with jobs.state_lock(path):
        if state.exists():
            raise ValueError("已有提交记录，请用 collect 查询原单。")
        path.unlink(missing_ok=True)
    return {"status": "cancelled", "generation_tasks": 0}


def handle(args, body, assets, route, api):
    state = Path(args.state).resolve()
    region = account.region()
    settings = body["settings"]
    contents = body.get("contents", [])
    prompt = body["prompt"] if "prompt" in body else contents[0]["text"]
    default_ratio = "沿用边界帧构图" if args.action == "frames" else "接口默认（未指定）"
    preview = {
        "status": "dry_run" if args.dry_run else "awaiting_confirmation",
        "dry_run": args.dry_run, "action": args.action, "model": args.model, "route": route, "region": region,
        "prompt": prompt, "assets": assets, "inputs": [m["type"] for m in contents] or ["prompt"],
        "settings": settings, "aspect_ratio": settings.get("aspect_ratio", default_ratio),
        "resolution": settings.get("resolution", "接口默认（未指定）"),
        "planned_tasks": 1, "generation_tasks": 0,
        "billing_type": "可灵 B 端视频生成，1 段",
        "duration_seconds": settings.get("duration", "原片时长（若提示词指定时长则按提示词）"),
        "additional_watermarked_copy": body["options"]["watermark_info"]["enabled"],
    }
    if args.dry_run:
        return preview

    key, _ = account.key_and_source()
    key_hash = hashlib.sha256(key.encode()).hexdigest() if key else None
    fingerprint = digest([account.USER_AGENT, str(state), region, route, args.action, body, assets])
    path = preview_path(state)
    state.parent.mkdir(parents=True, exist_ok=True)
    with jobs.state_lock(path):
        if state.exists():
            raise FileExistsError(state)
        saved = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
        same_request = saved.get("fingerprint") == fingerprint
        if args.submit_approved is None:
            if not same_request or saved.get("credential") != key_hash or saved.get("used"):
                saved = {"id": secrets.token_hex(16), "fingerprint": fingerprint,
                         "credential": key_hash, "used": False}
                jobs.save(path, saved)
            preview["review_id"] = saved["id"]
            return preview

        if saved.get("used"):
            raise ValueError("本次确认已使用，请核对原任务记录。")
        account_changed = saved.get("credential") and saved["credential"] != key_hash
        if not same_request or saved.get("id") != args.submit_approved or account_changed:
            raise ValueError("预览已失效或与本次请求不符。请重新展示完整预览，等待用户确认。")
        if not key:
            raise ValueError("请先绑定可灵账号，再继续这次确认过的生成。")
        saved["used"] = True
        jobs.save(path, saved)
        return jobs.submit_once(api, route, key, body, args, region)
