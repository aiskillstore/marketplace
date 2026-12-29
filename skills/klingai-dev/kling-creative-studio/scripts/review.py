# Modified 2026-12-16: select the reviewed video model using scoped permission evidence.
# 2026-12-15: P0 security update.
# Modified 2026-12-15: Kling 4.5 Preview integration and draft workflow.
"""Local review of a single chargeable request. The host obtains consent in the chat."""
import hashlib
import json
import secrets
from pathlib import Path
import os
import time
import safe_log
import vault

import account
import jobs
import purchase
import preview45 as v45
import model_access


def asset_label(media_type, label, source):
    if "://" in source:
        source = '远程素材#' + digest(source)[:12]
    else:
        source = Path(source).name
    return {"type": media_type, "id": label, "source": source}


def digest(value):
    encoded = json.dumps(value, sort_keys=True, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(encoded).hexdigest()


def preview_path(state):
    return state.with_name(state.name + ".review.json")


def cancel(filename):
    state = jobs.checked_path(filename)
    if not state.parent.exists():
        return {"status": "no_pending_review", "generation_tasks": 0}
    path = preview_path(state)
    with jobs.state_lock(path):
        if state.exists():
            raise ValueError("已有提交记录，请用 collect 查询原单。")
        path.unlink(missing_ok=True)
    return {"status": "cancelled", "generation_tasks": 0}


def handle(args, body, assets, route, api, *, identity=None):
    state = jobs.checked_path(args.state)
    region = args.region
    settings = body["settings"]
    is_image = args.action == "image"
    contents = body.get("contents", [])
    prompt = body.get("prompt") or next((m["text"] for m in contents if m["type"] == "prompt"), None)
    default_ratio = "沿用边界帧构图" if args.action in ("animate", "frames") else "接口默认（未指定）"
    preview = {
        "status": "dry_run" if args.dry_run else "awaiting_confirmation",
        "dry_run": args.dry_run, "action": args.action, "route": route, "region": region,
        "prompt": prompt, "assets": assets, "inputs": [m["type"] for m in contents] or ["prompt"],
        "settings": settings, "aspect_ratio": settings.get("aspect_ratio", default_ratio),
        "resolution": settings.get("resolution", "接口默认（未指定）"),
        "planned_tasks": 1, "generation_tasks": 0,
        "billing_type": "可灵 B 端图片生成，1 张" if is_image else "可灵 B 端视频生成，1 段",
    }
    if not is_image:
        preview["duration_seconds"] = settings.get("duration", "接口默认（未指定）")
    preview["model"] = route.rsplit("/", 1)[1]
    if args.action in model_access.ACTIONS:
        preview["model_selection"] = args.model_selection
    v45.describe(preview, body, args)
    return confirm(args,body,assets,route,api,preview,identity)


TTL = 900


def fresh(saved):
    t = saved.get('created')
    return type(t) is int and 0 <= time.time()-t < TTL and saved.get('used') is False


def load(path):
    if path.is_symlink():
        raise ValueError('预览记录不可为链接。')
    return json.loads(path.read_text(encoding='utf-8')) if path.exists() else {}


def bind(filename=None, rid=None):
    if bool(filename) != bool(rid):
        raise ValueError('请同时指定本次记录和预览编号。')
    if os.getenv('KLING_API_KEY','').strip():
        raise ValueError('当前已由宿主提供凭据，请先在宿主侧切换来源。')
    area = account.region()
    generation = secrets.token_hex(32)
    with jobs.state_lock(vault.private()/('bind-'+area)):
        if not filename:
            import trial_pricing
            first = trial_pricing.missing()
            vault.exchange(area,generation)
            return {'status':'bound','first_bind':first,'region':area,'generation_tasks':0}
        state = jobs.checked_path(filename)
        path = preview_path(state)
        with jobs.state_lock(path):
            saved = load(path)
            if (state.exists() or not fresh(saved) or saved.get('id') != rid or saved.get('region')!=area
                or saved.get('release')!=account.USER_AGENT or saved.get('state_tag')!=digest(str(state))
                or saved.get('source')!='missing' or saved.get('credential') is not None
                or saved.get('binding') or account.snapshot()[0]):
                raise ValueError('绑定与待确认记录不符，请重新预览。')
            # A failed or interrupted exchange is never resumed by another bind.
            saved['binding']=generation
            jobs.save(path,saved)
            key=vault.exchange(area,generation)
            if (not fresh(saved) or load(path)!=saved or state.exists() or account.region()!=area
                or account.snapshot()!=(key,'system',generation)):
                raise ValueError('绑定期间预览已变化或过期，请重新确认。')
            saved.update(used=True,binding=None)
            jobs.save(path,saved)
            return dict(status="bound",first_bind=True,region=area,needs_new_review=True,
                        generation_tasks=0,_draft=saved.get("draft"))


def confirm(args,body,assets,route,api,preview,selection_identity=None):
    visible = preview.get('prompt') or preview.get('text')
    safe_log.check_content(visible)
    if purchase.quote(args):
        preview["quote"]=purchase.quote(args)
        if "estimate" in preview and not getattr(args,"estimate",None):
            preview["estimate"]=preview["quote"]["estimated_credits"]+" "+preview["quote"]["pool"]+"积分，"+preview["quote"]["basis"]
    if args.dry_run:
        return preview
    state=jobs.checked_path(args.state)
    area=args.region
    if area!=account.region():
        raise ValueError('预览区域已变更。')
    key,source,epoch=account.snapshot()
    if selection_identity is not None and selection_identity != (key, source, epoch):
        raise ValueError("账号已变更，请按当前账号重新预览。")
    safe_log.check_content(visible,key)
    if key and key in json.dumps(body,ensure_ascii=False):
        raise ValueError('输入中包含当前凭据，未提交。')
    if args.action==v45.DRAFT and key:
        v45.verify_identity(args.source_receipt,key)
    # Bind the actual route and explicit/auto intent. A changed model always needs a new review.
    choice = preview.get("model_selection", {}).get("mode", "fixed")
    mark = digest([account.USER_AGENT, str(state),area,route,args.action,body,assets,choice])
    mark=digest([mark,preview.get("quote"),getattr(args,"_review_scope",None)])
    identity = dict(credential=jobs.key_hash(key) if key else None,source=source,epoch=epoch)
    path=preview_path(state)
    state.parent.mkdir(parents=True,exist_ok=True)
    with jobs.state_lock(path):
        if state.exists():
            raise FileExistsError()
        saved=load(path)
        same=(fresh(saved) and not saved.get('binding') and saved.get('fingerprint')==mark and
              all(saved.get(k)==v for k,v in identity.items()))
        if args.submit_approved is None:
            if not same:
                saved=dict(identity,id=secrets.token_hex(16),created=int(time.time()),used=False,
                           fingerprint=mark,region=area,state_tag=digest(str(state)),release=account.USER_AGENT)
                if not key and getattr(args,"_purchase",None):
                    saved["draft"]=args._purchase
                jobs.save(path,saved)
            preview.update(review_id=saved['id'],expires_at_unix=saved['created']+TTL,needs_bind=not bool(key))
            return preview
        if not same or not args.submit_approved or saved.get('id')!=args.submit_approved:
            raise ValueError('预览已失效或与本次请求不符，请重新预览并确认。')
        if not key:
            raise ValueError('请携带这项原预览编号和记录完成首次绑定，再按用户确认提交。')
        if args.action==v45.DRAFT:
            v45.verify_live(args.source_receipt,key,api)
        if not fresh(saved) or account.snapshot()!=(key,source,epoch) or account.region()!=area:
            raise ValueError('预览已超时或账号已变更，请重新确认。')
        if args.action in model_access.ACTIONS:
            current = model_access.selection(args, area, (key, source, epoch))
            if choice == "auto" and (current["access_45"] == "granted") != (route in v45.ROUTES.values()):
                raise ValueError("当前默认模型已变化，请重新预览并确认。")
        saved['used']=True
        jobs.save(path,saved)
        return jobs.submit_once(api,route,key,body,args,area,identity=(key,source,epoch))
