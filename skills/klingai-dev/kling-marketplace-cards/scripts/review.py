"""Local review of a single chargeable request. The host obtains consent in the chat."""
import hashlib
import json
import secrets
from pathlib import Path
from urllib.parse import urlsplit, urlunsplit

import account
import jobs
import purchase


def asset_label(media_type, label, source):
    if "://" in source:
        uri = urlsplit(source)
        source = urlunsplit((uri.scheme, uri.netloc, uri.path, "", ""))
    return {"type": media_type, "id": label, "source": source}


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


def handle(args, body, assets, route, api, *, info, credentials):
    state = Path(args.state).resolve()
    region, key, source = credentials
    settings = body["settings"]
    is_image = args.action == "image"
    contents = body.get("contents", [])
    prompt = body["prompt"] if "prompt" in body else contents[0]["text"]
    default_ratio = "沿用边界帧构图" if args.action in ("animate", "frames") else "接口默认（未指定）"
    preview = {
        "status": "dry_run" if args.dry_run else "awaiting_confirmation",
        "provider": "可灵B端",
        "dry_run": args.dry_run, "action": args.action, "route": route, "region": region,
        "prompt": prompt, "assets": assets, "inputs": [m["type"] for m in contents] or ["prompt"],
        "estimate": args.estimate or "未取得本账号适用单价，金额待核对",
        "settings": settings, "aspect_ratio": settings.get("aspect_ratio", default_ratio),
        "resolution": settings.get("resolution", "接口默认（未指定）"),
        "planned_tasks": 1, "generation_tasks": 0,
        "billing_type": "可灵 B 端图片生成，1 张" if is_image else "可灵 B 端视频生成，1 段",
    }
    if not is_image:
        preview["duration_seconds"] = settings.get("duration", "接口默认（未指定）")
    preview.update(info)
    preview["needs_bind"] = not bool(key)
    if purchase.quote(args):
        preview["quote"]=purchase.quote(args)
        if "estimate" in preview and not getattr(args,"estimate",None):
            preview["estimate"]=preview["quote"]["estimated_credits"]+" "+preview["quote"]["pool"]+"积分，"+preview["quote"]["basis"]
    if args.dry_run:
        return preview

    if region != account.region() or (key, source) != account.key_and_source():
        raise ValueError("账号或区域已变化，请重新预览。")
    key_hash = hashlib.sha256(key.encode()).hexdigest() if key else None
    fingerprint = digest([account.USER_AGENT, str(state), region, route, info["requested_model"], source, args.action, body, assets, preview["estimate"]])
    fingerprint=digest([fingerprint,preview.get("quote"),getattr(args,"_review_scope",None)])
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
        account_changed = saved.get("credential") != key_hash
        if not same_request or saved.get("id") != args.submit_approved or account_changed:
            raise ValueError("预览已失效或与本次请求不符。请重新展示完整预览，等待用户确认。")
        if not key:
            raise ValueError("请先绑定可灵账号，再重新预览并确认生成。")
        saved["used"] = True
        jobs.save(path, saved)
        return jobs.submit_once(api, route, key, body, args, region)
