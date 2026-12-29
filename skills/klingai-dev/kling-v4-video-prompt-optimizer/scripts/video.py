"""用可灵 Video 4.0 生成和查询单条视频。"""
import argparse
import base64
import json
import trial_pricing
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

STANDARD = "kling-4.0"
FLASH = "kling-4.0-flash"
ENDPOINTS = {
    "text-video": "text-to-video",
    "frames": "image-to-video",
    "reference": "omni-video",
    "edit": "omni-video",
}
VIDEO_RATIOS = ("16:9", "9:16", "1:1", "3:4", "4:3", "21:9")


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


def video_settings(args):
    settings = {"resolution": args.resolution}
    if args.model == FLASH:
        if args.resolution != "720p" or args.dynamic_range != "sdr":
            raise ValueError("Flash 仅支持 720p SDR。1080p、4K 或 HDR 请使用标准 V4。")
        if args.duration is not None and args.duration > 20:
            raise ValueError("Flash 时长为 3–20 秒。")
    else:
        if args.dynamic_range == "hdr" and args.resolution == "720p":
            raise ValueError("HDR 需要 1080p 或 4K。")
        settings["dynamic_range"] = args.dynamic_range
    if args.duration is not None:
        settings["duration"] = args.duration
    for field in ("aspect_ratio", "audio"):
        value = getattr(args, field, None)
        if value is not None:
            settings[field] = value
    return settings


def media_slots(args):
    slots = []
    if args.action == "edit":
        if len(args.source_urls) != 1:
            raise ValueError("每个编辑任务只接受一段原片，请传一个 --source-url。")
        slots.append(("base_video", "source", args.source_urls[0]))
    if getattr(args, "first", None):
        slots.append(("first_frame", "start", args.first))
    slots.extend(("middle_frame", f"mid{i}", value)
                 for i, value in enumerate(getattr(args, "middle", []), 1))
    if getattr(args, "last", None):
        slots.append(("last_frame", "end", args.last))
    if args.action == "frames" and not slots:
        raise ValueError("关键帧模式至少需要一张首帧、中间帧或尾帧。")
    if args.action == "reference" and not (slots or args.ref):
        raise ValueError("全能参考需要边界帧或 --ref 素材。")

    roles = {"image": "refer_image", "video": "feature_video", "voice": "voice"}
    for i, (kind, value) in enumerate(getattr(args, "ref", []), 1):
        if kind not in roles:
            raise ValueError("--ref 类型支持 image、video、voice。")
        slots.append((roles[kind], f"r{i}", value))

    types = [role for role, _, _ in slots]
    if args.model == FLASH:
        if "middle_frame" in types or "voice" in types:
            raise ValueError("中间帧或指定音色需要标准 V4。")
        if args.action == "frames" and "last_frame" in types:
            raise ValueError("Flash 的固定尾帧或首尾帧请使用 reference --last。")
    videos = types.count("feature_video") + types.count("base_video")
    voices = types.count("voice")
    images = len(slots) - videos - voices
    if images > 10 or videos > 5 or voices > 3 or len(slots) > 15:
        raise ValueError("最多 10 张图、5 段视频（含原片）、3 个音色，合计最多 15 份。")
    if getattr(args, "audio", None) == "original" and (not videos or voices):
        raise ValueError("保留原声需要视频输入；使用指定音色时请选择 --audio native。")
    return slots


def build(args, assets=None):
    prompt = Path(args.prompt_file).read_text(encoding="utf-8").strip()
    if not prompt:
        raise ValueError("提示词为空")
    body = {"settings": video_settings(args), "options": {"watermark_info": {"enabled": args.watermark}}}
    if args.action == "text-video":
        body["prompt"] = prompt
        return body

    slots = media_slots(args)
    contents = [{"type": "prompt", "text": prompt}]
    for role, label, value in slots:
        item = {"type": role}
        if args.action != "frames" or args.model != FLASH:
            item["id"] = label
        if role == "voice":
            if not value.strip() or any(c in value for c in "/\\.:") or any(c.isspace() for c in value):
                raise ValueError("voice 需要已创建的可灵 voice_id，音乐、录音文件和 URL 不能作为音色 ID。")
            item["voice_id"] = value
        elif role in ("base_video", "feature_video"):
            item["url"] = https_url(value)
        else:
            item["url"] = image_value(value)
        contents.append(item)
        if assets is not None:
            assets.append(review.asset_label(role, item.get("id"), value))
    body["contents"] = contents
    return body


def api(region, route, key, body=None):
    data = json.dumps(body).encode("utf-8") if body is not None else None
    req = request.Request(account.HOSTS[region] + route, data=data, headers={
        "Authorization": "Bearer " + key, "User-Agent": account.user_agent(), "Content-Type": "application/json"})
    try:
        with request.build_opener(account.NoRedirect()).open(req, timeout=60) as response:
            obj = json.load(response)
            trial_pricing.check(obj, region, route, body)
    except error.HTTPError as exc:
        trial_pricing.check(trial_pricing.http_detail(exc),region,route,body)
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
    route = f"/{ENDPOINTS[args.action]}/{args.model}"
    return review.handle(args, body, assets, route, api)


def collect(args):
    path = Path(args.state)
    state = json.loads(path.read_text(encoding="utf-8"))
    if state["region"] not in account.HOSTS or state["action"] not in ENDPOINTS:
        raise ValueError("任务记录中的区域或类型无效")
    key = get_key()
    if args.wait < 0:
        raise ValueError("等待秒数须为非负整数")
    if args.task_id and state.get("task_id") and str(state["task_id"]) != args.task_id:
        raise ValueError("该记录已对应其他任务")
    deadline = time.monotonic() + args.wait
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
                result = {"task_id": task_id, "status": status}
                if status == "succeeded":
                    media = next((m for m in row.get("outputs", [])
                                  if m.get("type") == "video" and m.get("url")), None)
                    if not media:
                        raise ValueError("任务已完成但尚未返回视频地址，请续查原任务。")
                    url = https_url(media["url"])
                    result["url"] = url
                    if media.get("watermark_url"):
                        result["watermark_url"] = https_url(media["watermark_url"])
                    if media.get("duration") is not None:
                        result["actual_duration_seconds"] = media["duration"]
                    for field in ("usage", "billing"):
                        if row.get(field) is not None:
                            result[field] = row[field]
                    if args.output:
                        target = Path(args.output)
                        if target.resolve() == path.resolve():
                            raise ValueError("输出文件不能覆盖任务记录")
                        fetch_output(url, target)
                        result["file"] = str(target.resolve())
                    return result
                if status == "failed":
                    trial_pricing.failed(row,state,"video")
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
    commands.add_parser("bind", help="用浏览器绑定当前账号").add_argument("--package-media",choices=("image","video","none"),default="video")
    for name in ENDPOINTS:
        sub = commands.add_parser(name)
        sub.add_argument("--prompt-file", required=True)
        sub.add_argument("--state", required=True, help="每项任务一个固定 JSON 路径")
        mode = sub.add_mutually_exclusive_group()
        mode.add_argument("--dry-run", action="store_true", help="本地预检，不保存预览编号")
        mode.add_argument("--submit-approved", metavar="REVIEW_ID", help="用户确认本次预览后提交一次")
        sub.add_argument("--model", choices=(STANDARD, FLASH), default=STANDARD)
        sub.add_argument("--duration", type=int, choices=range(3, 31), default=None if name == "edit" else 5)
        sub.add_argument("--resolution", choices=("720p", "1080p", "4k"), default="720p")
        sub.add_argument("--dynamic-range", choices=("sdr", "hdr"), default="sdr")
        sub.add_argument("--watermark", action="store_true", help="另外返回带水印的成片链接")
        if name == "text-video":
            sub.add_argument("--aspect-ratio", choices=VIDEO_RATIOS, default="16:9")
        if name in ("reference", "edit"):
            sub.add_argument("--input-video-seconds", type=float, metavar="SECONDS",
                             help="本地估算使用的输入视频总秒数，不发送给服务端")
            sub.add_argument("--audio", choices=("native", "original"), default="original" if name == "edit" else None)
            sub.add_argument("--aspect-ratio", choices=(*VIDEO_RATIOS, "adaptive"), default="adaptive")
            sub.add_argument("--ref", nargs=2, action="append", default=[], metavar=("TYPE", "VALUE"),
                             help="按提示词顺序传 image、video 或 voice，可多次使用")
        if name == "edit":
            sub.add_argument("--source-url", dest="source_urls", action="append", required=True,
                             metavar="URL", help="一段待编辑原片的 HTTPS 媒体直链")
        if name in ("frames", "reference"):
            sub.add_argument("--first")
            sub.add_argument("--last")
        if name == "frames":
            sub.add_argument("--middle", action="append", default=[])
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
