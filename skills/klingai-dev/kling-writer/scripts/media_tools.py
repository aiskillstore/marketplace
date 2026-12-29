"""Kling B-end media requests for this Skillstore package."""
import argparse
import hashlib
import json
import math
import secrets
import sys
import uuid
from pathlib import Path
from urllib.parse import quote

import account
import jobs
import review
import studio
from download import fetch_output

ROUTES = {
    "tts": "/v1/audio/tts",
    "recognize": "/v1/videos/image-recognize",
    "music": "/v1/audio/text-to-audio",
    "video-bgm": "/v1/audio/video-to-audio",
    "avatar": "/v1/videos/avatar/image2video",
}
BILLING = {
    "tts": "语音合成，按次；公开参考 0.05 Units/次",
    "recognize": "图像识别，公开参考 0.1 Units/次",
    "music": "文本生成音频，按次；公开参考 0.25 Units/次",
    "video-bgm": "视频配乐，按次；公开参考 0.25 Units/次",
    "avatar": "数字人视频，按输出秒数；std 0.4 / pro 0.8 Units/秒",
}
PACKAGE = Path(__file__).resolve().parents[1]
ACTIONS = json.loads((PACKAGE / "data.json").read_text(encoding="utf-8"))["media_actions"]


def read_text(filename, limit):
    text = Path(filename).read_text(encoding="utf-8-sig").strip()
    if not 0 < len(text) <= limit:
        raise ValueError(f"文本须为 1–{limit} 字符")
    return text


def request_body(args):
    action = args.action
    if action == "recognize":
        if "://" not in args.image and Path(args.image).stat().st_size > 10*1024**2:
            raise ValueError("识别参考图最大 10 MB")
        return {"image": studio.image_value(args.image)}, {"image": review.asset_label("image", "input", args.image)}
    if action == "tts":
        text = read_text(args.text_file, 1000)
        if not args.voice_id.strip() or not 0.8 <= args.speed <= 2 or round(args.speed, 1) != args.speed:
            raise ValueError("请指定有效音色 ID；语速 0.8–2.0，精确到一位小数")
        body = {"text": text, "voice_id": args.voice_id.strip(), "voice_language": args.language, "voice_speed": args.speed}
        return body, dict(body, characters=len(text))
    prompt = read_text(args.prompt_file, 2500 if action == "avatar" else 200)
    if action == "music":
        if not 3 <= args.duration <= 10 or round(args.duration, 1) != args.duration:
            raise ValueError("文字生成短音频时长为 3–10 秒，可保留一位小数")
        body = {"prompt": prompt, "duration": args.duration}
        return body, body.copy()
    if action == "video-bgm":
        body = {"bgm_prompt": prompt, "video_url": studio.https_url(args.video_url)}
        return body, {"bgm_prompt": prompt, "video": review.asset_label("video", "source", args.video_url)}
    if "://" not in args.image and Path(args.image).stat().st_size > 10*1024**2:
        raise ValueError("数字人参考图最大 10 MB")
    body = {"prompt": prompt, "mode": args.mode, "image": studio.image_value(args.image)}
    visible = {"prompt": prompt, "mode": args.mode, "image": review.asset_label("image", "portrait", args.image)}
    if args.audio_id:
        body["audio_id"] = visible["audio_id"] = args.audio_id.strip()
        if not body["audio_id"]:
            raise ValueError("audio_id 为空")
    else:
        body["sound_file"] = studio.https_url(args.audio_url)
        visible["audio"] = review.asset_label("audio", "speech", args.audio_url)
    if args.audio_seconds is not None:
        if not 2 <= args.audio_seconds <= 300 or not math.isfinite(args.audio_seconds):
            raise ValueError("数字人音频须为 2–300 秒")
        visible["audio_seconds"] = args.audio_seconds
        visible["reference_units"] = round(args.audio_seconds * (0.4 if args.mode == "std" else 0.8), 3)
    return body, visible


def update(receipt, data):
    receipt.update(task_id=data.get("task_id") or receipt.get("task_id"),
                   status=data.get("task_status") or "submission_unknown",
                   message=data.get("task_status_msg") or "", **jobs.returned_cost(data))
    if data.get("task_result"):
        receipt["result"] = data["task_result"]


def approved_request(args):
    body, details = request_body(args)
    action = args.action
    route = ROUTES[action]
    region = account.region()
    preview = {"action": action, "route": route, "region": region, "request": details, "planned_tasks": 1,
               "generation_tasks": 0, "billing_type": BILLING[action], "estimate": args.estimate or BILLING[action]}
    if args.dry_run:
        return dict(preview, status="dry_run")
    path = Path(args.state).resolve()
    path.parent.mkdir(parents=True, exist_ok=True)
    key, _ = account.key_and_source()
    credential = hashlib.sha256(key.encode()).hexdigest()
    signature = review.digest([account.USER_AGENT, str(path), credential, body, preview])
    approval = review.preview_path(path)
    with jobs.state_lock(approval):
        if path.exists():
            raise ValueError("已有提交记录；请按原 state 查询")
        saved = json.loads(approval.read_text(encoding="utf-8")) if approval.exists() else {}
        if args.submit_approved is None:
            if saved.get("signature") != signature:
                saved = {"signature": signature, "id": secrets.token_hex(16)}
                jobs.save(approval, saved)
            return dict(preview, status="awaiting_confirmation", review_id=saved["id"])
        if saved.get("signature") != signature or saved.get("id") != args.submit_approved or not key:
            raise ValueError("账号或预览不匹配；请在绑定后重新预览并确认")
        receipt = {"action": action, "region": region, "status": "submission_unknown", "credential": credential}
        if action not in ("tts","recognize"):
            receipt["external_task_id"] = body["external_task_id"] = uuid.uuid4().hex
        jobs.save(path, receipt, create=True)
        try:
            data = studio.api(region, route, key, body)
            update(receipt, data)
            if action == "recognize" and isinstance((data.get("task_result") or {}).get("images"), list):
                receipt["status"] = "succeed"
            jobs.save(path, receipt)
        except (ValueError, TypeError, AttributeError, OSError, KeyError) as exc:
            raise ValueError("提交状态待核对，请保留原 state，查询原单，勿重发") from exc
        return {k: v for k,v in receipt.items() if k not in ("credential","result")}


def collect(args):
    path = Path(args.state).resolve()
    with jobs.state_lock(path):
        row = json.loads(path.read_text(encoding="utf-8"))
        action = row["action"]
        if action not in ACTIONS or action not in ROUTES:
            raise ValueError("该任务不属于本入口")
        if action not in ("tts","recognize") and row["status"] not in ("succeed","succeeded","failed"):
            key = studio.get_key()
            if hashlib.sha256(key.encode()).hexdigest() != row["credential"]:
                raise ValueError("请使用原账号凭据查询")
            identifier = row.get("task_id") or row["external_task_id"]
            update(row, studio.api(row["region"], ROUTES[action] + "/" + quote(str(identifier), safe=""), key))
            jobs.save(path, row)
    out = {k:v for k,v in row.items() if k not in ("credential","result")}
    result = row.get("result", {})
    if action == "recognize":
        if args.output:
            raise ValueError("图像识别结果为 JSON，直接读取输出中的分割图链接")
        out["detections"] = result.get("images", [])
        return out
    if action == "avatar":
        items = result.get("videos") or []
        field = "url"
    else:
        items = result.get("audios") or []
        field = "url" if action == "tts" else "url_" + args.format
    if row["status"] in ("succeed","succeeded") and items:
        media = items[0]
        url = studio.https_url(media[field])
        out.update(media_id=media.get("id"), duration=media.get("duration") or media.get("duration_"+args.format))
        if args.output:
            target = Path(args.output).resolve()
            if target in (path, review.preview_path(path)) or target.exists():
                raise ValueError("请为下载选择尚未使用的文件名")
            fetch_output(url, target)
            out["file"] = str(target)
        else:
            out["url"] = url
    elif args.output:
        raise ValueError("原单尚无成功产物，请按原记录核对状态")
    return out


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="action", required=True)
    for action in [a for a in ACTIONS if a in ROUTES]:
        sub = commands.add_parser(action)
        sub.add_argument("--state", required=True)
        sub.add_argument("--estimate", help="本账号已核实的报价，含币种、规格及来源")
        mode = sub.add_mutually_exclusive_group()
        mode.add_argument("--dry-run", action="store_true")
        mode.add_argument("--submit-approved", metavar="REVIEW_ID")
        if action == "recognize":
            sub.add_argument("--image", required=True)
        elif action == "tts":
            sub.add_argument("--text-file", required=True)
            sub.add_argument("--voice-id", required=True)
            sub.add_argument("--language", choices=("zh","en"), default="zh")
            sub.add_argument("--speed", type=float, default=1.0)
        else:
            sub.add_argument("--prompt-file", required=True)
            if action == "music":
                sub.add_argument("--duration", type=float, required=True)
            elif action == "video-bgm":
                sub.add_argument("--video-url", required=True)
            else:
                sub.add_argument("--image", required=True)
                audio = sub.add_mutually_exclusive_group(required=True)
                audio.add_argument("--audio-id")
                audio.add_argument("--audio-url")
                sub.add_argument("--audio-seconds", type=float)
                sub.add_argument("--mode", choices=("std","pro"), default="std")
    if "tts" in ACTIONS:
        voices = commands.add_parser("voices")
        voices.add_argument("--language", choices=("zh","en"))
    sub = commands.add_parser("collect")
    sub.add_argument("--state", required=True)
    sub.add_argument("--format", choices=("mp3","wav"), default="mp3", help="音乐或视频配乐的下载格式")
    sub.add_argument("--output")
    commands.add_parser("cancel-review").add_argument("--state", required=True)
    args = parser.parse_args()
    if args.action == "voices":
        voices = json.loads((PACKAGE/"references/voices.json").read_text(encoding="utf-8"))
        result = voices[args.language] if args.language else voices
    elif args.action == "collect":
        result = collect(args)
    elif args.action == "cancel-review":
        result = review.cancel(args.state)
    else:
        result = approved_request(args)
    print(json.dumps(result, ensure_ascii=False))


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, KeyError) as exc:
        sys.exit(str(exc))
