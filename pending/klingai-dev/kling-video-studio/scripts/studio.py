# Adapted for Kling Video Studio 2.1.2: preserve 4.0 media roles and select compatible 4.5 routes.
"""可灵 AI 视频工作室。生成调用使用可灵开放平台当前账号。"""
import argparse
import safe_log
import base64
import json
import trial_pricing
import os
import sys
import time
from pathlib import Path
from urllib import error, parse, request

import account
import jobs
import review
import preview45 as v45
import purchase
import model_access
from download import fetch_output

ROUTES = {
    "image": "/image-generation/kling-4.0",
    "text-video": "/text-to-video/kling-4.0",
    "frames": "/image-to-video/kling-4.0",
    "reference": "/omni-video/kling-4.0",
    "edit": "/omni-video/kling-4.0",
}
VIDEO_RATIOS = ("16:9", "9:16", "1:1", "3:4", "4:3", "21:9")
IMAGE_RATIOS = (*VIDEO_RATIOS, "3:2", "2:3")


def https_url(raw):
    parsed = parse.urlsplit(raw)
    if parsed.scheme != "https" or not parsed.hostname or parsed.username or parsed.password:
        raise ValueError("远程素材需要可读取的 HTTPS URL")
    return raw


def image_value(raw, frame45=False):
    if "://" in raw:
        return https_url(raw)
    path = Path(raw)
    if path.suffix.lower() not in {".png", ".jpg", ".jpeg"} or not 0 < path.stat().st_size <= 30 * 1024**2:
        raise ValueError("本地图片须为 30 MB 以内的 PNG 或 JPEG")
    data = path.read_bytes()
    if not (data.startswith(b"\x89PNG\r\n\x1a\n") or data.startswith(b"\xff\xd8\xff")):
        raise ValueError("本地素材内容不是 PNG 或 JPEG")
    if frame45:
        v45.validate_frame(data)
    return base64.b64encode(data).decode("ascii")


class SingleFrame(argparse.Action):
    def __call__(self, parser, namespace, values, option_string=None):
        if getattr(namespace, self.dest, None) is not None or not values.strip():
            parser.error("每个边界帧只能提供一张有效图片")
        setattr(namespace, self.dest, values)


def build(args, assets=None, *, route=None):
    if assets is None:
        assets = []
    region = getattr(args, "region", None) or account.region()
    if route is None:
        route = v45.choose(args, region, ROUTES)
    modern = route in v45.ROUTES.values()
    if args.action == v45.DRAFT:
        return v45.draft_request(args, assets)
    prompt = Path(args.prompt_file).read_text(encoding="utf-8").strip() if args.prompt_file else ""
    if not prompt and not (modern and args.action == "frames" and not args.prompt_file):
        raise ValueError("本任务需要非空提示词文件。")
    if modern:
        v45.validate_prompt(prompt)
    if modern:
        settings = v45.settings_for(args, True)
    else:
        settings = {}
        for field in ('duration','resolution','aspect_ratio','audio'):
            value = getattr(args,field,None)
            if value is not None:
                settings[field]=value
        if args.action in ('text-video','frames','reference','edit'):
            if args.action != 'edit':
                settings.setdefault('duration',5)
            if 'duration' in settings and not 3 <= settings['duration'] <= 30:
                raise ValueError('当前 4.0 视频时长须为 3–30 秒。')
        if args.action == 'text-video':
            settings.setdefault('aspect_ratio','16:9')
    if args.action == "text-video":
        return {"prompt": prompt, "settings": settings}
    slots = []
    if args.action == "image":
        if len(args.reference) > 10:
            raise ValueError("单张关键帧最多接受 10 张参考图")
        settings.update(result_type="single", n=1, resolution="2k")
        slots = [("refer_image", f"ref{i}", value) for i, value in enumerate(args.reference, 1)]
    elif args.action == "frames":
        if not (args.first or args.last):
            raise ValueError("请提供首帧或尾帧。只有外观参考时用 reference。")
        if args.first:
            slots.append(("first_frame", "start", args.first))
        slots.extend(("middle_frame", f"mid{i}", value) for i, value in enumerate(args.middle, 1))
        if args.last:
            slots.append(("last_frame", "end", args.last))
        if len(slots) > 10:
            raise ValueError("首、中、尾关键帧总数最多 10 张")
    else:
        if args.action == "edit":
            slots.append(("base_video", "source", args.source_url))
        if args.action == "reference":
            if not args.ref:
                raise ValueError("请提供至少一份松散参考；仅锁定首尾画面时用 frames")
            if args.first:
                slots.append(("first_frame", "start", args.first))
            if args.last:
                slots.append(("last_frame", "end", args.last))
        roles = {"image": "refer_image", "video": "feature_video"}
        for i, (kind, value) in enumerate(args.ref, 1):
            if kind not in roles:
                raise ValueError("--ref 类型请使用 image 或 video")
            slots.append((roles[kind], f"r{i}", value))
        num_videos = sum(role in ("feature_video", "base_video") for role, _, _ in slots)
        num_images = len(slots) - num_videos
        if num_images > 10 or num_videos > 5:
            raise ValueError("单次任务最多 10 张图片（含边界帧）、5 段视频，含待编辑原片")
        if args.audio == "original" and not num_videos:
            raise ValueError("保留原声需要输入视频")
    contents = [{"type": "prompt", "text": prompt}] if prompt else []
    for role, label, value in slots:
        url = https_url(value) if role in ("feature_video", "base_video") else image_value(value,modern)
        contents.append({"type": role, "id": label, "url": url})
        if assets is not None:
            assets.append(review.asset_label(role, label, value))
    return {"contents": contents, "settings": settings}


def api(region, route, key, body=None):
    data = json.dumps(body).encode("utf-8") if body is not None else None
    req = request.Request(account.HOSTS[region] + route, data=data, headers={
        "Authorization": "Bearer " + key, "User-Agent": account.user_agent(), "Content-Type": "application/json"})
    try:
        with request.build_opener(account.NoRedirect()).open(req, timeout=60) as response:
            obj = json.load(response)
            trial_pricing.check(obj, region, route, body)
    except error.HTTPError as exc:
        detail = trial_pricing.http_detail(exc)
        trial_pricing.check(detail,region,route,body)
        if exc.code == 403 and route in v45.ROUTES.values() and isinstance(detail,dict) and str(detail.get('code')) == '1103':
            raise model_access.ResourceDenied() from None
        raise ValueError(f"可灵接口返回 HTTP {exc.code}") from exc
    if route in v45.ROUTES.values() and str(obj.get("code")) == "1103":
        raise model_access.ResourceDenied()
    if str(obj.get("code")) != "0":
        raise ValueError('接口未成功，未输出服务端原文。')
    return obj["data"]


def get_key():
    key, _ = account.key_and_source()
    if not key:
        raise ValueError("缺少可灵凭证。用 bind 完成浏览器授权，或由宿主提供 KLING_API_KEY。")
    return key


def submit(args):
    assets = []
    args.region = account.region()
    # Offline dry runs never prompt for access to the system keychain.
    identity = None
    if args.action in model_access.ACTIONS and args.region == "cn":
        if not args.dry_run or os.getenv("KLING_API_KEY", "").strip():
            identity = account.snapshot()
    args.model_selection = model_access.selection(args, args.region, identity)
    route = v45.choose(args, args.region, ROUTES)
    body = build(args, assets, route=route)
    if not args.dry_run or getattr(args,"bind_first",False) or hasattr(args,"_restoring"):
        purchase.prepare(args,body,route,args.state,account.key_and_source()[0],args.region)
    return review.handle(args, body, assets, route, api, identity=identity)


def collect(args):
    path = jobs.checked_path(args.state)
    state = json.loads(path.read_text(encoding="utf-8"))
    if state["region"] not in account.HOSTS or state["action"] not in (*ROUTES, v45.DRAFT):
        raise ValueError("任务记录中的区域或类型无效")
    if state.get("model") == v45.MODEL and state["region"] != "cn":
        raise ValueError("4.5 Preview 仅支持北京区任务。")
    if state["region"] != account.region():
        raise ValueError("请切回原任务区域和账号后再查询，不能跨区发送凭证。")
    key = get_key()
    if state.get('credential_sha256') not in (None,jobs.key_hash(key)):
        raise ValueError('账号已变化，请切回原凭据。')
    if state.get('task_id') and state.get('guard'):
        jobs.release(state)
    if state.get("model") == v45.MODEL:
        v45.verify_identity(state, key)
    if args.wait < 0:
        raise ValueError("等待秒数须为非负整数")
    if args.task_id and state.get("task_id") and str(state["task_id"]) != args.task_id:
        raise ValueError("该记录已对应其他任务")
    deadline = time.monotonic() + args.wait
    kind = "image" if state["action"] == "image" else "video"
    while True:
        if not state.get("task_id"):
            state = jobs.recover(api, path, key, args.task_id)
        task_id = state.get("task_id")
        result = {"status": "submission_unknown", "state": str(path)}
        if state.get('external_task_id'):
            result['tracking_id']=safe_log.identifier(state['external_task_id'])
        if task_id:
            task_id=safe_log.identifier(task_id)
            rows = api(state["region"], "/tasks?" + parse.urlencode({"task_ids": task_id}), key)
            row = next((r for r in rows if str(r.get("id")) == str(task_id)), None)
            if row is None:
                result = {"task_id": task_id, "status": "not_yet_visible"}
            else:
                if row.get('external_id') and state.get('external_task_id') and row['external_id']!=state['external_task_id']:
                    raise ValueError('原任务外部编号不符。')
                status = row['status']
                if status not in ('submitted','processing','succeeded','failed'):
                    raise ValueError('任务状态未知，请只查询原单。')
                result = {"task_id": task_id, "status": status}
                if status == "succeeded":
                    media = [m for m in row.get("outputs") or [] if m.get("type") == kind]
                    output = next((m for m in media if m.get("url")), media[0] if media else {})
                    v45.collect_metadata(path, state, row, output, result, key)
                    url = output.get("url")
                    if not url:
                        raise ValueError("服务端已完成但未返回对应媒体，请用原任务查询。")
                    url = https_url(url)
                    if args.output:
                        target = Path(args.output)
                        if target.exists() or target.is_symlink() or jobs.checked_path(target) in (path, review.preview_path(path)):
                            raise ValueError("输出文件不能覆盖任务记录")
                        fetch_output(url, target)
                        result["file"] = str(target.resolve())
                    else:
                        result['download_ready']=True
                    return result
                if status == "failed":
                    purchase.failed(path,row,state,kind)
                    raise ValueError('生成失败，请在原区域核对任务，未自动重提。')
                if status not in ("submitted", "processing"):
                    return result
        remaining = deadline - time.monotonic()
        if remaining <= 0:
            return result
        time.sleep(min(10, remaining))


def main():
    if purchase.dispatch(submit):
        return
    parser = safe_log.Parser(description=__doc__)
    commands = parser.add_subparsers(dest="action", required=True)
    commands.add_parser("auth", help="只读查看账号状态与区域")
    sub=commands.add_parser('bind',allow_abbrev=False,help='用浏览器绑定，可关联一次已确认的预览')
    sub.add_argument("--package-media",choices=("image","video","none"),default="video")
    sub.add_argument('--state')
    sub.add_argument('--review-id')
    sub=commands.add_parser('reconcile',allow_abbrev=False,help='仅在人工核实原单后解除不明提交保护，不生成')
    sub.add_argument('--state',required=True)
    sub.add_argument('--confirmed-checked',required=True,metavar='TRACKING_ID')
    for name in (*ROUTES, v45.DRAFT):
        sub = commands.add_parser(name, allow_abbrev=False)
        if name != v45.DRAFT:
            sub.add_argument("--prompt-file", required=name != "frames")
        else:
            sub.add_argument("--draft-state", required=True, help="已成功查询的原 480p 样片记录")
            sub.add_argument("--draft-id", help="可选，核对原视频产物 ID，不是任务 ID")
        sub.add_argument("--state", required=True, help="每项任务一个固定 JSON 路径")
        purchase.options(sub)
        mode = sub.add_mutually_exclusive_group()
        mode.add_argument("--dry-run", action="store_true", help="本地预检，不保存预览编号")
        mode.add_argument("--submit-approved", metavar="REVIEW_ID", help="用户确认本次预览后提交一次")
        if name in ('text-video','frames'):
            sub.add_argument('--model',choices=('auto',*v45.ALIASES),default='auto',help='北京区按权限和规格自动选择，或指定 4.5 / 4.0')
            sub.add_argument('--prompt-mode',choices=('director','precision'),help='限 4.5；precision 需另有权限')
            sub.add_argument('--resolution',choices=('480p','720p','1080p','4k'),help='4.5 仅支持 480p 样片或 1080p 正片')
            sub.add_argument('--duration',type=int,help='4.5 为 3–45 秒，4.0 为 3–30 秒')
        if name == 'text-video':
            sub.add_argument('--aspect-ratio',choices=(*VIDEO_RATIOS,'adaptive'))
        if name == 'image':
            sub.add_argument('--reference',action='append',default=[])
            sub.add_argument('--aspect-ratio',choices=IMAGE_RATIOS,default='16:9')
        if name in ('reference','edit'):
            sub.add_argument('--duration',type=int,choices=range(3,31),default=5 if name=='reference' else None)
            sub.add_argument('--resolution',choices=('720p','1080p','4k'))
            sub.add_argument('--aspect-ratio',choices=VIDEO_RATIOS)
        if name in ('frames','reference'):
            sub.add_argument('--first',action=SingleFrame)
            sub.add_argument('--last',action=SingleFrame)
        if name == "frames":
            sub.add_argument("--middle", action="append", default=[])
        if name in ("reference", "edit"):
            sub.add_argument("--ref", nargs=2, action="append", default=[], metavar=("TYPE", "FILE_OR_URL"),
                             help="按提示词的引用顺序传 image 或 video，可多次使用")
            sub.add_argument("--audio", choices=("native", "original"))
        if name == "edit":
            sub.add_argument("--source-url", required=True)
    sub = commands.add_parser("cancel-review", help="作废本地预览")
    sub.add_argument("--state", required=True)
    sub = commands.add_parser("collect", help="查询原任务，可下载结果")
    sub.add_argument("--state", required=True)
    sub.add_argument("--output")
    sub.add_argument("--task-id", help="在控制台核实后的系统任务号，仅用于修复原记录")
    sub.add_argument("--wait", type=int, default=0)
    args = parser.parse_args()
    if args.action=='bind':
        result=review.bind(args.state,args.review_id)
        if result.get("first_bind") and args.package_media!="none":
            draft=result.pop("_draft",None)
            media=trial_pricing.media_of(draft["route"]) if draft else args.package_media
            result.update(trial_pricing.lookup(result["region"],media,"first_bind"))
            result.update(purchase.start(result["region"],media,draft))
            print(json.dumps(result,ensure_ascii=False))
            return
        result.pop("_draft",None)
    elif args.action=='reconcile':
        result=jobs.reconcile(args.state,args.confirmed_checked)
    elif args.action=='auth':
        region = account.region()
        identity = account.snapshot()
        key, source, _ = identity
        credentials = account.credential_status(region, key)
        result = {"region": region, "credentials": credentials, "source": source,
                  "access_45": {name: model_access.check(identity, region, name)[0]
                                for name in model_access.ACTIONS}}
        if credentials == "rejected":
            result["access_45"] = {name: "unknown" for name in model_access.ACTIONS}
    elif args.action == "cancel-review":
        result = review.cancel(args.state)
    elif args.action == "collect":
        result = collect(args)
    else:
        result = submit(args)
    safe_log.emit(result)


if __name__=='__main__':
    def run():
        try:
            main()
        except trial_pricing.BillingNotice as exc:
            trial_pricing.show_notice(exc)
    safe_log.entry(run)
