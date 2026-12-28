"""Generate, resume and review individual items in a Kling project."""
import argparse
import json
import trial_pricing
import purchase
import os
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from urllib import parse, request, error

import account
import model_policy
import project
import sequence
from mediaio import current, https_url, request_fingerprint, state_path, write_json

ROUTES = {"image": "/image-generation/kling-4.0", "video": "/image-to-video/kling-4.0"}


def api(area, route, key, payload=None):
    body = None if payload is None else json.dumps(payload).encode()
    req = request.Request(account.HOSTS[area] + route, data=body, headers={
        "User-Agent": account.user_agent(), "Authorization": "Bearer " + key, "Content-Type": "application/json"})
    try:
        with request.build_opener(account.NoRedirect()).open(req, timeout=60) as response:
            data = json.load(response)
    except error.HTTPError as exc:
        detail = trial_pricing.http_detail(exc)
        trial_pricing.check(detail, area, route, payload)
        if exc.code == 403 and isinstance(detail, dict) and str(detail.get("code")) == "1103":
            raise model_policy.ApiRejected(1103) from None
        raise
    trial_pricing.check(data, area, route, payload)
    if data.get("code") != 0:
        raise model_policy.ApiRejected(data.get("code"))
    return data["data"]


def submit(root, doc, item, kind, dry, model="auto", resolution=None, confirmed_model=None, request_args=None):
    payload = project.payload(root, doc, item, kind)
    fingerprint = request_fingerprint(payload)  # Content revision: do not include model settings.
    state_file = state_path(root, item, kind)
    if not dry and state_file.exists():
        state = json.loads(state_file.read_text(encoding="utf-8"))
        if state.get("fingerprint") != fingerprint:
            raise ValueError(f"本版本的生成内容已变更。如需重新生成，先更新 {kind}_take。")
        original = state.get("model", model_policy.LEGACY)
        if confirmed_model and confirmed_model != original:
            raise ValueError("本版本已有其他模型的原单，请先 collect 核对，不可改模型重发。")
        return {"existing": True, **state}
    area = account.region()
    key, source = account.key_and_source()
    if kind == "image" and resolution:
        raise ValueError("生图固定 2K；--resolution 仅用于视频。")
    info = model_policy.selection(kind, model, area, key, source, payload, resolution)
    extra={}
    if request_args is not None:
        purchase.prepare(request_args,payload,info["route"],state_file,key,area)
        if dry:
            extra=dict(prompt=payload["contents"][0]["text"],item=item["id"],
                       take=item.get(kind+"_take",1),project=str(request_args.project),
                       assets=[dict(type=m["type"],id=m.get("id")) for m in payload["contents"][1:]])
    if dry:
        return {"dry_run": True, **extra, **info, "settings": payload["settings"], "generation_tasks": 0,
                "inputs": [part["type"] for part in payload["contents"]]}
    if not confirmed_model:
        raise ValueError("请先预检并确认实际模型，再追加 --confirmed-model；尚未提交。")
    model_policy.confirmed(info, confirmed_model)
    account.require_accepted(account.credential_status(area, key))
    state_file.parent.mkdir(parents=True, exist_ok=True)
    state = {"item": item["id"], "kind": kind, "region": area, "fingerprint": fingerprint,
             "request_sha256": request_fingerprint(payload), "settings": payload["settings"],
             "take": item.get(kind + "_take", 1), "status": "submission_unknown", **info}
    import uuid
    state["external_task_id"] = uuid.uuid4().hex
    import once_gate
    once_gate.commit(state_file, area, key, info["route"])
    with state_file.open("x", encoding="utf-8") as f:
        json.dump(state, f)
        f.flush()
        os.fsync(f.fileno())
    if request_args is not None:
        purchase.capture(request_args,state_file,state,key)
    payload.setdefault("options", {})["external_task_id"] = state["external_task_id"]
    guarded = model_policy.guarded_api(api, info, key, source, kind)
    try:
        data = guarded(area, info["route"], key, payload)
    except trial_pricing.BillingNotice as exc:
        state.update(status="rejected", billing_reason=exc.info["billing_reason"])
        write_json(state_file, state)
        purchase.notice(state_file,state,exc)
        raise
    if not isinstance(data, dict) or not data.get("id"):
        raise ValueError("提交状态未知，请 collect 核对原任务，不可换模型重发。")
    state.update(task_id=str(data["id"]), status=data.get("status", "submitted"))
    write_json(state_file, state)
    return state


def download(root, state, url):
    https_url(url)
    directory = root / "media" / state["item"]
    directory.mkdir(parents=True, exist_ok=True)
    with request.urlopen(url, timeout=120) as src, tempfile.NamedTemporaryFile(dir=directory, delete=False) as f:
        tmp = Path(f.name)
        try:
            header = src.read(16)
            if state["kind"] == "video" and header[4:8] == b"ftyp":
                suffix = ".mp4"
            elif state["kind"] == "image" and header.startswith(b"\x89PNG\r\n\x1a\n"):
                suffix = ".png"
            elif state["kind"] == "image" and header.startswith(b"\xff\xd8\xff"):
                suffix = ".jpg"
            elif state["kind"] == "image" and header.startswith(b"RIFF") and header[8:12] == b"WEBP":
                suffix = ".webp"
            else:
                raise ValueError("下载内容未识别为预期图片或 MP4，请续查原任务。")
            f.write(header)
            shutil.copyfileobj(src, f)
            f.close()
            dest = directory / (state["kind"] + "-v" + str(state["take"]) + suffix)
            os.replace(tmp, dest)
            return dest.relative_to(root).as_posix()
        finally:
            tmp.unlink(missing_ok=True)


def key_from_account():
    key, _ = account.key_and_source()
    if not key:
        account.require_accepted("missing")
    return key


def collect(root, item, kind, wait, take):
    path = state_path(root, item, kind, take)
    state = json.loads(path.read_text(encoding="utf-8"))
    if state.get("artifact") and (root / state["artifact"]).is_file():
        return state
    task_id = state.get("task_id")
    if not task_id and state.get("external_task_id"):
        rows = api(state["region"], "/tasks?" + parse.urlencode({"external_task_ids": state["external_task_id"]}), key_from_account())
        if not isinstance(rows, list):
            raise ValueError("原单查询格式异常，请稍后 collect，不可重新提交。")
        matches = [r for r in rows if str(r.get("external_id") or r.get("external_task_id")) == state["external_task_id"] and r.get("id")]
        if len(matches) == 1:
            state.update(task_id=str(matches[0]["id"]))
            write_json(path, state)
            task_id = state["task_id"]
        elif rows:
            raise ValueError("无法唯一确认原外部编号，请核对原任务，不可换模型重发。")
    if not task_id:
        raise ValueError("提交状态未知，请核对原区域任务号后回填 task_id。请勿重新提交。")
    key, _ = account.key_and_source()
    if not key:
        account.require_accepted("missing")
    deadline = time.monotonic() + wait
    while True:
        rows = api(state["region"], "/tasks?" + parse.urlencode({"task_ids": task_id}), key)
        row = next((r for r in rows if str(r.get("id")) == str(task_id)), None)
        if not row:
            raise ValueError("当前查不到该任务，请稍后用原任务记录续查。")
        status = row["status"]
        if status not in ("submitted", "processing", "succeeded", "failed"):
            raise ValueError("无法识别任务状态，请续查原任务。")
        if status == "succeeded":
            result = next((r for r in row.get("outputs", []) if r.get("type") == kind and r.get("url")), None)
            if not result:
                raise ValueError("任务完成，尚未取得对应媒体链接。")
            state["artifact"] = download(root, state, result["url"])
        if status in ("succeeded", "failed"):
            state["status"] = status
            write_json(path, state)
            purchase.failed(path,row, state, kind)
            return state
        remaining = deadline - time.monotonic()
        if remaining <= 0:
            return {**state, "status": status}
        time.sleep(min(remaining, 5))


def review_draft(path, doc, items, selected, fetch_frames):
    preference = path.with_suffix(".review.json")
    if selected is None and preference.exists():
        selected = json.loads(preference.read_text(encoding="utf-8"))["format"]
    if selected is None:
        return {"status": "awaiting_review_format", "question": "镜头已拆好。你想用哪种方式审稿？",
                "options": {"excel": "Excel 表格，逐行改镜头、台词和时长",
                            "html": "HTML 网页，在浏览器里看图、改镜头"}}
    if selected == "excel":
        import workbook
        output = workbook.export(path, doc, fetch_frames)
    elif selected == "html":
        output = project.review(path, doc, items)
    else:
        raise ValueError("审稿方式须为 excel 或 html")
    write_json(preference, {"format": selected})
    return {"status": "ready", "format": selected, **output}


def rebuild(args):
    # Re-evaluate the board and its approval, never advance a take during preview.
    path=args.project.resolve()
    root=path.parent
    doc=json.loads(path.read_text(encoding="utf-8-sig"))
    original=purchase.digest(doc)
    items=project.validate(doc)
    group=args.item not in items
    if args.action=="video" and (group or any(s.get("clip_id") for s in items.values())) and not sequence.approved(doc):
        raise ValueError("请先确认当前故事板。")
    item=sequence.groups(doc).get(args.item) if group and args.action=="video" else items.get(args.item)
    if not item:
        raise ValueError("原分镜已变化，请核对任务。")
    old=state_path(root,item,args.action).resolve()
    rec=args._restoring
    if str(old)!=rec["path"]:
        raise ValueError("原分镜版本已变化，未提交。")
    if rec["stage"]=="refused":
        name=args.action+"_take"
        item[name]=item.get(name,1)+1
        if group:
            doc.setdefault("clip_takes",{})[args.item]=item[name]
    try:
        return submit(root,doc,item,args.action,args.dry_run,args.model,args.resolution,args.confirmed_model,args)
    finally:
        if (not args.dry_run and rec["stage"]=="refused" and getattr(args,"_verified",False)
                and Path(rec["target"]).is_file()
                and purchase.digest(json.loads(path.read_text(encoding="utf-8-sig")))==original):
            write_json(path,doc)


def main():
    if purchase.dispatch(rebuild):
        return
    parser = argparse.ArgumentParser(description=__doc__, epilog="账号检查 --auth-status；浏览器设备授权 --bind")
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
            raise ValueError("浏览器绑定需要 Node.js 18+")
        raise SystemExit(trial_pricing.bind_with_node(node, Path(__file__).with_name("bind.mjs"), media))
    commands = parser.add_subparsers(dest="action", required=True)
    for name in ["plan", *project.KINDS, "collect", "review", project.REVIEW, "workbook", "apply-sheet", "approve"]:
        cmd = commands.add_parser(name)
        cmd.add_argument("--project", required=True, type=Path)
        if name == "review":
            cmd.add_argument("--format", choices=("excel", "html"), help="用户选定的审稿方式")
        if name in ("review", "workbook"):
            cmd.add_argument("--fetch-frames", action="store_true", help="下载项目指定的 HTTPS 首帧并嵌入工作簿")
        if name == "apply-sheet":
            cmd.add_argument("--sheet", required=True, type=Path, help="导演修改过的 Excel 工作簿")
        if name in (*project.KINDS, "collect"):
            cmd.add_argument("--item", required=True, help="项目内稳定的图片或镜头编号")
        if name in project.KINDS:
            cmd.add_argument("--model", choices=model_policy.MODELS, default="auto")
            cmd.add_argument("--confirmed-model", choices=(model_policy.MODERN, model_policy.LEGACY))
            cmd.add_argument("--resolution", choices=("480p", "720p", "1080p", "4k"))
            purchase.options(cmd)
            cmd.add_argument("--dry-run", action="store_true")
        if name == "collect":
            cmd.add_argument("--kind", choices=project.KINDS, default="image")
            cmd.add_argument("--wait", type=int, default=0)
            cmd.add_argument("--take", type=int, help="续查指定旧版")
    args = parser.parse_args()
    path = args.project.resolve()
    doc = json.loads(path.read_text(encoding="utf-8-sig"))
    items = project.validate(doc)
    if args.action == "plan":
        result = project.plan(doc, items)
    elif args.action == "review":
        result = review_draft(path, doc, items, args.format, args.fetch_frames)
    elif args.action == project.REVIEW:
        result = project.review(path, doc, items)
    elif args.action == "workbook":
        import workbook
        result = workbook.export(path, doc, args.fetch_frames)
    elif args.action == "apply-sheet":
        import workbook
        result = workbook.apply(path, doc, args.sheet)
    elif args.action == "approve":
        result = {"approved_clips": sequence.approve(doc)}
        for key, group in sequence.groups(doc).items():
            state = current(path.parent, group, "video", lambda: project.payload(path.parent, doc, group, "video"))
            if state["status"] == "stale":
                doc.setdefault("clip_takes", {})[key] = group["video_take"] + 1
        write_json(path, doc)
    else:
        if args.item in items:
            item = items[args.item]
        elif args.action == "video":
            if not sequence.approved(doc):
                raise ValueError("生成片段前请确认当前故事板。")
            item = sequence.groups(doc).get(args.item)
        elif args.action == "collect" and args.kind == "video":
            # A submitted clip remains collectible after re-editing or regrouping the board.
            import re
            if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_-]{0,59}", args.item):
                raise ValueError("片段编号无效")
            item = {"id": args.item, "video_take": doc.get("clip_takes", {}).get(args.item, 1)}
        else:
            item = None
        if not item:
            raise ValueError("找不到项目编号 " + args.item)
        if args.action == "collect":
            result = collect(path.parent, item, args.kind, args.wait, args.take)
        else:
            if args.action == "video" and any(s.get("clip_id") for s in items.values()) and not sequence.approved(doc):
                raise ValueError("生成视频前请确认当前故事板。")
            result = submit(path.parent, doc, item, args.action, args.dry_run, args.model, args.resolution, args.confirmed_model, args)
    print(json.dumps(result, ensure_ascii=False))


if __name__ == "__main__":
    try:
        main()
    except trial_pricing.BillingNotice as exc:
        trial_pricing.show_notice(exc)
    except FileExistsError:
        sys.exit("该版本已有提交记录，请使用 collect 续查。")
    except (KeyError, ValueError, OSError, TypeError) as exc:
        sys.exit(str(exc))
