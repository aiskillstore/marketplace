# Modified 2026-12-16 for the independent Kling4.5 animation release.
# Adapted for the 3D animation edition: select the reviewed video model using scoped permission evidence.
# 2026-12-15: P0 security update.
# Modified 2026-12-15: Kling 4.5 Preview integration and draft workflow.
"""小说转短剧剧本与分集改编｜可灵4.5。生成调用使用可灵开放平台当前账号。"""
import argparse
import safe_log
import base64
import json
import trial_pricing
import purchase
import os
import sys
import time
from pathlib import Path
from urllib import error, parse, request

import account
import jobs
import review
import preview45 as v45
import model_access
from download import fetch_output

ROUTES = {
    "image": "/image-generation/kling-4.0",
    "text-video": "/text-to-video/kling-4.0",
    "animate": "/image-to-video/kling-4.0",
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
    w,h=v45.frame_dimensions(data)
    if min(w,h)<=0 or w*h>85000000:
        raise ValueError("图片尺寸异常，请检查原文件。")
    if data.startswith(b"\x89PNG"):
        import zlib
        pos=8
        kinds=[]
        while pos+12<=len(data):
            size=int.from_bytes(data[pos:pos+4],"big")
            end=pos+size+12
            chunk=data[pos+4:pos+8]
            if end>len(data) or zlib.crc32(data[pos+4:end-4])!=int.from_bytes(data[end-4:end],"big"):
                raise ValueError("图片数据损坏，未提交。")
            kinds.append(chunk)
            pos=end
            if chunk==b"IEND":break
        if path.suffix.lower()!=".png" or b"IDAT" not in kinds or kinds[-1:]!=[b"IEND"] or pos!=len(data):
            raise ValueError("图片后缀不匹配或 PNG 不完整。")
    elif path.suffix.lower()==".png" or not data.endswith(b"\xff\xd9") or b"\xff\xda" not in data:
        raise ValueError("图片后缀不匹配或 JPEG 不完整。")
    try:
        from PIL import Image
    except ImportError:
        Image=None
    if Image is not None:
        import io
        try:
            with Image.open(io.BytesIO(data), formats=("PNG","JPEG")) as img:img.load()
        except Exception:
            raise ValueError("图片解码失败，请更换完整原图。") from None
    if frame45:
        v45.validate_frame(data)
    return base64.b64encode(data).decode("ascii")


class SingleValue(argparse.Action):
    def __call__(self, parser, namespace, values, option_string=None):
        if getattr(namespace, self.dest, None) is not None or not values.strip():
            parser.error("此参数只允许出现一次，且不能为空")
        setattr(namespace, self.dest, values)


def video_media(args, model):
    """Keep keyframes, visual references and the clip to edit distinct."""
    media = []
    if args.action == "edit":
        media.append(("base_video", "source", args.source_url))
    if args.action in ("animate", "reference"):
        if args.action == "animate" and not (args.first or args.last):
            raise ValueError("请提供首帧或尾帧。只有外观参考时使用 reference。")
        if args.last and not args.first and model != v45.LEGACY:
            raise ValueError("当前模型请在指定尾帧时同时提供首帧。")
        if args.first:
            media.append(("first_frame", "start", args.first))
        for i, raw in enumerate(getattr(args, "middle", []), 1):
            media.append(("middle_frame", f"mid{i}", raw))
        if args.last:
            media.append(("last_frame", "end", args.last))
    if args.action in ("reference", "edit"):
        if args.action == "reference" and not args.ref:
            raise ValueError("请提供角色、场景或动作参考。仅指定首尾帧时用 animate。")
        for i, (kind, raw) in enumerate(args.ref, 1):
            if kind not in ("image", "video"):
                raise ValueError("请用 --ref image 或 --ref video 指定素材类型。")
            media.append(("refer_image" if kind == "image" else "feature_video", f"r{i}", raw))
    videos = sum(role in ("feature_video", "base_video") for role, _, _ in media)
    images = len(media) - videos
    audio = getattr(args, "audio", None)
    if audio == "original" and not videos:
        raise ValueError("请提供视频后再选保留原声。")
    if model == v45.OMNI:
        if videos > 1 or images > (4 if videos else 7):
            raise ValueError("本包 3.0 Omni 最多 7 张图，输入视频时限 1 段视频和 4 张图，含边界帧。")
        if videos and args.action == "reference" and audio not in (None, "off"):
            raise ValueError("当前 3.0 Omni 动作视频参考仅允许关闭声音。")
        if args.action == "edit" and audio == "native":
            raise ValueError("当前 3.0 Omni 原片编辑可用原声或静音。")
    else:
        if audio == "off":
            raise ValueError("当前 --audio off 仅适用于 3.0 Omni，请核对模型。")
        if images > 10 or videos > 5:
            raise ValueError("本包 4.0 最多 10 张图和 5 段视频，含边界帧与编辑底片。")
    return media


def build(args, assets=None, *, route=None):
    if assets is None:
        assets = []
    region = getattr(args, "region", None) or account.region()
    if route is None:
        route = v45.choose(args, region, ROUTES)
    model = route.rsplit("/", 1)[1]
    modern = model == v45.MODEL
    if args.action == v45.DRAFT:
        return v45.draft_request(args, assets)
    prompt = Path(args.prompt_file).read_text(encoding="utf-8").strip() if args.prompt_file else ""
    if not prompt and not (modern and args.action == "animate" and not args.prompt_file):
        raise ValueError("本任务需要非空提示词文件。")
    if modern:
        v45.validate_prompt(prompt)
    if args.action == "image":
        if len(args.reference) > 10:
            raise ValueError("同一张成图最多接受 10 张参考图")
        settings = {"result_type": "single", "n": 1, "resolution": "2k", "aspect_ratio": args.aspect_ratio}
        media = [("refer_image", f"ref{i}", raw) for i, raw in enumerate(args.reference, 1)]
    else:
        settings = v45.settings_for(args, model)
        media = video_media(args, model)
    if args.action == "text-video" and model != v45.OMNI:
        return {"prompt": prompt, "settings": settings}
    contents = [{"type": "prompt", "text": prompt}] if prompt else []
    for role, label, raw in media:
        value = https_url(raw) if role in ("base_video", "feature_video") else image_value(raw, modern)
        contents.append({"type": role, "id": label, "url": value})
        assets.append(review.asset_label(role, label, raw))
    return {"contents": contents, "settings": settings}


def api(region, route, key, body=None):
    data = json.dumps(body).encode("utf-8") if body is not None else None
    req = request.Request(account.HOSTS[region] + route, data=data, headers={
        "Authorization": "Bearer " + key, "User-Agent": account.user_agent(), "Content-Type": "application/json"})
    try:
        with request.build_opener(account.NoRedirect()).open(req, timeout=60) as response:
            obj = json.load(response)
    except error.HTTPError as exc:
        detail = trial_pricing.http_detail(exc)
        trial_pricing.check(detail, region, route, body)
        if exc.code == 403 and route in v45.ROUTES.values() and isinstance(detail, dict) and str(detail.get("code")) == "1103":
            raise model_access.ResourceDenied() from None
        raise ValueError(f"可灵接口返回 HTTP {exc.code}") from exc
    trial_pricing.check(obj, region, route, body)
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
    fields=("scene_id","shot_id","script_version","audio_note")
    ctx={k:getattr(args,k,None) for k in fields}
    if any(v is not None for v in ctx.values()):
        if not all(isinstance(v,str) and v.strip() for v in ctx.values()):
            raise ValueError("项目试片需同时提供场号、镜号、剧本版本、声音备注")
        for v in ctx.values(): safe_log.check_content(v)
        args._shot=ctx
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
                    purchase.failed(path,row, state, kind)
                    if any(row.get(k) in ("内容审核未通过","内容审核不通过","内容审核失败") for k in ("message","status_msg","task_status_msg")):
                        raise ValueError("生成失败，内容审核未通过。请检查原始素材和提示词，未自动重提。")
                    raise ValueError("生成失败，请在原区域核对任务，未自动重提。")
                if status not in ("submitted", "processing"):
                    return result
        remaining = deadline - time.monotonic()
        if remaining <= 0:
            return result
        time.sleep(min(10, remaining))


def main():
    if sys.argv[1:2]==['progress']:
        from progress import summarize
        parser=safe_log.Parser(allow_abbrev=False)
        parser.add_argument('--plan',required=True)
        print(json.dumps(summarize(parser.parse_args(sys.argv[2:]).plan),ensure_ascii=False))
        return
    if purchase.dispatch(submit):
        return
    parser = safe_log.Parser(description=__doc__)
    commands = parser.add_subparsers(dest="action", required=True)
    commands.add_parser("auth", help="只读查看账号状态与区域")
    sub=commands.add_parser('bind',allow_abbrev=False,help='用浏览器绑定，完成后重新预览并确认')
    sub.add_argument("--package-media", choices=("image","video","none"), default="video")
    sub.add_argument('--state')
    sub.add_argument('--review-id')
    sub=commands.add_parser('reconcile',allow_abbrev=False,help='仅在人工核实原单后解除不明提交保护，不生成')
    sub.add_argument('--state',required=True)
    sub.add_argument('--confirmed-checked',required=True,metavar='TRACKING_ID')
    for name in (*ROUTES, v45.DRAFT):
        sub = commands.add_parser(name, allow_abbrev=False)
        if name != v45.DRAFT:
            sub.add_argument("--prompt-file", required=name != "animate")
        else:
            sub.add_argument("--draft-state", required=True, help="已成功查询的原 480p 样片记录")
            sub.add_argument("--draft-id", help="可选，核对原视频产物 ID，不是任务 ID")
        sub.add_argument("--state", required=True, help="每项任务一个固定 JSON 路径")
        sub.add_argument("--estimate", help="已核实的账号报价及来源，只用于确认单")
        if name in ("text-video","animate"):
            for flag in ("scene-id","shot-id","script-version","audio-note"):
                sub.add_argument("--"+flag)
        purchase.options(sub)
        mode = sub.add_mutually_exclusive_group()
        mode.add_argument("--dry-run", action="store_true", help="本地预检，不保存预览编号")
        mode.add_argument("--submit-approved", metavar="REVIEW_ID", help="用户确认本次预览后提交一次")
        if name == "image":
            sub.add_argument("--reference", action="append", default=[])
            sub.add_argument("--aspect-ratio", choices=IMAGE_RATIOS, default="1:1")
        if name in ("text-video", "animate", "reference", "edit"):
            sub.add_argument("--model", type=v45.normalize, action=SingleValue, metavar="auto|4.5|4|3omni",
                             help="按规格及权限选 4.5 或 4.0。可明确指定 4.5、4.0 或 3omni。")
            sub.add_argument("--resolution", type=str.lower, choices=("480p", "720p", "1080p", "4k"),
                             help="默认 1080p，480p 仅供 4.5 付费样片")
            sub.add_argument("--duration", type=int, help="整数秒，4.5 为 3–45，4.0 为 3–30，3 Omni 为 3–15")
            sub.add_argument("--dynamic-range", choices=("sdr", "hdr"), help="仅 4.0，HDR 需 1080p 或 4k")
            sub.add_argument("--audio", choices=("native", "original", "off"),
                             help="3 Omni 按素材限制选用。4.0 仅参考或编辑可选 native、original")
        if name in ("text-video", "animate"):
            sub.add_argument("--prompt-mode", choices=("director", "precision"), help="仅 4.5，precision 需额外权限")
        if name == "text-video":
            sub.add_argument("--aspect-ratio", choices=(*VIDEO_RATIOS, "adaptive"))
        if name in ("animate", "reference"):
            sub.add_argument("--first", action=SingleValue)
            sub.add_argument("--last", action=SingleValue)
        if name == "animate":
            sub.add_argument("--middle", action="append", default=[], help="4.0 中间帧，可按时间顺序重复")
        if name in ("reference", "edit"):
            sub.add_argument("--ref", nargs=2, action="append", default=[], metavar=("TYPE", "FILE_OR_URL"),
                             help="按素材顺序传 image 图片或 video 视频 HTTPS 地址，可重复")
            sub.add_argument("--aspect-ratio", choices=VIDEO_RATIOS)
        if name == "edit":
            sub.add_argument("--source-url", required=True, action=SingleValue, help="待编辑原片的 HTTPS 地址")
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
        result["context"]=json.loads(Path(args.state).read_text()).get("context",{})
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
