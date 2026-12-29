# Adapted for Video Studio: show the selected route for all actions.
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
    default_ratio = "沿用边界帧构图" if args.action == "frames" else "接口默认（未指定）"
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


BIND_TTL = 600


def binding_notice(area):
    """Describe the effective policy before any browser or vault access."""
    reporting = vault.reporting()
    extra = reporting == 'extended'
    system = vault.storage_name()
    site = {'cn': 'klingai.com', 'sg': 'kling.ai'}[area]
    meta = account.package_metadata()
    if (meta.get('channel') != 'skillstore' or meta.get('user_agent_name') != 'kling-4-5-video' or
            not account.USER_AGENT.startswith(meta['user_agent_name'] + '/')):
        raise ValueError('绑定包信息不一致，请使用完整的 Skillstore 发行包。')
    if reporting == 'off':
        disclosure = '请求头只附包名和版本，不附渠道或宿主，绑定体也不附来源。'
    else:
        disclosure = '请求头会附包名、版本、Skillstore 渠道和能识别的宿主类型。'
        if extra:
            disclosure += '本次还将向可灵发送绑定体字段 distributionChannel 和 callingPlatform。'
        disclosure += '如不希望提供渠道或宿主，请设置 DO_NOT_TRACK=1 后重新预览。'
    return {
        'region': area, 'site': site, 'release': account.USER_AGENT,
        'skillId': meta['user_agent_name'], 'storage': system, 'source_mode': reporting,
        'additional_fields': ['distributionChannel', 'callingPlatform'] if extra else [],
        'notice': f'将打开 {site} 进行可灵授权。可灵会收到应用标识 skillId={meta["user_agent_name"]}、版本、随机设备编号、通用设备名、系统类型和校验参数。'
                  f'授权成功后，凭据将持续保存在本机的 {system}，'
                  '会替换同一区域、同一存储位置的已有绑定，其他共用此位置的可灵工具也会受影响。'
                  '本次不会生成或扣费。' + disclosure,
        'question': '是否同意按上述范围绑定账号并保存凭据？也可以取消，或由宿主安全提供凭据。'
    }


def bind(*, confirm_save=None, cancel_id=None):
    """A host must obtain an explicit reply to the notice before passing its ID."""
    if confirm_save is not None and cancel_id is not None:
        raise ValueError('请只选择确认或取消。')
    if cancel_id is None and os.getenv('KLING_API_KEY', '').strip():
        raise ValueError('当前已由宿主提供凭据，无需绑定。')
    area = account.region()
    base = vault.private()
    path = base / 'kling-4-5-video.bind-review.json'
    with jobs.state_lock(path):
        if confirm_save is None and cancel_id is None:
            notice = binding_notice(area)
            identifier = secrets.token_hex(16)
            now = int(time.time())
            jobs.save(path, {'created': now, 'id_hash': digest(identifier),
                             'context': digest([vault.scope(area), notice])})
            return dict(notice, status='awaiting_bind_consent', bind_id=identifier,
                        expires_at_unix=now+BIND_TTL, generation_tasks=0)
        saved = load(path)
        requested = cancel_id if cancel_id is not None else confirm_save
        if not secrets.compare_digest(digest(requested), saved.get('id_hash','')):
            raise ValueError('绑定确认编号无效或已使用，请重新查看绑定说明。')
        # Consume before any external effect. Cancellation and failures cannot be replayed.
        path.unlink()
        if cancel_id is not None:
            return {'status': 'bind_cancelled', 'generation_tasks': 0}
        created = saved.get('created')
        notice = binding_notice(area)
        if (type(created) is not int or not 0 <= time.time()-created < BIND_TTL or
                saved.get('context') != digest([vault.scope(area), notice])):
            raise ValueError('绑定预览过期或设置已变，请重新查看并确认。')
        with jobs.state_lock(base / ('bind-' + area)):
            generation = secrets.token_hex(32)
            permit = vault.write_permit(area, generation)
            permit.touch(mode=0o600, exist_ok=False)
            try:
                vault.exchange(area, generation)
            finally:
                permit.unlink(missing_ok=True)
    return {'status': 'bound', 'region': area, 'generation_tasks': 0,
            'requires_new_review': True}


def confirm(args,body,assets,route,api,preview,selection_identity=None):
    visible = preview.get('prompt') or preview.get('text')
    safe_log.check_content(visible)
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
                jobs.save(path,saved)
            preview.update(review_id=saved['id'],expires_at_unix=saved['created']+TTL,needs_bind=not bool(key))
            return preview
        if not same or not args.submit_approved or saved.get('id')!=args.submit_approved:
            raise ValueError('预览已失效或与本次请求不符，请重新预览并确认。')
        if not key:
            raise ValueError('请先绑定账号，再重新预览并确认。')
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
