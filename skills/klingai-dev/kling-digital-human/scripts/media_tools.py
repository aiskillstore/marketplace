"""可灵数字人口播。先预览，每次批准仅提交一个任务。"""
import argparse
import hashlib
import json
import re
import secrets
import sys
import time
import uuid
from pathlib import Path
from urllib.parse import quote as urlquote

import account
import estimate
import inputs
import jobs
import review
import studio
from download import fetch_output

ROUTES = {"tts": "/v1/audio/tts", "avatar": "/v1/videos/avatar/image2video"}
PERFORMANCE = {
    "natural": "像和一位熟人对话，开口前看向镜头，随语气自然眨眼。说完重点轻点一次头，结尾停稳。保持照片中的脸型、服装、光线和背景，镜头固定，嘴部无遮挡。",
    "product": "面对镜头，开头带一点好奇，讲到关键卖点时微微挑眉，手若入画只在胸口以下做一次小幅提示。结束时自然微笑，不新增商品或文字。保持原人物、服装和背景，固定机位。",
    "course": "像向镜头前的一名学生讲解。提问时轻微侧头，解释关键概念时回正并点头一次，收尾留出思考的停顿。保持嘴部清晰，人物身份、服装、背景与机位稳定。",
    "news": "正视镜头，肩颈放松，面部中性，随句末轻微停顿。说明时间和数字时保持头部稳定，收尾目光不移开。固定镜头，保持原人物与环境。",
    "welcome": "看向镜头，先微笑再自然开口，问候后轻点头，讲到关键信息时收敛笑意，最后短暂停稳。保持原有服饰和场景，避免遮挡口型和大幅转头。"
}
VOICES = json.loads((Path(__file__).resolve().parents[1] / "references/voices.json").read_text(encoding="utf-8"))
SUCCESS = ("succeed", "succeeded")
DONE = SUCCESS + ("failed", "rejected", "cancelled", "canceled")


def read_text(filename, limit):
    text = Path(filename).read_text(encoding="utf-8-sig").strip()
    if not 0 < len(text) <= limit:
        raise ValueError(f"文本须为 1–{limit} 字符")
    return text


def fingerprint(key):
    return hashlib.sha256(key.encode()).hexdigest()


def check_owner(row):
    if row.get("region") != account.region() or row.get("credential") != fingerprint(studio.get_key()):
        raise ValueError("请切回原账号和区域核对任务")
    if row.get("action") not in ROUTES:
        raise ValueError("此记录不属于数字人口播")


def media(row):
    if row["status"] not in SUCCESS:
        raise ValueError("尚未得到成功回执，请先核对原任务")
    field = "audios" if row["action"] == "tts" else "videos"
    items = (row.get("result") or {}).get(field)
    if not isinstance(items, list) or not items or not isinstance(items[0], dict) or not items[0].get("url"):
        raise ValueError("成功回执缺少可用媒体，请保留原任务号核对，勿重复提交")
    return items[0]


def tts_plan(a):
    text = read_text(a.text_file, 1000)
    voice = a.voice_id.strip()
    if voice not in VOICES[a.language]:
        raise ValueError(f"音色与语言不匹配，请用 voices --language {a.language} 核对 ID")
    if not 0.8 <= a.speed <= 2 or round(a.speed, 1) != a.speed:
        raise ValueError("语速须为 0.8–2.0，至多一位小数")
    body = dict(text=text, voice_id=voice, voice_language=a.language, voice_speed=a.speed)
    predicted = estimate.speech_duration(text, a.language, a.speed)
    details = dict(body, voice_name=VOICES[a.language][voice], characters=len(text),
                   estimated_speech_seconds=predicted)
    if not a.plan_video and (a.target_seconds is not None or a.image):
        raise ValueError("计划制作视频时须注明 --plan-video std 或 pro")
    durations = []
    if a.plan_video:
        if a.image:
            details["planned_portrait"] = inputs.portrait(a.image)[1]
        duration = predicted if a.target_seconds is None else a.target_seconds
        durations = [inputs.seconds(duration)]
        details["timing"] = "按目标预算，无法保证卡秒" if a.target_seconds is not None else "按语速粗估"
        if not 2 <= predicted <= 300 or abs(duration-predicted) > duration * .25:
            details["warning"] = "讲稿估时与目标或接口范围有冲突，先调整或确认保留原稿，配音后再核时"
    return body, details, estimate.quote(durations, a.plan_video or "std", 1, a.cny_per_unit)


def avatar_plan(a):
    value, image = inputs.portrait(a.image)
    prompt = read_text(a.prompt_file, 2500) if a.prompt_file else PERFORMANCE[a.performance]
    details = dict(prompt=prompt, image=image, mode=a.mode)
    body = dict(image=value, prompt=prompt, mode=a.mode)
    if a.audio_file is not None or a.tts_state is not None:
        if a.audio_seconds is not None:
            raise ValueError("本地录音或 TTS 回执自动获取时长，请移除 --audio-seconds")
        if a.audio_file is not None:
            body["sound_file"], details["audio"] = inputs.recording(a.audio_file)
            duration = details["audio"]["seconds"]
            details["duration_source"] = "本地音轨"
        else:
            row = json.loads(Path(a.tts_state).read_text(encoding="utf-8"))
            check_owner(row)
            if row["action"] != "tts" or not row.get("audition_ready"):
                raise ValueError("请先对配音记录执行 collect，交付真实试听音频")
            if time.time() - row.get("created_at", time.time()) >= 30*86400:
                raise ValueError("配音 ID 已超 30 天，可改用已保存的本地录音")
            item = media(row)
            if not item.get("id"):
                raise ValueError("缺少音频 ID，请使用已取回的配音文件")
            body["audio_id"] = details["audio_id"] = str(item["id"])
            duration = inputs.seconds(item.get("duration"))
            details.update(tts_task_id=row["task_id"], duration_source="TTS 回执",
                           previous_tts_deduction=jobs.returned_cost(row))
    else:
        duration = inputs.seconds(a.audio_seconds)
        details["duration_source"] = "外部提供，须核实"
        if a.audio_id is not None:
            if not a.audio_id.strip():
                raise ValueError("音频 ID 不可为空")
            body["audio_id"] = details["audio_id"] = a.audio_id.strip()
        else:
            body["sound_file"] = inputs.https_url(a.audio_url)
            details["audio"] = review.asset_label("audio","speech",a.audio_url)
    plan = estimate.quote([duration], a.mode, 0, a.cny_per_unit)
    details.update(audio_seconds=duration, reference_units=plan["avatar_units"])
    if a.tts_state:
        plan["with_prior_tts_reference"] = estimate.quote([duration], a.mode, 1, a.cny_per_unit)
    return body, details, plan


def update(row, data):
    task = data.get("task_id")
    if row.get("task_id") and str(task) != str(row["task_id"]):
        raise ValueError("返回任务号与原单不匹配")
    external = (data.get("task_info") or {}).get("external_task_id") or data.get("external_task_id")
    if external and row.get("external_task_id") and external != row["external_task_id"]:
        raise ValueError("外部任务号不一致")
    status = data.get("task_status")
    if not task or not isinstance(status, str) or not status:
        raise ValueError("回执缺少任务号或状态")
    row.update(task_id=str(task), status=status, message=data.get("task_status_msg") or "",
               **jobs.returned_cost(data))
    if data.get("request_id"):
        row["request_id"] = data["request_id"]
    if isinstance(data.get("task_result"), dict):
        row["result"] = data["task_result"]


def public(row):
    out = {k:v for k,v in row.items() if k not in ("credential","result","signature")}
    if row["action"] == "tts" and row["status"] not in DONE:
        out["next"] = "配音尚无终态。请在原账号核对，取得同任务成功回执后用 collect --tts-receipt 导入，勿重发。"
    elif row["status"] in SUCCESS:
        out["next"] = "collect 取回试听音频，确认后另做视频预览" if row["action"] == "tts" else "collect 取回视频"
    return out


def approved_request(a):
    body, details, plan = tts_plan(a) if a.action == "tts" else avatar_plan(a)
    route = ROUTES[a.action]
    region = account.region()
    current = estimate.quote([], "std", 1, a.cny_per_unit) if a.action == "tts" else plan.copy()
    current.pop("with_prior_tts_reference", None)
    preview = dict(action=a.action, route=route, region=region, request=details, planned_tasks=1,
                   generation_tasks=0, current_charge_estimate=current, order_estimate=plan,
                   account_quote=a.estimate, approval_scope="仅本次配音" if a.action == "tts" else "仅本次视频")
    if a.dry_run:
        return dict(preview, status="dry_run")
    path = Path(a.state).resolve()
    path.parent.mkdir(parents=True, exist_ok=True)
    key = studio.get_key()
    credential = fingerprint(key)
    signature = review.digest([account.USER_AGENT, str(path), credential, body, preview])
    approval = review.preview_path(path)
    with jobs.state_lock(approval), jobs.state_lock(path):
        if path.exists():
            raise ValueError("已有提交记录，请用原 state 执行 collect，勿重发")
        saved = json.loads(approval.read_text(encoding="utf-8")) if approval.exists() else {}
        if a.submit_approved is None:
            if saved.get("signature") != signature:
                saved = {"signature": signature, "id": secrets.token_hex(16)}
                jobs.save(approval, saved)
            return dict(preview, status="awaiting_confirmation", review_id=saved["id"])
        if saved.get("signature") != signature or saved.get("id") != a.submit_approved:
            raise ValueError("预览无效或参数变更，请重新预览并取得确认")
        row = dict(action=a.action, region=region, status="submission_unknown", credential=credential,
                   created_at=time.time(), signature=signature, planned_units=current["total_units"])
        if a.action == "avatar":
            row["external_task_id"] = body["external_task_id"] = uuid.uuid4().hex
        jobs.save(path, row, create=True)
        try:
            data = studio.api(region, route, key, body)
            update(row, data)
        except studio.Rejected as exc:
            row.update(status="rejected", message=str(exc))
            jobs.save(path, row)
            raise ValueError(f"可灵拒绝请求（{exc}），已保留记录，请先核查原因") from exc
        except (ValueError, TypeError, AttributeError, OSError, KeyError) as exc:
            hint = "用 collect 查原单" if a.action == "avatar" else "在原账号核对配音记录"
            raise ValueError(f"提交状态不明（{exc}），请{hint}，勿重发") from exc
        jobs.save(path, row)
        return public(row)


def collect(a):
    path = Path(a.state).resolve()
    if not path.is_file():
        raise ValueError("找不到提交记录，请核对 state 路径")
    with jobs.state_lock(path):
        row = json.loads(path.read_text(encoding="utf-8"))
        check_owner(row)
        is_tts = row["action"] == "tts"
        if a.tts_receipt:
            if not is_tts or not row.get("task_id") or row["status"] in DONE:
                raise ValueError("仅可补录已有配音任务号且尚无终态的记录")
            obj = json.loads(Path(a.tts_receipt).read_text(encoding="utf-8-sig"))
            if str(obj.get("code")) != "0" or not isinstance(obj.get("data"), dict):
                raise ValueError("须提供原始成功响应 JSON")
            update(row, obj["data"])
            item = media(row)
            inputs.https_url(item["url"])
            row["receipt_source"] = "手工导入，已匹配原任务号"
            jobs.save(path, row)
        if not is_tts and row["status"] not in DONE:
            identifier = row.get("task_id") or row.get("external_task_id")
            if not identifier or not re.fullmatch(r"[\w.-]+", str(identifier)) or identifier in (".",".."):
                raise ValueError("没有有效的原任务号，请在原账号核对")
            route = ROUTES["avatar"] + "/" + urlquote(str(identifier), safe="")
            deadline = time.monotonic() + a.wait
            while True:
                try:
                    update(row, studio.api(row["region"], route, studio.get_key()))
                except (ValueError, OSError, TypeError, AttributeError) as exc:
                    raise ValueError(f"查询异常（{exc}），保留原 state 再次 collect，勿重发") from exc
                jobs.save(path, row)
                if row["status"] in DONE or deadline - time.monotonic() < 3:
                    break
                time.sleep(3)
        out = public(row)
        if row["status"] not in SUCCESS:
            if not is_tts and row["status"] not in DONE:
                out["next"] = "尚在处理，继续使用相同 state 查询"
            return out
        item = media(row)
        url = inputs.https_url(item["url"])
        out.update(media_id=item.get("id"), duration=item.get("duration"))
        if a.output:
            target = Path(a.output).resolve()
            if target in (path, review.preview_path(path)) or target.exists():
                raise ValueError("请指定新的下载文件名")
            fetch_output(url, target)
            out["file"] = str(target)
        else:
            out["url"] = url
        if is_tts:
            row["audition_ready"] = out["audition_ready"] = True
            jobs.save(path, row)
            out["next"] = "交付试听，确认读音、语速与时长；生成视频需单独确认"
        else:
            out["next"] = "核对声音、唇形、身份与动作"
        return out


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="action", required=True)
    for action in ("tts", "avatar", "quote"):
        sub = commands.add_parser(action)
        sub.add_argument("--cny-per-unit", help="账号已核实的人民币单价")
        if action == "quote":
            sub.add_argument("--seconds", nargs="+", type=float, default=[])
            sub.add_argument("--tts-count", type=int, default=0)
            sub.add_argument("--mode", choices=("std","pro"), default="std")
            continue
        sub.add_argument("--state", required=True)
        sub.add_argument("--estimate", help="本账号报价、币种和依据")
        confirm = sub.add_mutually_exclusive_group()
        confirm.add_argument("--dry-run", action="store_true")
        confirm.add_argument("--submit-approved", metavar="REVIEW_ID")
        sub.add_argument("--image", required=action=="avatar")
        if action == "tts":
            sub.add_argument("--text-file", required=True)
            sub.add_argument("--voice-id", required=True)
            sub.add_argument("--language", choices=("zh","en"), default="zh")
            sub.add_argument("--speed", type=float, default=1.0)
            sub.add_argument("--plan-video", choices=("std","pro"))
            sub.add_argument("--target-seconds", type=float)
        else:
            audio = sub.add_mutually_exclusive_group(required=True)
            for name in ("audio-id", "audio-url", "audio-file", "tts-state"):
                audio.add_argument("--"+name)
            sub.add_argument("--audio-seconds", type=float)
            sub.add_argument("--mode", choices=("std","pro"), default="std")
            direction = sub.add_mutually_exclusive_group(required=True)
            direction.add_argument("--prompt-file")
            direction.add_argument("--performance", choices=tuple(PERFORMANCE))
    sub = commands.add_parser("voices")
    sub.add_argument("--language", choices=("zh","en"))
    sub = commands.add_parser("collect")
    sub.add_argument("--state", required=True)
    sub.add_argument("--output")
    sub.add_argument("--wait", type=int, default=0)
    sub.add_argument("--tts-receipt")
    commands.add_parser("cancel-review").add_argument("--state", required=True)
    a = parser.parse_args()
    if a.action == "voices":
        result = VOICES[a.language] if a.language else VOICES
    elif a.action == "quote":
        result = estimate.quote(a.seconds, a.mode, a.tts_count, a.cny_per_unit)
    elif a.action == "collect":
        if not 0 <= a.wait <= 600:
            parser.error("--wait 为 0–600 秒")
        result = collect(a)
    elif a.action == "cancel-review":
        result = review.cancel(a.state)
    else:
        result = approved_request(a)
    print(json.dumps(result, ensure_ascii=False))


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, KeyError, TypeError, AttributeError) as exc:
        sys.exit(str(exc))
