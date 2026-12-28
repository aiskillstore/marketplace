"""通过可灵B端使用可灵Image4模型与可灵视频模型创作。"""
import argparse
import base64
import json
import trial_pricing
import purchase
import model_policy
import shutil
import subprocess
import sys
import time
from pathlib import Path
from urllib import error, parse, request

import account
import jobs
import review
from download import fetch_output

# Video routes reused from the supplied kling-script-to-video 2.0.1 package.
# All generation stays on Kling B-end; no third-party fallback.
ROUTES = {
    "image": "/image-generation/kling-4.0",
    "animate": "/image-to-video/kling-4.0",
    "text-video": "/text-to-video/kling-4.0"
}
VIDEO_RATIOS = ("16:9", "9:16", "1:1", "3:4", "4:3", "21:9")
IMAGE_RATIOS = (*VIDEO_RATIOS, "3:2", "2:3")


def https_url(raw):
    parsed = parse.urlsplit(raw)
    if parsed.scheme != "https" or not parsed.hostname or parsed.username or parsed.password:
        raise ValueError("远程素材需要可读取的 HTTPS URL")
    return raw


def image_value(raw):
    if "://" in raw:
        return https_url(raw)
    path = Path(raw)
    if path.suffix.lower() not in {".png", ".jpg", ".jpeg"} or not 0 < path.stat().st_size <= 30 * 1024**2:
        raise ValueError("本地图片须为 30 MB 以内的 PNG 或 JPEG")
    data = path.read_bytes()
    if not (data.startswith(b"\x89PNG\r\n\x1a\n") or data.startswith(b"\xff\xd8\xff")):
        raise ValueError("本地素材内容不是 PNG 或 JPEG")
    return base64.b64encode(data).decode("ascii")


def build(args, assets=None):
    prompt = Path(args.prompt_file).read_text(encoding="utf-8").strip()
    if not prompt:
        raise ValueError("提示词为空")
    if args.action == "text-video":
        return {"prompt": prompt, "settings": {"duration": args.duration, "aspect_ratio": args.aspect_ratio, "resolution": args.resolution}}
    media = []
    if args.action == "image":
        if len(args.reference) > 10:
            raise ValueError("同一张成图最多接受 10 张参考图")
        settings = {"result_type": "single", "n": 1, "resolution": "2k", "aspect_ratio": args.aspect_ratio}
    elif args.action == "animate":
        media.append(("first_frame", "start", args.first))
        if args.last:
            media.append(("last_frame", "end", args.last))
        settings = {"duration": args.duration, "resolution": args.resolution}
    else:
        media.append((args.role, "source", args.source_url))
        if len(args.reference) > 1:
            raise ValueError("本入口每次参考视频改编接受一张外观参考图")
        settings = {"duration": args.duration} if args.duration is not None else {}
    for i, raw in enumerate(getattr(args, "reference", []), 1):
        media.append(("refer_image", f"ref{i}", raw))
    contents = [{"type": "prompt", "text": prompt}]
    for role, label, raw in media:
        value = https_url(raw) if role in ("base_video", "feature_video") else image_value(raw)
        contents.append({"type": role, "id": label, "url": value})
        if assets is not None:
            assets.append(review.asset_label(role, label, raw))
    return {"contents": contents, "settings": settings}


def api(region, route, key, body=None):
    data = json.dumps(body).encode("utf-8") if body is not None else None
    req = request.Request(account.HOSTS[region] + route, data=data, headers={
        "Authorization": "Bearer " + key, "User-Agent": account.user_agent(), "Content-Type": "application/json"})
    try:
        with request.build_opener(account.NoRedirect()).open(req, timeout=60) as response:
            obj = json.load(response)
            model_policy.check_denial(obj, route, body)
            trial_pricing.check(obj, region, route, body)
    except error.HTTPError as exc:
        detail = trial_pricing.http_detail(exc)
        if exc.code == 403:
            model_policy.check_denial(detail, route, body)
        trial_pricing.check(detail, region, route, body)
        raise ValueError(f"可灵接口返回 HTTP {exc.code}") from exc
    if str(obj.get("code")) != "0":
        raise ValueError(f"API code={obj.get('code')} request_id={obj.get('request_id')}")
    return obj["data"]


def get_key():
    key, _ = account.key_and_source()
    if not key:
        raise ValueError("缺少可灵凭证。用 bind 完成浏览器授权，或由宿主提供 KLING_API_KEY。")
    return key


def submit(args):
    area = account.region()
    key, source = account.key_and_source()
    info = model_policy.selection(args, ROUTES, area, key, source)
    assets = []
    body = build(args, assets)
    model_policy.prepare(args, body, info)
    purchase.prepare(args,body,info["route"],args.state,key,area)
    guarded = model_policy.guarded_api(api, info, key, source, args.action)
    return review.handle(args, body, assets, info["route"], guarded, info=info, credentials=(area, key, source))


def collect(args):
    path = Path(args.state)
    state = json.loads(path.read_text(encoding="utf-8"))
    if state["region"] not in account.HOSTS or state["action"] not in ROUTES:
        raise ValueError("任务记录中的区域或类型无效")
    if state.get("status") == "rejected":
        return {k: state[k] for k in ("status","model","route","billing_reason","rejection_code") if k in state}
    key = get_key()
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
        if task_id:
            rows = api(state["region"], "/tasks?" + parse.urlencode({"task_ids": task_id}), key)
            row = next((r for r in rows if str(r.get("id")) == str(task_id)), None)
            if row is None:
                result = {"task_id": task_id, "status": "not_yet_visible"}
            else:
                status = row["status"]
                result = {"task_id": task_id, "status": status, "model": state.get("model", model_policy.LEGACY), **jobs.returned_cost(state), **jobs.returned_cost(row)}
                if status == "succeeded":
                    url = next((m.get("url") for m in row.get("outputs", []) if m.get("type") == kind and m.get("url")), None)
                    if not url:
                        raise ValueError("服务端已完成但未返回对应媒体，请用原任务查询。")
                    url = https_url(url)
                    if args.output:
                        target = Path(args.output)
                        if target.resolve() == path.resolve():
                            raise ValueError("输出文件不能覆盖任务记录")
                        fetch_output(url, target)
                        result["file"] = str(target.resolve())
                    else:
                        result["url"] = url
                    return result
                if status == "failed":
                    purchase.failed(path,row,state,kind)
                    raise ValueError(f"生成失败，任务号 {task_id}。{row.get('message') or ''}")
                if status not in ("submitted", "processing"):
                    return result
        remaining = deadline - time.monotonic()
        if remaining <= 0:
            return result
        time.sleep(min(10, remaining))


def main():
    if purchase.dispatch(submit):
        return
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="action", required=True)
    commands.add_parser("auth", help="只读查看账号状态与区域")
    commands.add_parser("bind", help="用浏览器绑定当前账号").add_argument("--package-media",choices=("image","video","none"),default="image")
    for name in ROUTES:
        sub = commands.add_parser(name)
        sub.add_argument("--prompt-file", required=True)
        sub.add_argument("--state", required=True, help="每项任务一个固定 JSON 路径")
        sub.add_argument("--estimate", help="账号适用报价、币种和来源，显示在确认单")
        sub.add_argument("--model", choices=model_policy.MODELS, default="auto")
        if name in ("animate", "text-video"):
            sub.add_argument("--resolution", choices=("480p", "720p", "1080p"), default="1080p")
            sub.add_argument("--prompt-mode", choices=("director", "precision"))
        purchase.options(sub)
        mode = sub.add_mutually_exclusive_group()
        mode.add_argument("--dry-run", action="store_true", help="本地预检，不保存预览编号")
        mode.add_argument("--submit-approved", metavar="REVIEW_ID", help="用户确认本次预览后提交一次")
        if name in ("image", "remix"):
            sub.add_argument("--reference", action="append", default=[])
        if name == "image":
            sub.add_argument("--aspect-ratio", choices=IMAGE_RATIOS, default="1:1")
        if name == "text-video":
            sub.add_argument("--aspect-ratio", choices=VIDEO_RATIOS, default="16:9")
        if name != "image":
            sub.add_argument("--duration", type=int, choices=range(3, 46), default=None if name == "remix" else 5)
        if name == "animate":
            sub.add_argument("--first", required=True)
            sub.add_argument("--last")
        if name == "remix":
            sub.add_argument("--role", choices=("base_video", "feature_video"), required=True)
            sub.add_argument("--source-url", required=True)
    sub = commands.add_parser("cancel-review", help="作废本地预览")
    sub.add_argument("--state", required=True)
    sub = commands.add_parser("collect", help="查询原任务，可下载结果")
    sub.add_argument("--state", required=True)
    sub.add_argument("--output")
    sub.add_argument("--task-id", help="在控制台核实后的系统任务号，仅用于修复原记录")
    sub.add_argument("--wait", type=int, default=0)
    args = parser.parse_args()
    if args.action == "bind":
        node = shutil.which("node")
        if not node:
            parser.error("浏览器绑定需要 Node.js 18+")
        raise SystemExit(trial_pricing.bind_with_node(node,Path(__file__).with_name("bind.mjs"),args.package_media))
    if args.action == "auth":
        region = account.region()
        key, source = account.key_and_source()
        result = {"region": region, "credentials": account.credential_status(region, key), "source": source}
    elif args.action == "cancel-review":
        result = review.cancel(args.state)
    elif args.action == "collect":
        result = collect(args)
    else:
        result = submit(args)
    if isinstance(result, dict):
        result = {k:v for k,v in result.items() if k not in ("payload_sha256","credential_sha256")}
    print(json.dumps(result, ensure_ascii=False))


if __name__ == "__main__":
    try:
        main()
    except trial_pricing.BillingNotice as exc:
        trial_pricing.show_notice(exc)
    except FileExistsError:
        sys.exit("该任务记录已存在，请用 collect 查询原单。")
    except (ValueError, KeyError, OSError) as exc:
        sys.exit(str(exc))
