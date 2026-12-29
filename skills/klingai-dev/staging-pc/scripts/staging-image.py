"""用选定场次的开场站位生成可灵排演参考图。"""
import argparse
import base64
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

def image_model(value):
    aliases = {"image3": jobs.V3, "image4": jobs.V4, "3": jobs.V3, "4": jobs.V4}
    name = value.strip().lower().replace(" ", "")
    name = aliases.get(name, name)
    if name not in jobs.ROUTES:
        raise argparse.ArgumentTypeError("请选择 kling-4.0 或 kling-v3")
    return name


IMAGE_RATIOS = ("16:9", "9:16", "1:1", "3:4", "4:3", "21:9", "3:2", "2:3")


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


def build(args, assets):
    plan = json.loads(Path(args.staging).read_text(encoding="utf-8"))
    scenes = [s for s in plan["scenes"] if (s["ep"], s["scene"]) == (args.ep, args.scene)]
    if len(scenes) != 1:
        raise ValueError("指定集、场必须唯一对应站位文件中的一场")
    scene = scenes[0]
    locations = [loc for loc in plan["locations"] if loc["sceneId"] == scene["sceneId"]]
    if len(locations) != 1:
        raise ValueError("场次缺少唯一对应的空间布局")
    location = locations[0]
    layout = [{"item": item["name"], "plan": item["plan"]} for item in location["items"]]
    people = [{k: p[k] for k in ("id", "name", "item", "side", "along", "posture", "facing")}
              for p in scene["places"] if p["present"]]
    brief = {"地点": location["name"], "光线": scene.get("lighting"), "物件": layout,
             "开场角色": people, "群演人数": scene["extras"], "群演区域": scene.get("extrasWhere")}
    prompt = ("制作本场开场的俯视排演参考图。上北下南，左西右东。物件坐标为归一化的左、上、右、下。"
              "标清在场人物位置、姿态和朝向，只画列出的角色和群演。以不同色标区分角色。"
              "side 为人物位于物体的哪一侧，on 表示在物体上；along 在东西侧从北到南、南北侧从西到东。"
              + json.dumps(brief, ensure_ascii=False))
    if args.model == jobs.V3:
        if len(args.reference) > 1:
            raise ValueError("Image 3 本入口接受一张参考素材，请选择要使用的图片后预览")
        body = {"model_name": jobs.V3, "prompt": prompt, "n": 1,
                "resolution": "1k", "aspect_ratio": args.aspect_ratio}
        if args.reference:
            raw = args.reference[0]
            body["prompt"] += "。参考输入图的场景外观，人物落点按上述站位。"
            body["image"] = image_value(raw)
            assets.append(review.asset_label("refer_image", "ref1", raw))
        return body
    if len(args.reference) > 10:
        raise ValueError("一张图最多接受 10 张参考素材")
    if args.reference:
        prompt += "。参考 " + "、".join(f"@ref{i}" for i in range(1, len(args.reference) + 1)) + " 的场景外观，人物落点按上述站位。"
    contents = [{"type": "prompt", "text": prompt}]
    for i, raw in enumerate(args.reference, 1):
        label = f"ref{i}"
        contents.append({"type": "refer_image", "id": label, "url": image_value(raw)})
        assets.append(review.asset_label("refer_image", label, raw))
    return {"contents": contents, "settings": {"result_type": "single", "n": 1,
            "resolution": "2k", "aspect_ratio": args.aspect_ratio}}


def api(region, route, key, body=None):
    data = json.dumps(body).encode("utf-8") if body is not None else None
    req = request.Request(account.HOSTS[region] + route, data=data, headers={
        "Authorization": "Bearer " + key, "User-Agent": account.user_agent(), "Content-Type": "application/json"})
    try:
        with request.build_opener(account.NoRedirect()).open(req, timeout=60) as response:
            obj = json.load(response)
    except error.HTTPError as exc:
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
    return review.handle(args, body, assets, jobs.ROUTES[args.model], api)


def collect(args):
    path = Path(args.state)
    state = json.loads(path.read_text(encoding="utf-8"))
    if state["region"] not in account.HOSTS or state["action"] != "image":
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
            row = jobs.query_task(api, state, key, task_id)
            if row is None:
                result = {"task_id": task_id, "status": "not_yet_visible"}
            else:
                status = row["status"]
                result = {"task_id": task_id, "status": status, "model": state.get("model", jobs.V4)}
                if status in ("succeeded", "succeed"):
                    url = next((m.get("url") for m in row.get("outputs", []) if m.get("type") == "image" and m.get("url")), None)
                    if not url:
                        raise ValueError("服务端已完成但未返回对应媒体，请用原任务查询。")
                    url = https_url(url)
                    if args.output:
                        target = Path(args.output)
                        if target.resolve() == path.resolve():
                            raise ValueError("输出文件不能覆盖任务记录")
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
    commands.add_parser("auth", help="只读查看账号状态与区域")
    commands.add_parser("bind", help="用浏览器绑定当前账号")
    sub = commands.add_parser("image", help="从已校验的站位数据预览一张参考图")
    sub.add_argument("--staging", required=True)
    sub.add_argument("--ep", type=int, required=True)
    sub.add_argument("--scene", type=int, required=True)
    sub.add_argument("--state", required=True, help="本任务唯一的本地记录路径")
    sub.add_argument("--reference", action="append", default=[])
    sub.add_argument("--model", type=image_model, default=jobs.V4, help="默认 kling-4.0，明确指定 Image 3 时用 kling-v3")
    sub.add_argument("--aspect-ratio", choices=IMAGE_RATIOS, default="16:9")
    mode = sub.add_mutually_exclusive_group()
    mode.add_argument("--dry-run", action="store_true")
    mode.add_argument("--submit-approved", metavar="REVIEW_ID")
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
        raise SystemExit(subprocess.call([node, str(Path(__file__).with_name("bind.mjs")), account.region()]))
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
    except FileExistsError:
        sys.exit("该任务记录已存在，请用 collect 查询原单。")
    except (ValueError, KeyError, OSError) as exc:
        sys.exit(str(exc))
