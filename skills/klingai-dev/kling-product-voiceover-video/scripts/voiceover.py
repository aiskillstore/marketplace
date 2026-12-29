"""可灵商品口播视频。生成命令默认仅做本地预检，--submit 才发送请求。"""
import argparse
import base64
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import sys
import time
from urllib import error, parse, request

import account
from download import fetch_output
import jobs
import media

ROUTES = {"tts": "/v1/audio/tts", "image": "/image-generation/kling-4.0",
          "video": "/image-to-video/kling-4.0"}


def api(region, route, key, body=None):
    data = None if body is None else json.dumps(body, ensure_ascii=False).encode("utf-8")
    req = request.Request(account.HOSTS[region] + route, data=data, headers={
        "Authorization": "Bearer " + key, "User-Agent": account.user_agent(), "Content-Type": "application/json"})
    try:
        with request.build_opener(account.NoRedirect()).open(req, timeout=75) as reply:
            obj = json.load(reply)
    except error.HTTPError as exc:
        raise ValueError(f"可灵接口 HTTP {exc.code}") from exc
    if str(obj.get("code")) != "0":
        raise ValueError(f"可灵 API code={obj.get('code')} request_id={obj.get('request_id')}")
    return obj["data"]


def credential():
    key, _ = account.key_and_source()
    if not key:
        raise ValueError("请先运行 bind 绑定可灵 B 端账号，或由宿主提供 KLING_API_KEY。")
    return key


def text_file(path):
    text = Path(path).read_text(encoding="utf-8-sig").strip()
    if not text:
        raise ValueError("文案或提示词文件为空")
    return text


def local_image(path):
    p = Path(path)
    if not 0 < p.stat().st_size <= 30 * 1024**2:
        raise ValueError("商品图须在 30 MB 以内")
    data = p.read_bytes()
    if not (data.startswith(b"\x89PNG\r\n\x1a\n") or data.startswith(b"\xff\xd8\xff")):
        raise ValueError("请提供本地 JPEG 或 PNG 商品图")
    return base64.b64encode(data).decode("ascii")


def generation(args):
    area = account.region()
    action = args.action
    route = ROUTES[action]
    source = text_file(args.text_file if action == "tts" else args.prompt_file)
    preview = {"action": action, "region": area, "route": route, "planned_tasks": 1, "text": source}
    if action == "tts":
        if len(source) > 1000 or not 0.8 <= args.speed <= 2.0 or not args.voice_id.strip():
            raise ValueError("TTS 文案最多 1000 字符，语速须为 0.8–2.0，音色 ID 必填")
        body = {"text": source, "voice_language": args.language, "voice_id": args.voice_id.strip(),
                "voice_speed": args.speed}
        preview.update(voice_id=body["voice_id"], language=args.language, speed=args.speed)
    else:
        if action == "image":
            path, role = args.photo, "refer_image"
            settings = {"result_type": "single", "n": 1, "resolution": "2k", "aspect_ratio": "9:16"}
        else:
            path, role = args.frame, "first_frame"
            media.vertical(media.info(path, "video"))
            seconds, target = media.timing(args.audio)
            settings = {"duration": target, "resolution": args.resolution}
            preview.update(narration_seconds=seconds, local_audio=str(Path(args.audio).resolve()))
        body = {"contents": [{"type": "prompt", "text": source},
                             {"type": role, "id": "product", "url": local_image(path)}], "settings": settings}
        preview.update(image=str(Path(path).resolve()), settings=settings)
    if not args.submit:
        return dict(preview, submitted=False)
    key = credential()
    if action != "tts":
        return jobs.submit_once(api, route, key, body, args, area)

    # TTS returns its audio in the POST response. Do not send unified-task options
    # or retry a lost response using a new POST.
    path = Path(args.state)
    path.parent.mkdir(parents=True, exist_ok=True)
    with jobs.state_lock(path):
        if path.exists():
            raise FileExistsError(f"已有配音记录 {path}，请用 collect 取回。")
        receipt = {"action": action, "region": area, "status": "submission_unknown",
                   "text_sha256": hashlib.sha256(source.encode()).hexdigest()}
        jobs.save(path, receipt, create=True)
        try:
            row = api(area, route, key, body)
            receipt.update(task_id=row.get("task_id"), status=row.get("task_status", "unknown"),
                           audios=(row.get("task_result") or {}).get("audios", []))
            jobs.save(path, receipt)
        except (ValueError, OSError, KeyError, TypeError) as exc:
            raise ValueError(f"配音提交结果待核对：{exc}。请保留 {path}，先核对原单。") from exc
    return {k: receipt.get(k) for k in ("action", "task_id", "status")}


def download(url, output):
    parsed = parse.urlsplit(url)
    if parsed.scheme != "https" or not parsed.hostname or parsed.username or parsed.password:
        raise ValueError("未获得有效的 HTTPS 产物地址")
    return media.publish(output, lambda p: fetch_output(url, p))


def collect(args):
    path = Path(args.state)
    state = json.loads(path.read_text(encoding="utf-8"))
    action, area = state["action"], state["region"]
    if action not in ROUTES or area not in account.HOSTS or args.wait < 0:
        raise ValueError("任务记录或等待时长无效")
    if action == "tts":
        out = {k: state.get(k) for k in ("action", "task_id", "status")}
        items = state.get("audios") or []
        if state["status"] == "succeed" and items and items[0].get("url"):
            out.update(audio_id=items[0].get("id"), reported_seconds=items[0].get("duration"),
                       file=download(items[0]["url"], args.output))
            return out
        raise ValueError(f"原配音记录状态为 {state['status']}，任务号 {state.get('task_id') or '未取得'}。"
                         "没有可下载音频，请在原区域核对这次合成。")
    key = credential()
    if args.task_id and state.get("task_id") and str(state["task_id"]) != args.task_id:
        raise ValueError("指定任务号与原记录不符")
    deadline = time.monotonic() + args.wait
    while True:
        if not state.get("task_id"):
            state = jobs.recover(api, path, key, args.task_id)
        task_id = state.get("task_id")
        status = "submission_unknown"
        if task_id:
            rows = api(area, "/tasks?" + parse.urlencode({"task_ids": task_id}), key)
            row = next((r for r in rows if str(r.get("id")) == str(task_id)), {})
            status = row.get("status", "not_yet_visible")
            if status == "succeeded":
                url = next((x["url"] for x in row.get("outputs", []) if x.get("type") == action and x.get("url")), None)
                if not url:
                    raise ValueError("任务完成，缺少对应的媒体地址；请核对原任务")
                return {"task_id": task_id, "status": status, "file": download(url, args.output)}
            if status in ("failed", "cancelled", "canceled"):
                raise ValueError(f"任务 {task_id} 状态为 {status}，请核对原任务")
        remaining = deadline - time.monotonic()
        if remaining <= 0 or status not in ("submitted", "processing", "not_yet_visible", "submission_unknown"):
            return {"task_id": task_id, "status": status}
        time.sleep(min(remaining, 5))


def main():
    p = argparse.ArgumentParser(description=__doc__)
    commands = p.add_subparsers(dest="action", required=True)
    for name in ("doctor", "auth", "bind"):
        commands.add_parser(name)
    for name in ROUTES:
        cmd = commands.add_parser(name)
        cmd.add_argument("--state", required=True)
        cmd.add_argument("--submit", action="store_true", help="批准本次费用后才使用")
        if name == "tts":
            cmd.add_argument("--text-file", required=True)
            cmd.add_argument("--voice-id", required=True, help="与所选语种相符的可灵官方 TTS 音色")
            cmd.add_argument("--language", choices=("zh", "en"), default="zh")
            cmd.add_argument("--speed", type=float, default=1.0)
        else:
            cmd.add_argument("--prompt-file", required=True)
            if name == "image":
                cmd.add_argument("--photo", required=True)
            else:
                cmd.add_argument("--frame", required=True)
                cmd.add_argument("--audio", required=True)
                cmd.add_argument("--resolution", choices=("720p", "1080p"), default="1080p")
    cmd = commands.add_parser("collect")
    cmd.add_argument("--state", required=True)
    cmd.add_argument("--output", required=True)
    cmd.add_argument("--wait", type=int, default=0)
    cmd.add_argument("--task-id", help="经控制台核实后恢复图片或视频任务")
    cmd = commands.add_parser("measure")
    cmd.add_argument("--audio", required=True)
    cmd = commands.add_parser("compose")
    cmd.add_argument("--video", required=True)
    cmd.add_argument("--audio", required=True)
    cmd.add_argument("--output", required=True)
    cmd = commands.add_parser("srt")
    cmd.add_argument("--audio", required=True)
    cmd.add_argument("--text-file", required=True)
    cmd.add_argument("--output", required=True)
    args = p.parse_args()
    if args.action == "doctor":
        result = {"ffmpeg": media.tool("ffmpeg"), "ffprobe": media.tool("ffprobe"), "region": account.region()}
    elif args.action == "auth":
        key, source = account.key_and_source()
        result = {"region": account.region(), "source": source, "status": account.credential_status(account.region(), key)}
    elif args.action == "bind":
        node = shutil.which("node")
        if not node:
            raise ValueError("设备绑定需要 Node.js 18+")
        raise SystemExit(subprocess.call([node, str(Path(__file__).with_name("bind.mjs")), account.region()]))
    elif args.action == "collect":
        result = collect(args)
    elif args.action == "measure":
        seconds, target = media.timing(args.audio)
        result = {"narration_seconds": seconds, "video_seconds": target}
    elif args.action == "compose":
        result = media.mux(args.video, args.audio, args.output)
    elif args.action == "srt":
        result = media.caption(args.audio, args.text_file, args.output)
    else:
        result = generation(args)
    print(json.dumps(result, ensure_ascii=False))


if __name__ == "__main__":
    try:
        main()
    except FileExistsError as exc:
        sys.exit(f"记录或产物已存在：{exc}。请复用原结果或查询原任务。")
    except (ValueError, OSError, KeyError, TypeError) as exc:
        sys.exit(str(exc))
