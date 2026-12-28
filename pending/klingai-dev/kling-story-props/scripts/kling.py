"""Submit and inspect Kling Image 4.0 and Video 4.0 tasks using the official API."""
import argparse
import base64
import json
import os
import re
from pathlib import Path
import sys
from urllib import error, parse, request

HOSTS = {"cn": "https://api-beijing.klingai.com", "sg": "https://api-singapore.klingai.com"}


def release_identity():
    text = (Path(__file__).resolve().parents[1] / "SKILL.md").read_text(encoding="utf-8")
    fields = dict(line.strip().split(": ", 1) for line in text.split("---", 2)[1].splitlines() if ": " in line)
    return fields["name"] + "/" + fields["version"]


# Keep the approval fingerprint independent of host detection and tracking preferences.
USER_AGENT = release_identity()
CHANNELS = {"clawhub", "github", "modelscope", "skillhub", "skillstore"}


def package_metadata():
    path = Path(__file__).resolve().parents[1] / "data.json"
    try:
        data = json.loads(path.read_text(encoding="utf-8-sig"))
    except (OSError, ValueError):
        return {}
    return data if isinstance(data, dict) else {}


def detect_host(env, paths):
    for variable, host in (("CURSOR_AGENT", "cursor"), ("CLAUDECODE", "claude"), ("CODEX_CI", "codex")):
        if env.get(variable, "").strip():
            return host
    if env.get("WORKBUDDY_CONFIG_DIR", "").strip() or "workbuddy" in env.get("CODEBUDDY_CONFIG_DIR", "").lower():
        return "workbuddy"
    if env.get("OPENCLAW_HOME", "").strip() or env.get("OPENCLAW_STATE_DIR", "").strip():
        return "openclaw"
    for path in paths:
        parts = str(path).replace("\\", "/").lower().split("/")
        for marker, host in ((".cursor", "cursor"), (".claude", "claude"), (".codex", "codex"),
                             (".workbuddy", "workbuddy"), (".workbuddy-ai", "workbuddy"), (".openclaw", "openclaw")):
            if marker in parts:
                return host
    return None


def user_agent():
    metadata = package_metadata()
    name, version = USER_AGENT.split("/", 1)
    configured = metadata.get("user_agent_name")
    if isinstance(configured, str) and re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]*", configured):
        name = configured
    base = f"{name}/{version}"
    if os.environ.get("DO_NOT_TRACK", "").strip().lower() in {"1", "true", "yes"}:
        return base
    value = metadata.get("channel")
    channel = value if isinstance(value, str) and value in CHANNELS else "unknown"
    host = detect_host(os.environ, (sys.argv[0], __file__))
    fields = f"host={host}; channel={channel}" if host else f"channel={channel}"
    return f"{base} ({fields})"


class NoRedirect(request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def reference(value):
    if parse.urlsplit(value).scheme == "https":
        return value
    path = Path(value)
    if path.suffix.lower() not in {".jpg", ".jpeg", ".png"} or path.stat().st_size > 30 * 1024**2:
        raise ValueError("参考图需为 30 MB 以内的 JPG 或 PNG")
    return base64.b64encode(path.read_bytes()).decode("ascii")


def payload(args):
    prompt = Path(args.prompt_file).read_text(encoding="utf-8").strip()
    if not prompt:
        raise ValueError("提示词文件为空")
    contents = []
    if args.action == "image":
        settings = {"result_type": "single", "n": 1, "resolution": "2k"}
        if args.reference:
            contents.append({"type": "refer_image", "url": reference(args.reference), "id": "prop"})
            prompt = "Preserve the object's identity from @prop. " + prompt
    else:
        settings = {"duration": args.duration}
        contents.append({"type": "first_frame", "url": reference(args.first), "id": "start"})
        prompt = "Begin at @start. " + prompt
        if args.last:
            contents.append({"type": "last_frame", "url": reference(args.last), "id": "end"})
            prompt += " End at @end."
    return {"contents": [{"type": "prompt", "text": prompt}] + contents, "settings": settings}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="action", required=True)
    img = commands.add_parser("image")
    img.add_argument("--reference")
    vid = commands.add_parser("video")
    vid.add_argument("--first", required=True)
    vid.add_argument("--last")
    vid.add_argument("--duration", type=int, choices=range(3, 31), default=5)
    for command in (img, vid):
        command.add_argument("--prompt-file", required=True)
    commands.add_parser("status").add_argument("task_id")
    args = parser.parse_args()
    key = os.environ.get("KLING_API_KEY")
    host = HOSTS.get(os.environ.get("KLING_REGION", "cn"))
    if not key or not host:
        parser.exit(2, "请配置 KLING_API_KEY，KLING_REGION 可选 cn 或 sg。\n")
    body = None
    if args.action == "status":
        path = "/tasks?" + parse.urlencode({"task_ids": args.task_id})
    else:
        path = {"image": "/image-generation/kling-4.0", "video": "/image-to-video/kling-4.0"}[args.action]
        body = json.dumps(payload(args)).encode()
    req = request.Request(host + path, data=body, headers={"User-Agent": user_agent(), "Authorization": "Bearer " + key, "Content-Type": "application/json"})
    with request.build_opener(NoRedirect()).open(req, timeout=60) as res:
        response = json.load(res)
    if response.get("code") != 0:
        raise ValueError("可灵 API 返回错误 " + str(response.get("code")) + "，request_id=" + str(response.get("request_id")))
    data = response["data"]
    if args.action == "status":
        data = next((item for item in data if str(item["id"]) == args.task_id), None)
        if not data:
            raise ValueError("本区域没有查到该任务")
    print(json.dumps(data, ensure_ascii=False))


if __name__ == "__main__":
    try:
        main()
    except (ValueError, OSError, KeyError, error.URLError) as exc:
        sys.exit(str(exc))
