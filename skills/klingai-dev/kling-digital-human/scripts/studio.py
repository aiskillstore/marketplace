"""Shared account commands and one-shot Kling HTTPS transport."""
import argparse
import http.client
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path
from urllib import error, request

import account


class Rejected(ValueError):
    """Explicit request rejection from the API."""


def code(value):
    return str(value) if re.fullmatch(r"[a-zA-Z0-9_.-]{1,100}", str(value)) else "unknown"


def api(region, route, key, body=None):
    data = json.dumps(body, ensure_ascii=False).encode() if body is not None else None
    req = request.Request(account.HOSTS[region] + route, data=data, headers={
        "Authorization": "Bearer " + key, "User-Agent": account.user_agent(), "Content-Type": "application/json"})
    try:
        with request.build_opener(account.NoRedirect()).open(req, timeout=90 if body else 30) as response:
            obj = json.load(response)
    except error.HTTPError as exc:
        with exc:
            try:
                info = json.loads(exc.read(8192))
            except (ValueError, OSError, http.client.HTTPException):
                info = None
        suffix = ""
        if isinstance(info, dict):
            suffix = f" code={code(info.get('code'))} request_id={code(info.get('request_id'))}"
        failure = Rejected if exc.code in (400,401,403,404,413,415,422) else ValueError
        raise failure(f"HTTP {exc.code}{suffix}") from exc
    except (OSError, ValueError, http.client.HTTPException) as exc:
        raise ValueError(f"连接或回执异常（{type(exc).__name__}）") from exc
    if not isinstance(obj, dict) or obj.get("code") is None:
        raise ValueError("响应缺少可灵状态码")
    if str(obj["code"]) != "0":
        raise Rejected(f"API code={code(obj['code'])} request_id={code(obj.get('request_id'))}")
    if not isinstance(obj.get("data"), dict):
        raise ValueError("响应缺少任务信息")
    result = obj["data"]
    if obj.get("request_id"):
        result["request_id"] = code(obj["request_id"])
    return result


def get_key():
    key, _ = account.key_and_source()
    if not key:
        raise ValueError("请使用 studio.py bind 完成账号授权，或由宿主提供 KLING_API_KEY。")
    return key


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["auth","bind"])
    args = parser.parse_args()
    region = account.region()
    if args.action == "bind":
        if not shutil.which("node"):
            parser.error("浏览器绑定需要 Node.js 18+")
        sys.exit(subprocess.call(["node", str(Path(__file__).with_name("bind.mjs")), region]))
    key, source = account.key_and_source()
    print(json.dumps({"region": region, "credentials": account.credential_status(region, key),
                      "source": source, "client": account.user_agent()}, ensure_ascii=False))


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, http.client.HTTPException) as exc:
        sys.exit(str(exc))
