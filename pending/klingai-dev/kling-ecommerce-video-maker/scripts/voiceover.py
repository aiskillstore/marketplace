"""可灵口播种草视频。默认生成本地确认单。"""
import argparse
import base64
import hashlib
import json
import os
from pathlib import Path
import secrets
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
        raise ValueError("图片须在 30 MB 以内")
    data = p.read_bytes()
    if not (data.startswith(b"\x89PNG\r\n\x1a\n") or data.startswith(b"\xff\xd8\xff")):
        raise ValueError("请提供本地 JPEG 或 PNG 图片")
    return base64.b64encode(data).decode("ascii")


def frame_info(path):
    path = Path(path).resolve(strict=True)
    with path.open("rb") as src:
        header = src.read(8)
    if not (header.startswith(b"\xff\xd8\xff") or header == b"\x89PNG\r\n\x1a\n"):
        raise ValueError("首帧请选择 JPEG 或 PNG 图片")
    if not 0 < path.stat().st_size <= 30 * 1024**2:
        raise ValueError("首帧须在 30 MB 以内")
    media.vertical(media.info(path, "video"))
    return {"file": str(path), "sha256": media.file_digest(path)}


def samples(args):
    paths = [Path(p).resolve(strict=True) for p in args.prompts]
    if len({text_file(p) for p in paths}) != 3:
        raise ValueError("A、B、C 需要三个不同的完整提示词")
    result = []
    for label, prompt in zip("ABC", paths):
        state = Path(args.project).resolve() / "jobs" / f"sample-{label}.json"
        if state.exists():
            receipt = json.loads(state.read_text(encoding="utf-8"))
            digest = hashlib.sha256(text_file(prompt).encode()).hexdigest()
            if receipt.get("action") != "image" or receipt.get("prompt_sha256") not in (None, digest):
                raise ValueError(f"{label} 对应已提交的其他内容，核对原记录；改版请用新的一次任务记录")
            result.append({"label": label, "state": str(state), "existing_task": True,
                           "task_id": receipt.get("task_id"), "status": receipt["status"]})
            continue
        plan = argparse.Namespace(action="image", state=str(state), prompt_file=str(prompt),
                                  photo=None, estimate=args.estimate, dry_run=args.dry_run, submit_approved=None)
        result.append(dict(generation(plan), label=label, state=str(state), prompt_file=str(prompt)))
    return {"candidates": result, "submitted_now": 0,
            "new_reviews": sum(not item.get("existing_task", False) for item in result)}


def choose_frame(args):
    project = Path(args.project).resolve()
    if args.sample:
        receipt = json.loads((project / "jobs" / f"sample-{args.sample}.json").read_text(encoding="utf-8"))
        if receipt.get("action") != "image" or receipt.get("status") != "succeeded" or not receipt.get("local_file"):
            raise ValueError("请先用 collect 下载对应候选图并展示给用户")
        frame = frame_info(receipt["local_file"])
        if frame["sha256"] != receipt.get("local_sha256"):
            raise ValueError("候选图内容已变化，请核对原任务产物")
        frame.update(source="sample", sample=args.sample, task_id=receipt["task_id"])
    else:
        frame = dict(frame_info(args.photo), source="user_photo")
    project.mkdir(parents=True, exist_ok=True)
    path = project / "selection.json"
    with jobs.state_lock(path):
        old = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
        if old.get("frame") != frame:
            old = {"frame": frame, "selection_id": secrets.token_hex(12)}
            jobs.save(path, old)
    return dict(old, selection_file=str(path), submitted_now=0)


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
        contents = [{"type": "prompt", "text": source}]
        if action == "image":
            path, role = args.photo, "refer_image"
            settings = {"result_type": "single", "n": 1, "resolution": "2k", "aspect_ratio": "9:16"}
        else:
            path, role = args.frame, "first_frame"
            if getattr(args, "selection", None):
                selection = json.loads(Path(args.selection).read_text(encoding="utf-8"))
                frame = selection["frame"]
                path = frame["file"]
                preview.update(selection_id=selection["selection_id"], frame_source=frame["source"])
            media.vertical(media.info(path, "video"))
            seconds, target = media.timing(args.audio)
            settings = {"duration": target, "resolution": args.resolution}
            preview.update(narration_seconds=seconds, local_audio=str(Path(args.audio).resolve()),
                           narration_sha256=media.file_digest(args.audio), aspect_ratio="9:16")
        if path:
            encoded = local_image(path)
            if action == "video" and getattr(args, "selection", None):
                if hashlib.sha256(base64.b64decode(encoded)).hexdigest() != frame["sha256"]:
                    raise ValueError("选中的首帧已被替换，请重新选图并预览")
            contents.append({"type": role, "id": "frame", "url": encoded})
            preview["image"] = str(Path(path).resolve())
        body = {"contents": contents, "settings": settings}
        preview["settings"] = settings

    units = {"tts": f"1 次语音合成，{len(source)} 字符", "image": "1 张 2K 竖图",
             "video": f"1 段视频，{body.get('settings', {}).get('duration', 0)} 秒"}
    preview.update(expected_usage=units[action], estimate=args.estimate or "未取得适用单价，金额待账号账单确认",
                   submitted=False)
    if args.dry_run:
        return preview
    path = Path(args.state).resolve()
    path.parent.mkdir(parents=True, exist_ok=True)
    review_file = path.with_name(path.name + ".review.json")
    key, _ = account.key_and_source()
    identity = hashlib.sha256(key.encode()).hexdigest() if key else None
    parts = [account.USER_AGENT, str(path), identity, preview, body]
    fingerprint = hashlib.sha256(json.dumps(parts, sort_keys=True, ensure_ascii=False).encode()).hexdigest()
    with jobs.state_lock(review_file):
        if path.exists():
            raise FileExistsError(path)
        saved = json.loads(review_file.read_text(encoding="utf-8")) if review_file.exists() else {}
        if args.submit_approved is None:
            if saved.get("fingerprint") != fingerprint:
                saved = {"review_id": secrets.token_hex(16), "fingerprint": fingerprint}
                jobs.save(review_file, saved)
            return dict(preview, review_id=saved["review_id"])
        if saved.get("fingerprint") != fingerprint or saved.get("review_id") != args.submit_approved:
            raise ValueError("本次输入与确认单不符，请重新预览并向用户确认。")
        if not key:
            raise ValueError("请先绑定账号，再预览和确认本次调用。")
        if action == "tts":
            return submit_tts(path, area, route, key, body, args.submit_approved)
        result = jobs.submit_once(api, route, key, body, args, area)
        return {k: result[k] for k in ("action", "task_id", "status", "review_id")} | jobs.returned_cost(result)


def submit_tts(path, area, route, key, body, review_id):
    # TTS returns its audio in the POST response. Do not send unified-task options
    # or retry a lost response using a new POST.
    with jobs.state_lock(path):
        if path.exists():
            raise FileExistsError(f"已有配音记录 {path}，请用 collect 取回。")
        receipt = {"action": "tts", "region": area, "status": "submission_unknown", "review_id": review_id,
                   "text_sha256": hashlib.sha256(body["text"].encode()).hexdigest()}
        jobs.save(path, receipt, create=True)
        try:
            row = api(area, route, key, body)
            receipt.update(task_id=row.get("task_id"), status=row.get("task_status", "unknown"),
                           audios=(row.get("task_result") or {}).get("audios", []))
            receipt.update(jobs.returned_cost(row))
            jobs.save(path, receipt)
        except (ValueError, OSError, KeyError, TypeError) as exc:
            raise ValueError(f"配音提交结果待核对：{exc}。请保留 {path}，先核对原单。") from exc
    return {k: receipt.get(k) for k in ("action", "task_id", "status", "review_id")} | jobs.returned_cost(receipt)


def download(url, output):
    parsed = parse.urlsplit(url)
    if parsed.scheme != "https" or not parsed.hostname or parsed.username or parsed.password:
        raise ValueError("未获得有效的 HTTPS 产物地址")
    return media.publish(output, lambda p: fetch_output(url, p))


def record_result(path, values):
    with jobs.state_lock(path):
        state = json.loads(path.read_text(encoding="utf-8"))
        state.update(values)
        jobs.save(path, state)
        return state


def finish(path, state, url, output):
    out = {key: state.get(key) for key in ("action", "task_id", "status", "review_id")}
    out.update(jobs.returned_cost(state))
    if not output:
        return out
    output = str(Path(output).resolve())
    if state.get("local_file") == output and os.path.isfile(output):
        if media.file_digest(output) != state.get("local_sha256"):
            raise ValueError("已有产物内容已变化，请核对原文件或使用新文件名下载")
    else:
        local = download(url, output)
        record_result(path, {"local_file": local, "local_sha256": media.file_digest(local)})
    return dict(out, file=output)


def collect(args):
    path = Path(args.state)
    state = json.loads(path.read_text(encoding="utf-8"))
    action, area = state["action"], state["region"]
    if action not in ROUTES or area not in account.HOSTS or args.wait < 0:
        raise ValueError("任务记录或等待时长无效")
    if action == "tts":
        items = state.get("audios") or []
        if state["status"] in ("succeed", "succeeded") and items and items[0].get("url"):
            return dict(finish(path, state, items[0]["url"], args.output), audio_id=items[0].get("id"),
                        reported_seconds=items[0].get("duration"))
        if not args.output:
            return finish(path, state, None, None)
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
                state = record_result(path, {"status": status, **jobs.returned_cost(row)})
                url = next((x["url"] for x in row.get("outputs", []) if x.get("type") == action and x.get("url")), None)
                if args.output and not url:
                    raise ValueError("任务完成，缺少对应的媒体地址；请核对原任务")
                return finish(path, state, url, args.output)
            if status in ("failed", "cancelled", "canceled"):
                state = record_result(path, {"status": status, **jobs.returned_cost(row)})
                if not args.output:
                    return finish(path, state, None, None)
                raise ValueError(f"任务 {task_id} 状态为 {status}，请核对原任务")
        remaining = deadline - time.monotonic()
        if remaining <= 0 or status not in ("submitted", "processing", "not_yet_visible", "submission_unknown"):
            return {"task_id": task_id, "status": status, "review_id": state.get("review_id"), **jobs.returned_cost(state)}
        time.sleep(min(remaining, 5))


def main():
    p = argparse.ArgumentParser(description=__doc__)
    commands = p.add_subparsers(dest="action", required=True)
    for name in ("doctor", "auth", "bind"):
        commands.add_parser(name)
    cmd = commands.add_parser("samples", help="准备 A/B/C 三张候选首帧的独立本地预览")
    cmd.add_argument("--project", required=True)
    cmd.add_argument("--prompts", nargs=3, required=True, metavar=("A", "B", "C"))
    cmd.add_argument("--estimate", help="每张图的适用报价及来源")
    cmd.add_argument("--dry-run", action="store_true")
    cmd = commands.add_parser("choose", help="记录用户选定的样图或已有竖图，无生成调用")
    cmd.add_argument("--project", required=True)
    choice = cmd.add_mutually_exclusive_group(required=True)
    choice.add_argument("--sample", choices=list("ABC"))
    choice.add_argument("--photo")
    for name in ROUTES:
        cmd = commands.add_parser(name)
        cmd.add_argument("--state", required=True)
        mode = cmd.add_mutually_exclusive_group()
        mode.add_argument("--dry-run", action="store_true", help="只打印本地预检")
        mode.add_argument("--submit-approved", metavar="REVIEW_ID", help="用户确认当前预览后执行一次")
        cmd.add_argument("--estimate", help="适用账号报价及来源，纳入本次预览")
        if name == "tts":
            cmd.add_argument("--text-file", required=True)
            cmd.add_argument("--voice-id", required=True, help="与所选语种相符的可灵官方 TTS 音色")
            cmd.add_argument("--language", choices=("zh", "en"), default="zh")
            cmd.add_argument("--speed", type=float, default=1.0)
        else:
            cmd.add_argument("--prompt-file", required=True)
            if name == "image":
                cmd.add_argument("--photo", help="可选参考图；省略时纯文字生图")
            else:
                choice = cmd.add_mutually_exclusive_group(required=True)
                choice.add_argument("--frame")
                choice.add_argument("--selection", help="choose 写出的 selection.json")
                cmd.add_argument("--audio", required=True)
                cmd.add_argument("--resolution", choices=("720p", "1080p"), default="1080p")
    cmd = commands.add_parser("collect")
    cmd.add_argument("--state", required=True)
    cmd.add_argument("--output", help="省略时只查状态、用量和扣费")
    cmd.add_argument("--wait", type=int, default=0)
    cmd.add_argument("--task-id", help="经控制台核实后恢复图片或视频任务")
    cmd = commands.add_parser("measure")
    cmd.add_argument("--audio", required=True)
    cmd = commands.add_parser("compose")
    cmd.add_argument("--video", required=True)
    cmd.add_argument("--audio", required=True)
    cmd.add_argument("--output", required=True)
    cmd.add_argument("--music", help="可选本地纯音乐")
    cmd = commands.add_parser("music", help="本地生成一条简短的纯音乐伴奏")
    cmd.add_argument("--audio", required=True, help="已批准的旁白，决定伴奏时长")
    cmd.add_argument("--output", required=True, help="WAV 文件名")
    cmd = commands.add_parser("srt")
    cmd.add_argument("--audio", required=True)
    cmd.add_argument("--text-file", required=True)
    cmd.add_argument("--output", required=True)
    cmd.add_argument("--cues", help="可选，按实际旁白校准的逐句时间码 JSON")
    args = p.parse_args()
    if args.action == "doctor":
        result = {"ffmpeg": media.tool("ffmpeg"), "ffprobe": media.tool("ffprobe"), "region": account.region()}
    elif args.action == "auth":
        key, source = account.key_and_source()
        area = account.region()
        result = {"region": area, "source": source, **account.credential_check(area, key)}
    elif args.action == "bind":
        node = shutil.which("node")
        if not node:
            raise ValueError("设备绑定需要 Node.js 18+")
        raise SystemExit(subprocess.call([node, str(Path(__file__).with_name("bind.mjs")), account.region()]))
    elif args.action == "samples":
        result = samples(args)
    elif args.action == "choose":
        result = choose_frame(args)
    elif args.action == "collect":
        result = collect(args)
    elif args.action == "measure":
        seconds, target = media.timing(args.audio)
        result = {"narration_seconds": seconds, "video_seconds": target}
    elif args.action == "compose":
        result = media.mux(args.video, args.audio, args.output, args.music)
    elif args.action == "music":
        result = media.music_bed(args.audio, args.output)
    elif args.action == "srt":
        result = media.caption(args.audio, args.text_file, args.output, args.cues)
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
