"""Preview, approve, and retrieve a single Kling TTS segment."""
import argparse
import hashlib
import json
from pathlib import Path
import secrets
import sys

import account
import jobs
import review
from download import fetch_output
from studio import api, https_url

ROUTE = "/v1/audio/tts"


def speech(args):
    text = Path(args.text_file).read_text(encoding="utf-8-sig").strip()
    voice = args.voice_id.strip()
    if not 0 < len(text) <= 1000 or not voice or not 0.8 <= args.speed <= 2.0:
        raise ValueError("配音正文须为 1–1000 字符，音色 ID 必填，语速为 0.8–2.0")
    body = {"text": text, "voice_language": args.language, "voice_id": voice, "voice_speed": args.speed}
    region = account.region()
    preview = {"action": "tts", "route": ROUTE, "region": region, "text": text, "voice_id": voice,
               "language": args.language, "speed": args.speed, "planned_tasks": 1, "generation_tasks": 0,
               "billing_type": f"1 段语音合成，{len(text)} 字符", "estimate": args.estimate or "待账号报价核对"}
    if args.dry_run:
        return dict(preview, status="dry_run")
    path = Path(args.state).resolve()
    path.parent.mkdir(parents=True, exist_ok=True)
    key, _ = account.key_and_source()
    account_id = hashlib.sha256(key.encode()).hexdigest() if key else None
    fingerprint = review.digest([account.USER_AGENT, str(path), account_id, preview, body])
    review_path = review.preview_path(path)
    with jobs.state_lock(review_path):
        if path.exists():
            raise FileExistsError("已有提交记录，请用 collect 查询原单")
        saved = json.loads(review_path.read_text(encoding="utf-8")) if review_path.exists() else {}
        if args.submit_approved is None:
            if saved.get("fingerprint") != fingerprint:
                saved = {"review_id": secrets.token_hex(16), "fingerprint": fingerprint}
                jobs.save(review_path, saved)
            return dict(preview, status="awaiting_confirmation", review_id=saved["review_id"])
        if saved.get("fingerprint") != fingerprint or saved.get("review_id") != args.submit_approved:
            raise ValueError("配音确认单已失效，请重新预览并确认")
        if not key:
            raise ValueError("请绑定账号后重新预览并确认")
        receipt = {"action": "tts", "region": region, "status": "submission_unknown",
                   "review_id": args.submit_approved}
        jobs.save(path, receipt, create=True)
        try:
            data = api(region, ROUTE, key, body)
            receipt.update(task_id=data.get("task_id"), status=data.get("task_status", "unknown"),
                           audios=(data.get("task_result") or {}).get("audios", []), **jobs.returned_cost(data))
            jobs.save(path, receipt)
        except (OSError, ValueError, KeyError, TypeError, AttributeError) as exc:
            raise ValueError(f"配音提交状态待核对，请保留原记录并在可灵控制台核对：{path}") from exc
        return {k:v for k,v in receipt.items() if k != "audios"}


def collect(args):
    path = Path(args.state).resolve()
    receipt = json.loads(path.read_text(encoding="utf-8"))
    if receipt.get("action") != "tts":
        raise ValueError("该文件不是配音记录")
    result = {k:v for k,v in receipt.items() if k != "audios"}
    media = next((item for item in receipt.get("audios", []) if item.get("url")), None)
    if not media or receipt.get("status") not in ("succeed", "succeeded"):
        if args.output:
            raise ValueError("原单尚无成功的音频，请先在控制台核对")
        return result
    url = https_url(media["url"])
    if args.output:
        dest = Path(args.output).resolve()
        if dest in (path, review.preview_path(path)):
            raise ValueError("音频文件不能覆盖任务记录或预览")
        fetch_output(url, dest)
        result["file"] = str(dest)
    else:
        result["url"] = url
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    cmds = parser.add_subparsers(dest="action", required=True)
    sub = cmds.add_parser("tts")
    sub.add_argument("--text-file", required=True)
    sub.add_argument("--voice-id", required=True)
    sub.add_argument("--language", choices=("zh", "en"), default="zh")
    sub.add_argument("--speed", type=float, default=1)
    sub.add_argument("--estimate")
    sub.add_argument("--state", required=True)
    group = sub.add_mutually_exclusive_group()
    group.add_argument("--submit-approved", metavar="REVIEW_ID")
    group.add_argument("--dry-run", action="store_true")
    sub = cmds.add_parser("collect")
    sub.add_argument("--state", required=True)
    sub.add_argument("--output")
    cmds.add_parser("cancel-review").add_argument("--state", required=True)
    args = parser.parse_args()
    if args.action == "tts":
        result = speech(args)
    elif args.action == "collect":
        result = collect(args)
    else:
        result = review.cancel(args.state)
    print(json.dumps(result, ensure_ascii=False))


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, KeyError) as exc:
        sys.exit(str(exc))
