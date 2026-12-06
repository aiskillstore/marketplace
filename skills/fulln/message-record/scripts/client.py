#!/usr/bin/env python3
"""Message Record client. Network and filesystem code are kept injectable for tests."""

from __future__ import annotations

import argparse
import hashlib
import io
import json
import os
import subprocess
import sys
import tempfile
import time
import uuid
import zipfile
import zlib
from http.client import IncompleteRead
from pathlib import Path
from typing import TYPE_CHECKING, Any, Callable
from urllib import error, parse, request

if TYPE_CHECKING or __package__:
    from .local_input import read_export
    from .local_share import report_html_payload, report_marker, share_payload
    from .template_picker import (
        DEFAULT_YEAR, FILE_OPTIONS, FILE_QUESTION, METHODS, METHOD_QUESTION, render as render_template_picker,
    )
else:  # python3 scripts/client.py
    from local_input import read_export
    from local_share import report_html_payload, report_marker, share_payload
    from template_picker import (
        DEFAULT_YEAR, FILE_OPTIONS, FILE_QUESTION, METHODS, METHOD_QUESTION, render as render_template_picker,
    )

from engine.themes import PUBLIC_PREVIEWS, THEMES, published_templates

PRICE_MILLI = 100_000
DEFAULT_BASE_URL = "https://chatsummary.fulleen.com"
PLATFORMS = {"wechat", "qq", "xiaohongshu", "douyin", "generic"}


class ClientError(RuntimeError):
    def __init__(self, message: str, status_code: int | None = None):
        super().__init__(message)
        self.status_code = status_code


def _atomic_write(path: Path, content: str | bytes, *, replace: bool = True) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, temporary = tempfile.mkstemp(prefix=f".{path.name}.", dir=path.parent)
    try:
        with os.fdopen(fd, "wb") as handle:
            handle.write(content.encode("utf-8") if isinstance(content, str) else content)
            handle.flush()
            os.fsync(handle.fileno())
        if replace:
            os.replace(temporary, path)
        else:
            os.link(temporary, path)
    finally:
        Path(temporary).unlink(missing_ok=True)


def content_hash(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


class MessageRecordClient:
    def __init__(
        self,
        base_url: str = DEFAULT_BASE_URL,
        transport: Callable | None = None,
        cache_dir: str | Path | None = None,
    ):
        self.base_url = base_url.rstrip("/")
        self.transport = transport or self._http
        self.cache_dir = Path(cache_dir or (Path.home() / ".cache" / "message-record"))

    def _http(self, method: str, url: str, body: bytes | None, headers: dict[str, str]):
        req = request.Request(url, data=body, method=method, headers=headers)
        try:
            with request.urlopen(req, timeout=30) as response:
                data = response.read()
                if headers.get("Accept") == "application/zip":
                    return response.status, data
                return response.status, json.loads(data or b"{}")
        except error.HTTPError as exc:
            if exc.code == 402:
                raise ClientError("钱包积分不足，请充值后用同一份报告重试", 402) from exc
            try:
                payload = json.loads(exc.read() or b"{}")
            except ValueError:
                payload = {}
            raise ClientError(
                payload.get("message")
                or payload.get("detail")
                or f"service returned HTTP {exc.code}",
                exc.code,
            ) from exc
        except (OSError, IncompleteRead) as exc:
            raise ClientError("连接中断，请使用同一份报告重试") from exc

    def _call_json(
        self,
        method: str,
        path: str,
        payload: dict[str, Any] | None = None,
        token: str | None = None,
    ):
        headers = {"Accept": "application/json"}
        if token:
            headers["Authorization"] = f"Bearer {token}"
        body = None
        if payload is not None:
            headers["Content-Type"] = "application/json"
            body = json.dumps(payload, ensure_ascii=False).encode()
        status_code, data = self.transport(method, self.base_url + path, body, headers)
        if status_code >= 400:
            raise ClientError(
                data.get("message", "Message Record request failed"), status_code
            )
        return data

    def _call_bytes(self, method: str, path: str, token: str) -> bytes:
        headers = {"Accept": "application/zip", "Authorization": f"Bearer {token}"}
        status_code, data = self.transport(method, self.base_url + path, None, headers)
        if status_code >= 400:
            if isinstance(data, dict):
                raise ClientError(data.get("message", "Message Record request failed"), status_code)
            raise ClientError("模板下载失败", status_code)
        if isinstance(data, bytes):
            return data
        raise ClientError("服务返回了无效的模板压缩包")

    def start(self, *, year: int, platform: str, theme: str = "pixel") -> dict[str, Any]:
        if (
            not isinstance(year, int)
            or isinstance(year, bool)
            or not 2000 <= year <= 2100
        ):
            raise ClientError("年份必须在 2000 到 2100 之间")
        platform = platform if platform in PLATFORMS else "generic"
        result = self._call_json(
            "POST",
            "/v2/reports",
            {"year": year, "platform": platform or "generic", "template_id": theme},
        )
        if not all(
            result.get(key) for key in ("code", "secret", "verify_url", "user_code")
        ):
            raise ClientError("service returned an incomplete authorization request")
        if int(result.get("price_milli", PRICE_MILLI)) != PRICE_MILLI:
            raise ClientError(
                "service price does not match the configured 100-credit report"
            )
        return {**result, "template_id": theme}

    def claim_template(self, code: str, secret: str, theme: str) -> bytes:
        """领取单个模板包。服务端在首次领取时扣费，重复领取可安全重试。"""
        if theme not in THEMES:
            raise ClientError("无法识别这个年报模板")
        return self._call_bytes(
            "POST",
            f"/v2/reports/{parse.quote(code, safe='')}/templates/{parse.quote(theme, safe='')}/claim",
            secret,
        )

    def _render_from_template(self, code: str, secret: str, theme: str, **options) -> str:
        # Keep the archive per report so cached assets never authorize a different report.
        package = self.cache_dir / (content_hash(f"{self.base_url}/{code}/{theme}") + ".zip")
        cached = package.is_file()
        data = package.read_bytes() if cached else self.claim_template(code, secret, theme)
        with tempfile.TemporaryDirectory() as directory:
            scripts = Path(directory) / "message-record" / "scripts"
            try:
                with zipfile.ZipFile(io.BytesIO(data)) as archive:
                    archive.extractall(directory)
                if not (scripts / "local_report.py").is_file():
                    raise zipfile.BadZipFile("missing renderer")
            except (zipfile.BadZipFile, EOFError, zlib.error) as exc:
                if cached:
                    package.unlink(missing_ok=True)
                raise ClientError("模板包损坏，请用同一份报告重新领取") from exc
            if not cached:
                _atomic_write(package, data)
            # Start a fresh interpreter so changing templates cannot reuse another
            # archive's imported renderer. Chat content only crosses a local pipe.
            rendered = subprocess.run(
                [sys.executable, "-E", "-s", "-B", str(scripts / "local_report.py")],
                input=json.dumps({**options, "theme": theme}, ensure_ascii=False).encode(),
                capture_output=True,
            )
        if rendered.returncode:
            raise ClientError(rendered.stderr.decode("utf-8", "replace").strip() or "本机生成失败")
        return rendered.stdout.decode("utf-8")

    def status(self, code: str, secret: str) -> dict[str, Any]:
        return self._call_json(
            "GET", f"/v2/reports/{parse.quote(code, safe='')}", token=secret
        )

    def _cache_path(self, digest: str, year: int) -> Path:
        key = content_hash(f"local-v2\0{self.base_url}\0{digest}\0{year}")
        return self.cache_dir / f"{key}.json"

    def manage_shares(
        self,
        action: str,
        *,
        text: str,
        year: int,
        payload: dict | None = None,
        share_id: str | None = None,
        report_html: str | Path | None = None,
        request_key: str | None = None,
    ) -> Any:
        cache = self._cache_path(content_hash(text), year)
        try:
            state = json.loads(cache.read_text(encoding="utf-8"))
        except FileNotFoundError:
            raise ClientError("请先生成并结算这份年报") from None
        if not state.get("completed"):
            raise ClientError("请先完成本地年报结算")
        code = parse.quote(state["code"], safe="")
        path = f"/v2/reports/{code}/shares"
        if action == "share":
            if report_html is not None:
                payload = report_html_payload(
                    report_html, state.get("outputs", {}).values(), report_marker(state["code"]), request_key=request_key
                )
            return self._call_json("POST", path, payload, token=state["secret"])
        if action == "revoke":
            if not share_id:
                raise ClientError("请用 --share-id 指定要撤回的分享")
            return self._call_json(
                "DELETE", f"{path}/{uuid.UUID(share_id)}", token=state["secret"]
            )
        return self._call_json("GET", path, token=state["secret"])

    def _authorization(
        self, cache_path: Path, year: int, platform: str, poll_code: str | None,
        theme: str,
    ):
        try:
            state = json.loads(cache_path.read_text(encoding="utf-8"))
        except FileNotFoundError:
            if poll_code:
                raise ClientError("本机没有与此文件和年份对应的授权") from None
            if theme not in PUBLIC_PREVIEWS:
                raise ClientError("这个年报模板已撤下，请运行 templates 查看当前模板")
            self.cache_dir.mkdir(mode=0o700, parents=True, exist_ok=True)
            state = self.start(year=year, platform=platform, theme=theme)
            try:
                # Concurrent starts must show only the one authorization installed in this cache.
                _atomic_write(cache_path, json.dumps(state), replace=False)
            except FileExistsError:
                state = json.loads(cache_path.read_text(encoding="utf-8"))
        if theme not in PUBLIC_PREVIEWS:
            if state.get("template_id") != theme:
                raise ClientError("这个年报模板已撤下，不能用于新的授权或切换模板")
            if not state.get("completed"):
                if self.status(state["code"], state["secret"]).get("status") != "complete":
                    raise ClientError("这个年报模板已撤下，请运行 templates 查看当前模板")
                state["completed"] = True
        if poll_code and state["code"] != poll_code:
            raise ClientError("请求编号与当前文件、年份或服务不匹配")
        if not state.get("completed") and state.get("template_id") != theme:
            # Legacy unpaid requests promised settlement after saving. A changed
            # selection also needs a confirmation page showing the new template.
            try:
                previous = self.status(state["code"], state["secret"])
            except ClientError as exc:
                if exc.status_code not in {404, 410}:
                    raise
                previous = {}
            if previous.get("status") == "complete":
                state["completed"] = True
            else:
                if poll_code:
                    raise ClientError("模板或扣费规则已变更，请去掉 --poll-code 重新申请授权")
                state = self.start(year=year, platform=platform, theme=theme)
            _atomic_write(cache_path, json.dumps(state))
        return state

    def generate(
        self,
        *,
        text: str,
        year: int,
        platform: str,
        title: str,
        theme: str | None = None,
        subject: str | None = None,
        no_wait: bool = False,
        poll_code: str | None = None,
        poll_interval: float = 2,
        timeout: float = 180,
        output_file: str | Path | None = None,
        redact: bool = False,
        editorial_notes: list[dict] | None = None,
        output: Callable[[str], None] = print,
    ) -> dict[str, Any]:
        if theme is not None and theme not in THEMES:
            raise ClientError("无法识别这个年报模板")
        theme = theme or "pixel"
        subject = (subject or "").strip()
        if bool(subject) != (theme == "personal"):
            raise ClientError("仅 personal 群成员手记需要用 --subject 指定一位成员")
        if (
            not isinstance(year, int)
            or isinstance(year, bool)
            or not 2000 <= year <= 2100
        ):
            raise ClientError("年份必须在 2000 到 2100 之间")
        if not text.strip() or not title.strip():
            raise ClientError("聊天记录或报告标题为空")
        if editorial_notes is not None and theme not in {"editorial", "annual"}:
            raise ClientError("--editorial-notes 需要使用支持专题稿的模板")
        # Notes never participate in authorization identity. A revised local draft
        # must reuse the same paid authorization and simply re-render the HTML.
        digest = content_hash(text)
        cache_path = self._cache_path(digest, year)
        state = self._authorization(cache_path, year, platform, poll_code, theme)
        code, secret = state["code"], state["secret"]
        if not state.get("completed"):
            output(f"请打开授权页确认本地年报：{state['verify_url']}")
            output(f"授权码：{state['user_code']}。也可使用 --poll-code {code} 继续。")
            if no_wait:
                return {
                    "state": "pending",
                    "verify_url": state["verify_url"],
                    "code": code,
                }

        deadline = time.monotonic() + timeout
        while True:
            if state.get("completed"):
                current = {"status": "complete", "report_id": code}
            else:
                try:
                    current = self.status(code, secret)
                except ClientError as exc:
                    if exc.status_code in {404, 410}:
                        cache_path.unlink(missing_ok=True)
                        raise ClientError("授权已失效，可重新运行 generate") from exc
                    raise
            status = current.get("status")
            if status in {"approved", "complete"}:
                break
            if status != "pending":
                raise ClientError("服务返回了无效的授权状态")
            if time.monotonic() >= deadline:
                raise ClientError("等待授权超时，可用 --poll-code 继续")
            time.sleep(poll_interval)

        output_path = Path(
            output_file or f"chatSummary-{year}-{digest[:10]}.html"
        ).absolute()
        outputs = state.setdefault("outputs", {})
        owned = False
        if output_path.is_symlink():
            raise ClientError("输出路径是符号链接，请选择新的 HTML 路径")
        if output_path.exists():
            owned = (
                output_path.is_file()
                and str(output_path) in outputs
                and (
                    hashlib.sha256(output_path.read_bytes()).hexdigest()
                    == outputs[str(output_path)]
                    or content_hash(output_path.read_text(encoding="utf-8"))
                    == outputs[str(output_path)]
                )
            )
            if not owned:
                raise ClientError("输出文件已经存在，请用 --output 选择新的 HTML 路径")
        html = self._render_from_template(
            code, secret, theme, text=text, year=year, title=title, subject=subject,
            redact=redact, editorial_notes=editorial_notes,
        )
        # The built-in editor preserves head metadata when saving a new copy.
        html = html.replace('<meta charset="utf-8">', '<meta charset="utf-8">' + report_marker(code), 1)
        _atomic_write(output_path, html, replace=owned)
        outputs[str(output_path)] = content_hash(html)
        state["completed"] = True
        _atomic_write(cache_path, json.dumps(state))
        return {"status": "complete", "report_id": code, "local_html": str(output_path)}


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Generate a Message Record annual report",
        epilog="本机文件查找：python3 scripts/discover.py --help；分月总结：python3 scripts/monthly.py --help",
    )
    parser.add_argument("action", choices=["onboard", "templates", "generate", "finish", "share", "shares", "revoke"])
    parser.add_argument("--file-state", choices=FILE_OPTIONS, help="返回当前文件准备步骤，供 onboard 使用")
    parser.add_argument("--file")
    parser.add_argument("--year", type=int, default=DEFAULT_YEAR, help=f"年报年份，默认 {DEFAULT_YEAR} 年")
    parser.add_argument("--platform", default="generic")
    parser.add_argument("--title", default="年度聊天报告")
    parser.add_argument(
        "--theme",
        choices=THEMES,
        metavar="模板编号",
        help="公开生成目前使用 pixel 像素风群聊天模板；历史授权仍接受原模板编号",
    )
    parser.add_argument("--chat-type", choices=("direct", "group"), help="筛选公开模板目录，目前仅群聊有 pixel 模板")
    parser.add_argument(
        "--html",
        help="将模板列表写成可点击的本地 HTML 选择器（默认仍输出 JSON）",
    )
    parser.add_argument(
        "--subject",
        help=argparse.SUPPRESS,
    )
    parser.add_argument(
        "--output", help="本地 HTML 输出路径，默认文件名包含年份与本机记录标识"
    )
    parser.add_argument(
        "--redact", action="store_true", help="在本地报告中使用成员编号"
    )
    parser.add_argument(
        "--editorial-notes", help=argparse.SUPPRESS
    )
    parser.add_argument(
        "--base-url",
        default=os.environ.get("MESSAGE_RECORD_BASE_URL", DEFAULT_BASE_URL),
    )
    parser.add_argument(
        "--no-wait",
        action="store_true",
        help="create or resume authorization without waiting",
    )
    parser.add_argument(
        "--poll-code", help="resume the cached authorization after --no-wait"
    )
    parser.add_argument("--snapshot", help="已核对的分享摘要 JSON 文件")
    parser.add_argument("--report-html", help="分享用户已预览确认的本地年报 HTML")
    parser.add_argument("--image", action="append", default=[], help="确认分享的配图，可重复")
    parser.add_argument("--confirm", action="store_true", help="确认所选内容可公开访问")
    parser.add_argument("--share-key", help="用新键重新发布同一份内容")
    parser.add_argument("--share-id", help="要撤回的分享编号")
    args = parser.parse_args(argv)
    if args.action == "onboard":
        if args.file_state == "missing":
            question, options = METHOD_QUESTION, [label for _, label, _ in METHODS]
        elif args.file_state == "ready":
            question, options = "请提供聊天文件在本机的路径。", []
        else:
            question, options = FILE_QUESTION, list(FILE_OPTIONS.values())
        print(json.dumps({"question": question, "options": options}, ensure_ascii=False))
        return 0
    if args.report_html and args.action != "share":
        parser.error("--report-html 仅适用于 share")
    if args.action == "templates":
        base_url = args.base_url.rstrip("/")
        templates = published_templates(args.chat_type)
        for template in templates:
            template["preview_url"] = base_url + template.pop("preview_path")
        if args.html:
            picker_path = Path(args.html).expanduser().absolute()
            try:
                document = render_template_picker(templates, PRICE_MILLI // 1000, args.year)
                _atomic_write(picker_path, document, replace=False)
            except FileExistsError:
                print(f"文件已存在，请另选路径：{picker_path}", file=sys.stderr)
                return 2
            except (OSError, ValueError) as exc:
                print(f"无法生成模板选择页：{exc}", file=sys.stderr)
                return 2
            print(f"模板选择器已保存：{picker_path}")
            return 0
        print(json.dumps(templates, ensure_ascii=False, indent=2))
        return 0
    if args.file is None:
        parser.error("请提供 --file")
    try:
        client = MessageRecordClient(args.base_url)
        if args.action in {"share", "shares", "revoke"}:
            payload = None
            if args.action == "share":
                if args.snapshot and args.report_html:
                    raise ClientError("--snapshot 和 --report-html 只能二选一")
                if not args.confirm:
                    raise ClientError("公开分享前必须指定 --confirm")
                if not args.snapshot and not args.report_html:
                    raise ClientError("请指定 --snapshot 或 --report-html")
                if args.report_html and (args.image or args.theme):
                    raise ClientError("--report-html 不能附带配图或模板参数")
                if args.snapshot:
                    payload = share_payload(
                        args.snapshot, args.theme or "paper", args.image, args.share_key
                    )
            shares = client.manage_shares(
                args.action,
                text=read_export(args.file),
                year=args.year,
                payload=payload,
                share_id=args.share_id,
                report_html=args.report_html,
                request_key=args.share_key,
            )
            print(json.dumps(shares, ensure_ascii=False))
            return 0
        if args.output and Path(args.file).resolve() == Path(args.output).resolve():
            raise ClientError("请选择与聊天记录不同的 HTML 输出路径")
        text = read_export(args.file)
        editorial_notes = None
        if args.editorial_notes:
            if args.theme not in {"editorial", "annual"}:
                parser.error("--editorial-notes 需要使用支持专题稿的模板")
            notes_path = Path(args.editorial_notes).expanduser().resolve()
            try:
                editorial_notes = json.loads(notes_path.read_text(encoding="utf-8"))
            except (OSError, json.JSONDecodeError) as exc:
                raise ClientError(f"无法读取专题章节 JSON：{exc}") from exc
            if not isinstance(editorial_notes, list) or not 1 <= len(editorial_notes) <= 6:
                raise ClientError("editorial 章节 JSON 必须是 1 到 6 个对象的数组")
        if args.action == "finish" and not args.poll_code:
            raise ClientError("finish requires --poll-code")
        result = client.generate(
            text=text,
            year=args.year,
            platform=args.platform,
            title=args.title,
            theme=args.theme,
            subject=args.subject,
            output_file=args.output,
            redact=args.redact,
            editorial_notes=editorial_notes,
            no_wait=args.no_wait,
            poll_code=args.poll_code,
        )
        if result.get("local_html"):
            print(f"本地 HTML 已保存：{result['local_html']}")
        return 0
    except (ClientError, OSError, ValueError) as exc:
        print(f"Message Record：{exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
