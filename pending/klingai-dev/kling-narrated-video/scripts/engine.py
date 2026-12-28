"""可灵旁白解说视频的 B 端请求与任务恢复。默认仅预览。"""
import base64
import hashlib
import json
import os
from pathlib import Path
import secrets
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


def generation(args):
    area = account.region()
    action = args.action
    route = ROUTES[action]
    source = text_file(args.text_file if action == "tts" else args.prompt_file)
    preview = {"action": action, "region": area, "route": route, "planned_tasks": 1, "text": source, "visual_approval": getattr(args, "visual_approval", None)}
    if action == "tts":
        if len(source) > 1000 or not 0.8 <= args.speed <= 2.0 or not args.voice_id.strip():
            raise ValueError("TTS 文案最多 1000 字符，语速须为 0.8–2.0，音色 ID 必填")
        body = {"text": source, "voice_language": args.language, "voice_id": args.voice_id.strip(),
                "voice_speed": args.speed}
        preview.update(voice_id=body["voice_id"], language=args.language, speed=args.speed)
    else:
        contents = [{"type": "prompt", "text": source}]
        if action == "image":
            path, role = None, "refer_image"
            settings = {"result_type": "single", "n": 1, "resolution": "2k", "aspect_ratio": args.aspect_ratio}
        else:
            path, role = args.frame, "first_frame"
            media.check_aspect(media.info(path, "video"), args.aspect_ratio)
            seconds, target = media.timing(args.audio)
            if target > 30:
                raise ValueError("单镜旁白超过 30 秒，请按完整语义拆镜并重新确认关键帧")
            settings = {"duration": target, "resolution": args.resolution}
            preview.update(narration_seconds=seconds, local_audio=str(Path(args.audio).resolve()),
                           narration_sha256=media.file_digest(args.audio), aspect_ratio=args.aspect_ratio)
        if path:
            encoded = local_image(path)
            contents.append({"type": role, "id": "frame", "url": encoded})
            preview["image"] = str(Path(path).resolve())
        if action == "image":
            refs = getattr(args, "photos", [])
            if len(refs) > 10:
                raise ValueError("图像参考最多 10 张")
            for index, ref in enumerate(refs, 1):
                contents.append({"type": "refer_image", "id": f"ref{index}", "url": local_image(ref)})
            preview["references"] = [{"id": f"ref{i}", "file": str(Path(ref).resolve()),
                                      "sha256": media.file_digest(ref)} for i, ref in enumerate(refs, 1)]
        if action == "video" and getattr(args, "end_frame", None):
            media.check_aspect(media.info(args.end_frame, "video"), args.aspect_ratio)
            contents.append({"type": "last_frame", "id": "end", "url": local_image(args.end_frame)})
            preview["end_frame"] = str(Path(args.end_frame).resolve())
        body = {"contents": contents, "settings": settings}
        preview["settings"] = settings

    units = {"tts": f"1 次语音合成，{len(source)} 字符", "image": f"1 张 2K 图片，{getattr(args, 'aspect_ratio', '16:9')}；{len(getattr(args, 'photos', []))} 张输入参考",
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

