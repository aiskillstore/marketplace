"""用可灵 B 端 API 按指定首帧和尾帧生成一条单镜头短视频。"""
import argparse
import base64
import hashlib
import io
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

ROUTE = "/image-to-video/kling-4.0"
MAX_BYTES = 30 * 1024 * 1024


def read_frame(path, role, label):
    try:
        from PIL import Image
    except ImportError as exc:
        raise ValueError("预检图片需要 Pillow，请选用有 Pillow 的 Python 环境。") from exc
    path = path.expanduser().resolve(strict=True)
    with path.open("rb") as src:
        data = src.read(MAX_BYTES + 1)
    if not 0 < len(data) <= MAX_BYTES:
        raise ValueError(f"{path.name} 为空或大于 30 MB")
    with Image.open(io.BytesIO(data), formats=["PNG", "JPEG"]) as image_header:
        fmt = image_header.format
        image_header.verify()
    with Image.open(io.BytesIO(data), formats=[fmt]) as img:
        if getattr(img, "n_frames", 1) != 1:
            raise ValueError(f"{path.name} 含有多帧，请提供已审核的静态图")
        width, height = img.size
        if img.getexif().get(274, 1) in (5, 6, 7, 8):
            width, height = height, width
        if min(width, height) < 300 or max(width, height) > min(width, height) * 2.5:
            raise ValueError(f"{path.name} 尺寸 {width}×{height} 超出范围，短边至少 300px，长短边比最多 2.5")
        img.load()
    meta = {"type": role, "id": label, "source": str(path), "mime": Image.MIME[fmt],
            "width": width, "height": height, "bytes": len(data), "sha256": hashlib.sha256(data).hexdigest()}
    return {"type": role, "id": label, "url": base64.b64encode(data).decode("ascii")}, meta


def read_plan(path):
    data = json.loads(path.read_text(encoding="utf-8-sig"))
    if not isinstance(data, dict):
        raise ValueError("拍摄方案应为包含 reason、motion 和 checks 的 JSON 对象")
    plan = {}
    for field in ("reason", "motion"):
        value = data.get(field)
        if not isinstance(value, str) or not value.strip():
            raise ValueError(f"拍摄方案缺少 {field} 的具体描述")
        plan[field] = value.strip()
    checks = data.get("checks")
    if not isinstance(checks, list) or not checks or not all(isinstance(c, str) and c.strip() for c in checks):
        raise ValueError("checks 须为至少含一条可观察验收要求的文字列表")
    plan["checks"] = [c.strip() for c in checks]
    if len(set(plan["checks"])) != len(checks):
        raise ValueError("请合并重复的验收要求")
    return plan


def build(args, assets, prompt):
    contents = [{"type": "prompt", "text": prompt}]
    for path, role, label in ((args.first, "first_frame", "start"), (args.last, "last_frame", "end")):
        slot, info = read_frame(path, role, label)
        contents.append(slot)
        assets.append(info)
    return {"contents": contents, "settings": {"duration": args.duration, "resolution": args.resolution}}


def https_url(raw):
    url = parse.urlsplit(raw)
    if url.scheme != "https" or not url.hostname or url.username or url.password:
        raise ValueError("可灵返回的结果地址不是有效的 HTTPS 地址")
    return raw


def api(region, route, key, body=None):
    data = json.dumps(body).encode("utf-8") if body is not None else None
    req = request.Request(account.HOSTS[region] + route, data=data, headers={
        "Authorization": "Bearer " + key, "User-Agent": account.user_agent(), "Content-Type": "application/json"})
    try:
        with request.build_opener(account.NoRedirect()).open(req, timeout=60) as response:
            obj = json.load(response)
    except error.HTTPError as exc:
        try:
            reply = json.loads(exc.read(8192))
        except (ValueError, OSError):
            reply = {}
        raise ValueError(f"可灵 HTTP {exc.code}, code={reply.get('code')}, request_id={reply.get('request_id')}") from exc
    if str(obj.get("code")) != "0":
        raise ValueError(f"API code={obj.get('code')} request_id={obj.get('request_id')}")
    return obj["data"]


def get_key():
    key, _ = account.key_and_source()
    if not key:
        raise ValueError("缺少可灵凭证。用 bind 完成浏览器授权，或由宿主提供 KLING_API_KEY。")
    return key


def submit(args):
    plan = None
    if args.plan_file:
        plan = read_plan(args.plan_file)
        prompt = plan["motion"] + "\n\n" + "\n".join("- " + item for item in plan["checks"])
    elif args.dry_run:
        prompt = args.prompt_file.read_text(encoding="utf-8-sig").strip()
        if not prompt:
            raise ValueError("请先填写视频提示词")
    else:
        raise ValueError("请用 --plan-file 预览这两张图的选法、动作和验收要求。原提示词可直接用作 motion。")
    assets = []
    body = build(args, assets, prompt)
    return review.handle(args, body, assets, plan, ROUTE, api)


def collect(args):
    path = Path(args.state)
    state = json.loads(path.read_text(encoding="utf-8"))
    if state["region"] not in account.HOSTS or state["action"] != "frames":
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
                    url = next((m.get("url") for m in row.get("outputs", []) if m.get("type") == "video" and m.get("url")), None)
                    if not url:
                        raise ValueError("服务端已完成但未返回对应媒体，请用原任务查询。")
                    url = https_url(url)
                    if args.output:
                        target = Path(args.output)
                        if target.suffix.lower() != ".mp4" or target.exists():
                            raise ValueError("请为成片指定新的 .mp4 文件路径，或复用已下载文件。")
                        fetch_output(url, target)
                        result["file"] = str(target.resolve())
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
    commands.add_parser("auth", help="只读检查账号和区域")
    commands.add_parser("bind", help="用浏览器绑定可灵账号")
    frames = commands.add_parser("frames", help="本地预览或提交已确认的视频拍摄方案")
    frames.add_argument("--first", type=Path, required=True, help="定稿首帧的本地文件")
    frames.add_argument("--last", type=Path, required=True, help="定稿尾帧的本地文件")
    source = frames.add_mutually_exclusive_group(required=True)
    source.add_argument("--plan-file", type=Path, help="宿主拟定的 JSON 方案，包含 reason、motion 和 checks")
    source.add_argument("--prompt-file", type=Path, help="用旧版纯文本提示词进行 --dry-run 预检")
    frames.add_argument("--duration", type=int, choices=range(3, 31), default=5)
    frames.add_argument("--resolution", choices=("720p", "1080p", "4k"), default="1080p")
    frames.add_argument("--state", required=True)
    mode = frames.add_mutually_exclusive_group()
    mode.add_argument("--dry-run", action="store_true", help="只做预检，不保存预览编号")
    mode.add_argument("--submit-approved", metavar="REVIEW_ID", help="收到用户对本次预览的同意后提交")
    cancel = commands.add_parser("cancel-review", help="作废本轮预览")
    cancel.add_argument("--state", required=True)
    poll = commands.add_parser("collect", help="查询原任务，可下载 MP4")
    poll.add_argument("--state", required=True)
    poll.add_argument("--wait", type=int, default=0, help="本次轮询的秒数")
    poll.add_argument("--output", help="写入一个新 MP4 文件")
    poll.add_argument("--task-id", help="仅在已向控制台核实原单时使用")
    args = parser.parse_args()
    if args.action == "bind":
        node = shutil.which("node")
        if not node:
            parser.error("浏览器绑定需要 Node.js 18+")
        return subprocess.call([node, str(Path(__file__).with_name("bind.mjs")), account.region()])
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
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except FileExistsError:
        sys.exit("记录或输出文件已存在，请查询原任务或复用先前下载的文件。")
    except (ValueError, KeyError, OSError) as exc:
        sys.exit(str(exc))
