"""可灵图像与视频创作。生成调用使用可灵开放平台当前账号。"""
import argparse
import base64
import hashlib
import json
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

ROUTES = {
    "image": "/image-generation/kling-4.0",
    "text-video": "/text-to-video/kling-4.0",
    "animate": "/image-to-video/kling-4.0"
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
    if args.action not in ROUTES:
        raise ValueError("不支持的生成类型")
    if args.action != "image":
        if type(args.duration) is not int or not 3 <= args.duration <= 30:
            raise ValueError("视频时长须为 3 至 30 秒整数；实际支持范围以服务端为准")
        for field in ("scene_id", "shot_id", "script_version", "audio_note"):
            if not str(getattr(args, field, "")).strip():
                raise ValueError("视频须填写场号、镜号、剧本版本与声音备注")
    if args.action == "text-video":
        if args.aspect_ratio not in VIDEO_RATIOS:
            raise ValueError("不支持的视频画幅")
        return {"prompt": prompt, "settings": {"duration": args.duration, "aspect_ratio": args.aspect_ratio}}
    media = []
    if args.action == "image":
        if args.aspect_ratio not in IMAGE_RATIOS:
            raise ValueError("不支持的图片画幅")
        if len(args.reference) > 10:
            raise ValueError("同一张成图最多接受 10 张参考图")
        settings = {"result_type": "single", "n": 1, "resolution": "2k", "aspect_ratio": args.aspect_ratio}
    elif args.action == "animate":
        media.append(("first_frame", "start", args.first))
        if args.last:
            media.append(("last_frame", "end", args.last))
        settings = {"duration": args.duration}
        if args.last:
            settings["resolution"] = "1080p"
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
    except error.HTTPError as exc:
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
    assets = []
    body = build(args, assets)
    return review.handle(args, body, assets, ROUTES[args.action], api)


def collect(args):
    path = Path(args.state)
    state = json.loads(path.read_text(encoding="utf-8"))
    if state["region"] not in account.HOSTS or state["action"] not in ROUTES:
        raise ValueError("任务记录中的区域或类型无效")
    key = get_key()
    if (state.get("credential_sha256") and
            state["credential_sha256"] != hashlib.sha256(key.encode()).hexdigest()):
        raise ValueError("当前凭证与原任务不同，请切回原账号凭证查询，避免误认任务")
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
                jobs.record_result(path, status=status, **jobs.returned_cost(row))
                result = {"task_id": task_id, "status": status, **jobs.returned_cost(state), **jobs.returned_cost(row),
                          "context": state.get("context", {}), "quality_check": "尚未核验"}
                if not jobs.returned_cost(state) and not jobs.returned_cost(row):
                    result["actual_usage"] = "未返回"
                if status == "succeeded":
                    url = next((m.get("url") for m in row.get("outputs", []) if m.get("type") == kind and m.get("url")), None)
                    if not url:
                        raise ValueError("服务端已完成但未返回对应媒体，请用原任务查询。")
                    url = https_url(url)
                    if args.output:
                        target = Path(args.output)
                        protected = (path.resolve(), review.preview_path(path).resolve(),
                                     path.with_name(path.name + ".lock").resolve())
                        if target.resolve() in protected:
                            raise ValueError("输出文件不能覆盖任务或审批记录")
                        fetch_output(url, target)
                        if not target.is_file() or target.stat().st_size == 0:
                            raise ValueError("下载文件为空，不能交付")
                        result["file"] = str(target.resolve())
                        jobs.record_result(path, output=result["file"], quality_check="尚未核验")
                    else:
                        result["url"] = url
                    return result
                if status == "failed":
                    raise ValueError(f"生成失败，任务号 {task_id}。{row.get('message') or ''}")
                if status not in ("submitted", "processing"):
                    return result
        remaining = deadline - time.monotonic()
        if remaining <= 0:
            return result
        time.sleep(min(10, remaining))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="action", required=True)
    commands.add_parser("auth", help="只读查看账号状态与区域")
    commands.add_parser("bind", help="用浏览器绑定当前账号")
    for name in ROUTES:
        sub = commands.add_parser(name)
        sub.add_argument("--prompt-file", required=True)
        sub.add_argument("--state", required=True, help="每项任务一个固定 JSON 路径")
        sub.add_argument("--estimate", help="账号适用报价、币种和来源，显示在确认单")
        mode = sub.add_mutually_exclusive_group()
        mode.add_argument("--dry-run", action="store_true", help="本地预检，不保存预览编号")
        mode.add_argument("--submit-approved", metavar="REVIEW_ID", help="用户确认本次预览后提交一次")
        if name == "image":
            sub.add_argument("--reference", action="append", default=[])
        if name == "image":
            sub.add_argument("--aspect-ratio", choices=IMAGE_RATIOS, default="1:1")
        if name == "text-video":
            sub.add_argument("--aspect-ratio", choices=VIDEO_RATIOS, default="16:9")
        if name != "image":
            sub.add_argument("--duration", type=int, choices=range(3, 31), default=5,
                             help="本地预检 3-30 秒，服务端仍可能限制当前模型或账号")
            sub.add_argument("--scene-id", required=True)
            sub.add_argument("--shot-id", required=True)
            sub.add_argument("--script-version", required=True)
            sub.add_argument("--audio-note", required=True,
                             help="审批备注，不是声音控制参数；精确声音须另有可靠方案")
        if name == "animate":
            sub.add_argument("--first", required=True)
            sub.add_argument("--last")
    sub = commands.add_parser("progress", help="只读汇总镜头清单，不联网、不提交")
    sub.add_argument("--plan", required=True)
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
        raise SystemExit(subprocess.call([node, str(Path(__file__).with_name("bind.mjs")), account.region()]))
    if args.action == "auth":
        region = account.region()
        key, source = account.key_and_source()
        result = {"region": region, "credentials": account.credential_status(region, key), "source": source}
    elif args.action == "cancel-review":
        result = review.cancel(args.state)
    elif args.action == "progress":
        from progress import summarize
        result = summarize(args.plan)
    elif args.action == "collect":
        result = collect(args)
    else:
        result = submit(args)
    print(json.dumps(result, ensure_ascii=False))


if __name__ == "__main__":
    try:
        main()
    except FileExistsError:
        sys.exit("该任务记录已存在，请用 collect 查询原单。")
    except (ValueError, KeyError, OSError) as exc:
        sys.exit(str(exc))
