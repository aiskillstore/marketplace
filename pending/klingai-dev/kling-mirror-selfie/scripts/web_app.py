"""Loopback-only HTML bridge; uses studio/review/jobs, never puts API keys in HTML."""
import argparse
import base64
import hashlib
import json
import secrets
import threading
import webbrowser
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from types import SimpleNamespace

import review
import studio

MAX_BODY = 43 * 1024 * 1024
HTML = Path(__file__).resolve().parents[1] / "assets" / "mirror-studio.html"


def quote(raw, action, settings):
    if not isinstance(raw, dict):
        raise ValueError("请填写当前规格的账号报价")
    source = str(raw.get("source", "")).strip()
    currency = str(raw.get("currency", "")).strip()
    if not source or len(source) > 500 or currency not in ("CNY", "USD", "Units"):
        raise ValueError("报价须包含币种及账号费率来源")
    try:
        rate = Decimal(str(raw.get("rate", "")))
    except InvalidOperation as exc:
        raise ValueError("请填写有效单价") from exc
    if not rate.is_finite() or rate <= 0 or rate > 1000000:
        raise ValueError("单价须大于零且在合理范围内")
    quantity = 1 if action == "image" else settings["duration"]
    amount = (rate * quantity).quantize(Decimal("0.0001"), rounding=ROUND_HALF_UP)
    return {"currency": currency, "rate": str(rate), "quantity": quantity,
            "unit": "张" if action == "image" else "输出秒", "amount": str(amount),
            "source": source, "settings": settings,
            "note": "用户提供的账号适用费率；不含可选配乐，最终以账单为准"}


class Bridge:
    def __init__(self, root):
        self.root = Path(root).resolve()
        self.root.mkdir(parents=True, exist_ok=True)
        self.lock = threading.Lock()
        self.records = {}

    def record(self, sid):
        if sid not in self.records:
            raise ValueError("会话无效，请重新上传素材")
        return self.records[sid]

    def ensure_no_pending(self, record):
        for args in record["previews"].values():
            path = Path(args.state)
            if path.exists():
                state = json.loads(path.read_text(encoding="utf-8"))
                if state.get("status") not in ("succeeded", "failed"):
                    raise ValueError("有已提交或结果不明的任务，请先查原单，不能更换素材或新建任务")

    def upload(self, payload):
        sid = payload.get("session") or secrets.token_hex(16)
        role = payload.get("role")
        if role not in ("garment", "first"):
            raise ValueError("素材用途无效")
        if sid in self.records:
            record = self.record(sid)
            self.ensure_no_pending(record)
        elif payload.get("session"):
            raise ValueError("会话无效")
        else:
            record = {"dir": self.root / sid, "assets": {}, "previews": {}, "results": {}}
            record["dir"].mkdir()
            self.records[sid] = record
        raw = payload.get("data", "")
        if not isinstance(raw, str) or len(raw) > 42 * 1024 * 1024:
            raise ValueError("图片须为 30MB 以内 PNG/JPEG")
        try:
            data = base64.b64decode(raw, validate=True)
        except (ValueError, TypeError) as exc:
            raise ValueError("图片编码无效") from exc
        if not 0 < len(data) <= 30 * 1024 * 1024:
            raise ValueError("图片须为 30MB 以内 PNG/JPEG")
        width, height = studio.image_dimensions(data)
        if min(width, height) < 300 or not 0.4 <= width / height <= 2.5:
            raise ValueError("图片宽高至少 300px，宽高比为 2:5–5:2")
        suffix = ".png" if data.startswith(b"\x89PNG") else ".jpg"
        path = record["dir"] / (hashlib.sha256(data).hexdigest() + suffix)
        if not path.exists():
            path.write_bytes(data)
        if role == "first" and abs(width / height - 9 / 16) > 0.01:
            raise ValueError("本工作流的确认首帧须为 9:16")
        record["assets"][role] = path
        record["previews"].clear()
        return {"session": sid, "role": role, "width": width, "height": height,
                "status": "uploaded", "generation_tasks": 0}

    def preview(self, payload):
        record = self.record(payload.get("session"))
        self.ensure_no_pending(record)
        action = payload.get("action")
        previous = record["previews"].get(action)
        if previous and Path(previous.state).exists():
            raise ValueError("本阶段已有提交记录，请查原单；要重新生成请新开页面并上传素材")
        if action not in studio.ROUTES:
            raise ValueError("仅支持 image / animate")
        prompt = payload.get("prompt")
        if not isinstance(prompt, str) or not prompt.strip():
            raise ValueError("提示词不能为空")
        settings = payload.get("settings", {})
        if not isinstance(settings, dict):
            raise ValueError("规格格式无效")
        allowed = {"resolution"} if action == "image" else {"duration", "resolution", "dynamic_range"}
        if set(settings) - allowed:
            raise ValueError("存在未注册规格；图生视频沿用首帧比例，不传 aspect_ratio")
        args = SimpleNamespace(action=action, state=str(record["dir"] / (secrets.token_hex(16) + ".json")),
                               prompt_file="", dry_run=False, submit_approved=None,
                               estimate=None, reference=[], first=None, last=None, middle=[],
                               aspect_ratio="9:16", resolution=settings.get("resolution", "2k" if action == "image" else "1080p"),
                               duration=settings.get("duration", 15), dynamic_range=settings.get("dynamic_range", "sdr"))
        if action == "image":
            if "garment" not in record["assets"]:
                raise ValueError("请先上传服装商品图")
            args.reference = [str(record["assets"]["garment"])]
        else:
            if "first" not in record["assets"] or payload.get("first_confirmed") is not True:
                raise ValueError("请先确认已回收或已上传的 9:16 上身首帧")
            args.first = str(record["assets"]["first"])
            width, height = studio.image_dimensions(Path(args.first).read_bytes())
            if abs(width / height - 9 / 16) > 0.01:
                raise ValueError("请修正首帧至 9:16 后再预览视频")
        prompt_path = Path(args.state).with_suffix(".prompt.txt")
        prompt_path.write_text(prompt.strip(), encoding="utf-8")
        args.prompt_file = str(prompt_path)
        body = studio.build(args)
        cost = quote(payload.get("quote"), action, body["settings"])
        args.estimate = json.dumps(cost, ensure_ascii=False)
        result = studio.submit(args)
        record["previews"][action] = args
        return {**result, "cost": cost, "session": payload["session"],
                "first_preview": "/media/" + payload["session"] + "/first" if action == "animate" else None}

    def submit(self, payload):
        record = self.record(payload.get("session"))
        action = payload.get("action")
        args = record["previews"].get(action)
        if args is None or payload.get("confirmed") is not True:
            raise ValueError("须先预览，并明确确认本次素材、提示词、规格及费用")
        args.submit_approved = payload.get("review_id")
        if not isinstance(args.submit_approved, str) or not args.submit_approved:
            raise ValueError("缺少当前预览确认编号")
        # studio.review checks the immutable request/credential fingerprint and consumes ID once.
        try:
            result = studio.submit(args)
        finally:
            args.submit_approved = None
        return result

    def collect(self, payload):
        record = self.record(payload.get("session"))
        action = payload.get("action")
        args = record["previews"].get(action)
        if args is None or not Path(args.state).exists():
            raise ValueError("没有已提交任务，请先预览并确认提交")
        previous = record["results"].get(action)
        if previous and previous.get("file"):
            return previous
        ext = ".png" if action == "image" else ".mp4"
        output = Path(args.state).with_suffix(ext)
        result = studio.collect(SimpleNamespace(state=args.state, wait=0, task_id=None, output=str(output)))
        if result.get("file"):
            if action == "image":
                width, height = studio.image_dimensions(Path(result["file"]).read_bytes())
                if abs(width / height - 9 / 16) > 0.01:
                    raise ValueError("上身图并非 9:16，请修正首帧后继续")
            record["assets"]["first" if action == "image" else "video"] = Path(result["file"])
            result["media_url"] = "/media/" + payload["session"] + ("/first" if action == "image" else "/video")
            result["download_url"] = result["media_url"] + "?download=1"
            record["results"][action] = result
        return result

    def dispatch(self, endpoint, payload):
        with self.lock:
            if endpoint == "/api/upload":
                return self.upload(payload)
            if endpoint == "/api/preview":
                return self.preview(payload)
            if endpoint == "/api/submit":
                return self.submit(payload)
            if endpoint == "/api/collect":
                return self.collect(payload)
            if endpoint == "/api/cancel":
                record = self.record(payload.get("session"))
                args = record["previews"].get(payload.get("action"))
                if args is None:
                    raise ValueError("没有待取消预览")
                result = review.cancel(args.state)
                del record["previews"][payload["action"]]
                return result
            raise ValueError("入口未注册")


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass  # Do not log upload data, request tokens or account information.

    def trusted_host(self):
        return self.headers.get("Host") == self.server.expected_host

    def send(self, status, value, kind="application/json; charset=utf-8", download=False):
        data = value if isinstance(value, bytes) else json.dumps(value, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Content-Security-Policy", "default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' blob:; media-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
        if download:
            filename = "mirror-result.mp4" if kind == "video/mp4" else ("mirror-first.png" if kind == "image/png" else "mirror-first.jpg")
            self.send_header("Content-Disposition", 'attachment; filename="' + filename + '"')
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if not self.trusted_host():
            return self.send(403, {"error": "非法访问来源"})
        from urllib.parse import urlsplit
        uri = urlsplit(self.path)
        if uri.path == "/":
            page = HTML.read_text(encoding="utf-8").replace("__SESSION_TOKEN__", self.server.token)
            return self.send(200, page.encode("utf-8"), "text/html; charset=utf-8")
        if uri.path == "/api/capabilities":
            return self.send(200, studio.CAPABILITIES)
        parts = uri.path.split("/")
        if len(parts) == 4 and parts[1] == "media" and parts[3] in ("first", "video"):
            try:
                record = self.server.bridge.record(parts[2])
                path = record["assets"][parts[3]]
                data = path.read_bytes()
                kind = "video/mp4" if parts[3] == "video" else ("image/png" if data.startswith(b"\x89PNG") else "image/jpeg")
                return self.send(200, data, kind, uri.query == "download=1")
            except (ValueError, KeyError, OSError):
                return self.send(404, {"error": "成果未就绪"})
        self.send(404, {"error": "页面不存在"})

    def do_POST(self):
        if (not self.trusted_host() or self.headers.get("Origin") != self.server.origin
                or not secrets.compare_digest(self.headers.get("X-Mirror-Token", ""), self.server.token)):
            return self.send(403, {"error": "访问校验失败，请从本地页面操作"})
        try:
            if self.headers.get("Content-Type", "").split(";")[0] != "application/json":
                raise ValueError("仅接受 JSON 请求")
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= MAX_BODY:
                raise ValueError("请求大小无效")
            payload = json.loads(self.rfile.read(size))
            if not isinstance(payload, dict):
                raise ValueError("请求须为对象")
            result = self.server.bridge.dispatch(self.path, payload)
            self.send(200, result)
        except (ValueError, KeyError, OSError) as exc:
            self.send(400, {"error": str(exc)})


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--workdir", required=True, help="独立任务与下载目录；不包含密钥")
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--open", action="store_true", help="启动后打开本地页面")
    args = parser.parse_args()
    server = ThreadingHTTPServer(("127.0.0.1", args.port), Handler)
    server.bridge = Bridge(args.workdir)
    server.token = secrets.token_hex(32)
    server.expected_host = "127.0.0.1:" + str(server.server_port)
    server.origin = "http://" + server.expected_host
    print("本地页面：" + server.origin, flush=True)
    print("刷新页面会丢失页面会话；原任务记录保留，可用 studio.py collect 查询。", flush=True)
    if args.open:
        webbrowser.open(server.origin)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
