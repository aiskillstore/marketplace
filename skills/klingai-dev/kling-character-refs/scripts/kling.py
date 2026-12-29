"""Kling 4.5 Preview / 4.0 B-end client. Adapted from the bundled pilot client."""
import argparse
import base64
import hashlib
import json
import trial_pricing
import purchase
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from urllib import parse, request, error

import jobs
from download import fetch_output

import account
import model_policy

HOSTS = account.HOSTS
ROUTES = {"image": "/image-generation/kling-4.0", "trial": "/image-to-video/kling-4.0"}
BODY_LAYOUT = "同一角色、同一服装、同一自然站姿的全身正面、90°纯侧面、背面从左到右等高排列。三个视角都完整露出头顶和鞋底，双脚落在同一基线。"
HEAD_VIEWS = "正面和90°纯侧面的等大头肩特写"
SHEET_VIEWS = ("body-sheet", "body-head-sheet", "head-sheet", "expression-sheet")


def sheet_layout(view, with_head_back):
    if with_head_back and view not in ("body-head-sheet", "head-sheet"):
        raise ValueError("--with-head-back 适用于含头部特写的整页或头部页")
    heads = "正面、90°纯侧面和后脑的等大头肩特写" if with_head_back else HEAD_VIEWS
    if view == "body-sheet":
        return "生成一张三面板角色设定图。" + BODY_LAYOUT + "仅显示这三个全身视角。"
    if view == "body-head-sheet":
        return ("生成一张完整角色设定图。左侧约三分之二为全身区：" + BODY_LAYOUT
                + "右侧为头部细节区，从上到下依次展示同一角色的" + heads + "。")
    if view == "expression-sheet":
        return ("同一角色的四格表情页，2×2 排列，从左到右、从上到下展示约定的四种表情；"
                "没有指定时分别为平静、喜悦、担忧、坚定。每格正面头肩特写，统一服装、发型、光线、机位与头部大小。"
                "只改变眉眼、面颊与嘴部的表演，保持五官结构与识别特征。")
    if view == "new-look":
        return "单人正面全身定妆照，自然站立，从头顶到鞋底完整入画。采用本次指定的新造型。"
    if view == "head-sheet":
        return "生成一张头部参考页。从左到右并排展示同一角色的" + heads + "。统一头部大小与眼线高度，取景到锁骨。"
    return ""


def https_url(value):
    url = parse.urlsplit(value)
    if url.scheme != "https" or not url.hostname or url.username or url.password:
        raise ValueError("素材需要可访问的 HTTPS URL")
    return value


def local_image_bytes(path):
    if path.suffix.lower() not in {".jpg", ".jpeg", ".png"} or not 0 < path.stat().st_size <= 30 * 1024**2:
        raise ValueError("本地参考图需要为 30 MB 内的 PNG 或 JPEG")
    return path.read_bytes()


def image_ref(value):
    if parse.urlsplit(value).scheme:
        return https_url(value)
    return base64.b64encode(local_image_bytes(Path(value))).decode("ascii")


def approve_look(args):
    """Record the host's explicit user selection, without making an API request."""
    record = Path(args.record).resolve()
    anchor = Path(args.anchor).resolve()
    selection = {"anchor": os.path.relpath(anchor, record.parent),
                 "sha256": hashlib.sha256(local_image_bytes(anchor)).hexdigest()}
    record.parent.mkdir(parents=True, exist_ok=True)
    # An approved version is immutable. Link a complete record without replacing another selection.
    with tempfile.NamedTemporaryFile(dir=record.parent, delete=False) as tmp:
        temporary_path = Path(tmp.name)
        tmp.write(json.dumps(selection, ensure_ascii=False).encode("utf-8"))
    try:
        try:
            os.link(temporary_path, record)
        except FileExistsError:
            if json.loads(record.read_text(encoding="utf-8")) != selection:
                raise ValueError("该定妆版本已选定另一张图，请为新版本使用新的确认记录")
    finally:
        temporary_path.unlink(missing_ok=True)
    return {"approved_look": str(record), "anchor": str(anchor)}


def approved_image(record_path):
    record = Path(record_path).resolve()
    selection = json.loads(record.read_text(encoding="utf-8"))
    anchor = (record.parent / selection["anchor"]).resolve()
    data = local_image_bytes(anchor)
    if hashlib.sha256(data).hexdigest() != selection["sha256"]:
        raise ValueError("选定的定妆文件已改变，请恢复原文件或确认新版本")
    return base64.b64encode(data).decode("ascii")


def payload(args):
    prompt = Path(args.prompt_file).read_text(encoding="utf-8").strip()
    if not prompt:
        raise ValueError("提示词为空")
    if args.action == "trial":
        first = approved_image(args.approved_look)
        return {"contents": [{"type": "prompt", "text": "以 @start 为首帧，保持同一角色与造型。" + prompt},
                             {"type": "first_frame", "id": "start", "url": first}],
                "settings": {"duration": args.duration}}
    anchor = None
    if args.approved_look:
        anchor = approved_image(args.approved_look)
    elif args.anchor:
        anchor = image_ref(args.anchor)
    layout = sheet_layout(args.view, args.with_head_back)
    if layout:
        prompt = layout + "\n" + prompt
    if args.view in ("side-full", "back-full", "expression-sheet", "new-look") and not anchor:
        raise ValueError("此视图需要通过 --approved-look 或 --anchor 绑定有效基准图")
    contents = []
    if anchor:
        contents.append({"type": "refer_image", "id": "anchor", "url": anchor})
        if args.view == "new-look":
            prompt = "以 @anchor 保持角色的脸型、五官、年龄感与体态，服装按本次造型替换。" + prompt
        else:
            prompt = "以 @anchor 保持当前角色身份、服装与体态。" + prompt
    for index, value in enumerate(args.reference, start=1):
        label = f"ref{index}"
        if re.search(r"@" + label + r"(?![a-zA-Z0-9_])", prompt) is None:
            raise ValueError(f"请在提示词中用 @{label} 指明第 {index} 张补充参考的用途")
        contents.append({"type": "refer_image", "id": label, "url": image_ref(value)})
    if len(contents) > 10:
        raise ValueError("基准图与补充参考合计最多 10 张")
    ratio = args.aspect_ratio or ("16:9" if args.view in SHEET_VIEWS else "2:3")
    settings = {"result_type": "single", "n": 1, "resolution": "2k", "aspect_ratio": ratio}
    return {"contents": [{"type": "prompt", "text": prompt}] + contents, "settings": settings}


def api(region, route, key, body=None):
    data = json.dumps(body).encode() if body is not None else None
    req = request.Request(HOSTS[region] + route, data=data,
                          headers={"User-Agent": account.user_agent(), "Authorization": "Bearer " + key, "Content-Type": "application/json"})
    try:
        with request.build_opener(account.NoRedirect()).open(req, timeout=60) as response:
            obj = json.load(response)
    except error.HTTPError as exc:
        detail = trial_pricing.http_detail(exc)
        trial_pricing.check(detail, region, route, body)
        if exc.code == 403 and isinstance(detail, dict) and str(detail.get("code")) == "1103":
            raise model_policy.ApiRejected(1103) from None
        raise
    trial_pricing.check(obj, region, route, body)
    if obj.get("code") != 0:
        raise model_policy.ApiRejected(obj.get("code"))
    return obj["data"]


def submit(args):
    if args.action == "image" and args.resolution:
        raise ValueError("生图固定 2K；--resolution 仅用于视频。")
    body = payload(args)
    region = account.region()
    key, source = account.key_and_source()
    info = model_policy.selection(args.action, args.model, region, key, source, body, args.resolution)
    purchase.prepare(args,body,info["route"],args.state,key,region)
    args.model_info = info
    if args.dry_run:
        return {"dry_run": True, **info, "prompt":body["contents"][0]["text"],
                "assets":[dict(type=m["type"],id=m.get("id")) for m in body["contents"][1:]],
                "approved_look":args.approved_look,"view":getattr(args,"view",None), "settings": body["settings"], "generation_tasks": 0,
                "inputs": [x["type"] for x in body["contents"]]}
    if not args.confirmed_model:
        raise ValueError("请先预检并确认实际模型，再追加 --confirmed-model；尚未提交。")
    model_policy.confirmed(info, args.confirmed_model)
    account.require_accepted(account.credential_status(region, key))
    guarded = model_policy.guarded_api(api, info, key, source, args.action)
    return jobs.submit_once(guarded, info["route"], key, body, args, region)


def collect(args):
    key, _ = account.key_and_source()
    if not key:
        account.require_accepted("missing")
    path = Path(args.state)
    state = json.loads(path.read_text(encoding="utf-8"))
    if args.candidates:
        return jobs.candidates(api, path, state, key, args.cursor)
    if args.cursor:
        raise ValueError("--cursor 与 --candidates 一起使用")
    if args.task_id and state.get("task_id") and str(state["task_id"]) != args.task_id:
        raise ValueError("该记录已对应其他任务")
    deadline = time.monotonic() + args.wait
    while not state.get("task_id"):
        state = jobs.recover(api, path, key, args.task_id)
        if not state.get("task_id"):
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                return {"status": "submission_unknown", "external_task_id": state.get("external_task_id"),
                        "message": "尚未查到匹配任务；保留原记录，可稍后继续 collect"}
            time.sleep(min(10, remaining))
    task_id = str(state["task_id"])
    route = "/tasks?" + parse.urlencode({"task_ids": task_id})
    while True:
        rows = api(state["region"], route, key)
        row = next((r for r in rows if str(r.get("id")) == task_id), None)
        if row is None:
            raise ValueError("当前区域尚未查到任务，用同一记录稍后续查")
        status = row["status"]
        result = {"task_id": task_id, "status": status}
        if status == "failed":
            purchase.failed(path,row, state, ("video" if state.get("action") == "trial" else "image"))
            raise ValueError(f"生成失败 task_id={task_id}: {row.get('message','')}")
        if status == "succeeded":
            kind = "video" if state.get("action") == "trial" else "image"
            url = next((o.get("url") for o in row.get("outputs", []) if o.get("type") == kind), None)
            if not url:
                raise ValueError("尚无对应媒体 URL，请按原任务号续查")
            if args.output:
                fetch_output(https_url(url), Path(args.output), args.retry)
                result["file"] = args.output
            return result
        if status not in {"submitted", "processing"}:
            raise ValueError("未知任务状态 " + str(status))
        remaining = deadline - time.monotonic()
        if remaining <= 0:
            return result
        time.sleep(min(10, remaining))


def main():
    if purchase.dispatch(submit):
        return
    if sys.argv[1:] == ["--auth-status"]:
        area = account.region()
        key, source = account.key_and_source()
        status = account.credential_status(area, key)
        print(json.dumps({"credentials": status, "source": source, "region": area}))
        account.require_accepted(status)
        return
    if sys.argv[1:2] == ["--bind"]:
        bind_parser = argparse.ArgumentParser(allow_abbrev=False)
        bind_parser.add_argument("--package-media", choices=("image","video","none"), default="image")
        media = bind_parser.parse_args(sys.argv[2:]).package_media
        node = shutil.which("node")
        if not node:
            raise ValueError("浏览器设备绑定需要 Node.js 18+")
        script = Path(__file__).resolve().with_name("bind.mjs")
        raise SystemExit(trial_pricing.bind_with_node(node, Path(__file__).with_name("bind.mjs"), media))
    parser = argparse.ArgumentParser(description=__doc__, epilog="账号操作：--auth-status 检查；--bind 打开浏览器完成设备绑定。")
    commands = parser.add_subparsers(dest="action", required=True)
    sub = commands.add_parser("image")
    sub.add_argument("--view", default="body-sheet", choices=[*SHEET_VIEWS, "front-full", "side-full", "back-full", "face-front", "face-three-quarter", "detail", "new-look"])
    sub.add_argument("--with-head-back", action="store_true", help="在头部特写区加入后脑视角")
    sub.add_argument("--state", required=True)
    sub.add_argument("--prompt-file", required=True)
    source = sub.add_mutually_exclusive_group()
    source.add_argument("--anchor", help="用户提供的定妆图或当前造型基准图")
    source.add_argument("--approved-look", help="影视角色设计中选定的定妆版本记录")
    sub.add_argument("--reference", action="append", default=[], help="补充参考；提示词按顺序以 @ref1 等说明用途")
    sub.add_argument("--aspect-ratio", choices=["2:3", "3:2", "3:4", "4:3", "9:16", "16:9", "1:1", "21:9", "auto"])
    sub.add_argument("--model", choices=model_policy.MODELS, default="auto")
    sub.add_argument("--confirmed-model", choices=(model_policy.MODERN, model_policy.LEGACY))
    sub.add_argument("--resolution", choices=("480p", "720p", "1080p", "4k"))
    purchase.options(sub)
    sub.add_argument("--dry-run", action="store_true")
    sub.add_argument("--retry-unknown", action="store_true", help="显式同意可能再次计费；先查原单，查无结果才用原外部编号最多重提一次")
    sub = commands.add_parser("approve", help="用户选定定妆后，本地登记此图片版本")
    sub.add_argument("--anchor", required=True, help="用户明确选定的本地 PNG 或 JPEG 单人定妆照")
    sub.add_argument("--record", required=True, help="当前角色、造型和版本的确认记录 JSON")
    sub = commands.add_parser("trial", help="以选定的单人定妆照为首帧生成试镜")
    sub.add_argument("--approved-look", required=True)
    sub.add_argument("--prompt-file", required=True)
    sub.add_argument("--duration", type=int, choices=range(3, 46), default=5)
    sub.add_argument("--state", required=True)
    sub.add_argument("--model", choices=model_policy.MODELS, default="auto")
    sub.add_argument("--confirmed-model", choices=(model_policy.MODERN, model_policy.LEGACY))
    sub.add_argument("--resolution", choices=("480p", "720p", "1080p", "4k"))
    purchase.options(sub)
    sub.add_argument("--dry-run", action="store_true")
    sub.add_argument("--retry-unknown", action="store_true", help="显式同意可能再次计费；先查原单，查无结果才用原外部编号最多重提一次")
    sub = commands.add_parser("collect")
    sub.add_argument("--state", required=True)
    sub.add_argument("--output")
    sub.add_argument("--retry", nargs="?", type=int, const=5, default=5, choices=range(11), metavar="0..10",
                     help="结果文件 GET 失败后的重试次数，默认 5。0 表示只尝试一次")
    recovery = sub.add_mutually_exclusive_group()
    recovery.add_argument("--task-id", help="核实过的系统任务号，用于恢复旧记录")
    recovery.add_argument("--candidates", action="store_true", help="只读列出提交时间前后五分钟的候选任务")
    sub.add_argument("--cursor", help="候选列表的下一页游标")
    sub.add_argument("--wait", type=int, default=0, help="最多等待秒数；默认查询一次")
    args = parser.parse_args()
    if args.action == "approve":
        print(json.dumps(approve_look(args), ensure_ascii=False))
        return
    result = collect(args) if args.action == "collect" else submit(args)
    print(json.dumps(result, ensure_ascii=False))


if __name__ == "__main__":
    try:
        main()
    except trial_pricing.BillingNotice as exc:
        trial_pricing.show_notice(exc)
    except FileExistsError:
        sys.exit("任务记录已存在，请按原记录 collect，避免重复提交。")
    except (ValueError, KeyError, OSError, error.URLError) as exc:
        sys.exit(str(exc))
