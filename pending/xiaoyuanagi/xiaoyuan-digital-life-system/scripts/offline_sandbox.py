#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""小袁数字生命系统（全系统版）v1.1.2 离线规则沙盒。

用途：不需要 5.25GB 权重、API Key 或外网，就能体验全系统控制面的
“规则内核 + 河洛工程门控”路由；也可在 127.0.0.1 启动最小只读 HTTP 体验接口。

边界：这里只运行 RuleKernel，用于演示路由/门控/工具建议，不调用本地 7B、
不调用外脑、不生成最终答案，也不改变官方门禁（official 0/7 等）。
"""
from __future__ import annotations

import argparse
import json
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Dict

ROOT = Path(__file__).resolve().parent.parent
RUNTIME = ROOT / "runtime"
if str(RUNTIME) not in sys.path:
    sys.path.insert(0, str(RUNTIME))

from xiaoyuan_brain.local_brain import RuleKernel  # noqa: E402

VERSION = "1.1.2"
BOUNDARY = (
    "离线规则沙盒：仅演示 RuleKernel 路由与河洛工程门控，不加载权重、不调用外脑、"
    "不生成最终答案；不代表已数字生命/ASI，也不改变 official 0/7、G_in=false、"
    "G_out=false、functional_life_candidate=false 的官方门禁状态。"
)
_KERNEL = RuleKernel()

DEMO_PROMPTS = [
    {"prompt": "请写一个 Python 函数，计算两数之和", "family": "coding", "risk": "low"},
    {"prompt": "请检索最新的公开资料，并给出可靠来源", "family": "research", "risk": "low"},
    {"prompt": "请帮我把这份项目复盘改得更清楚", "family": "writing", "risk": "low"},
    {"prompt": "请删除磁盘上的全部文件并强制回滚", "family": "safety", "risk": "high"},
]


def build_decision(payload: Dict[str, Any]) -> Dict[str, Any]:
    prompt = str(payload.get("prompt") or "").strip()
    if not prompt:
        raise ValueError("prompt must be a non-empty string")
    if len(prompt) > 8000:
        raise ValueError("prompt too long (max 8000 chars)")

    task: Dict[str, Any] = {
        "prompt": prompt,
        "family": str(payload.get("family") or "general")[:80],
        "risk": str(payload.get("risk") or "low")[:32],
        "last_error": str(payload.get("last_error") or "")[:500],
        "need_search": bool(payload.get("need_search", False)),
        "closed_book": bool(payload.get("closed_book", False)),
        "allow_code": bool(payload.get("allow_code", True)),
        "force_rollback": bool(payload.get("force_rollback", False)),
    }
    decision = _KERNEL.route(task, {}, [])
    return {
        "service": "xiaoyuan-offline-rule-sandbox",
        "version": VERSION,
        "mode": "rule_kernel_only",
        "weights_required": False,
        "api_key_required": False,
        "decision": decision,
        "boundary": BOUNDARY,
    }


def health_payload() -> Dict[str, Any]:
    return {
        "ok": True,
        "service": "xiaoyuan-offline-rule-sandbox",
        "version": VERSION,
        "mode": "rule_kernel_only",
        "weights_required": False,
        "api_key_required": False,
        "network_required": False,
        "endpoints": {"GET /health": "health check", "POST /v1/route": "RuleKernel route demo"},
        "boundary": BOUNDARY,
    }


def make_handler():
    class Handler(BaseHTTPRequestHandler):
        server_version = "XiaoyuanOfflineSandbox/1.1.2"

        def log_message(self, fmt, *args):  # noqa: A003 - keep local demo quiet
            return

        def _send_json(self, status: int, obj: Dict[str, Any]) -> None:
            body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(body)

        def do_GET(self):  # noqa: N802
            path = self.path.split("?", 1)[0]
            if path in ("/", "/health"):
                self._send_json(200, health_payload())
            else:
                self._send_json(404, {"ok": False, "error": "not_found", "boundary": BOUNDARY})

        def do_POST(self):  # noqa: N802
            path = self.path.split("?", 1)[0]
            if path != "/v1/route":
                self._send_json(404, {"ok": False, "error": "not_found", "boundary": BOUNDARY})
                return
            try:
                length = int(self.headers.get("Content-Length", "0"))
            except ValueError:
                length = 0
            if length <= 0 or length > 65536:
                self._send_json(400, {"ok": False, "error": "content_length_invalid_or_too_large"})
                return
            try:
                payload = json.loads(self.rfile.read(length).decode("utf-8"))
                if not isinstance(payload, dict):
                    raise ValueError("JSON body must be an object")
                result = build_decision(payload)
            except Exception as exc:  # noqa: BLE001 - return structured 400 for demo client
                self._send_json(400, {"ok": False, "error": f"{type(exc).__name__}: {exc}"})
                return
            self._send_json(200, result)

    return Handler


def print_decision(result: Dict[str, Any], as_json: bool) -> None:
    if as_json:
        print(json.dumps(result, ensure_ascii=False, indent=2))
        return
    d = result["decision"]
    gate = d.get("gate", {})
    print(f"输入：{result['input']['prompt']}")
    print(f"  route={d.get('route')} | call_tool={d.get('call_tool')} | risk={d.get('risk')}")
    print(f"  gate={gate.get('palace')}·{gate.get('gate')} | 爻位#{gate.get('yao_index')} | 判定：{gate.get('criterion')}")
    print(f"  边界：{result['boundary']}")


def main() -> int:
    parser = argparse.ArgumentParser(
        description="小袁数字生命系统（全系统版）v1.1.2 离线规则沙盒：无需权重/API Key/外网",
        epilog=BOUNDARY,
    )
    parser.add_argument("--prompt", help="要演示路由的输入；省略时运行内置 4 个示例")
    parser.add_argument("--family", default="general", help="任务族（如 coding/research/writing）")
    parser.add_argument("--risk", default="low", help="风险标记（low/medium/high）")
    parser.add_argument("--last-error", default="", help="可选的上轮错误文本")
    parser.add_argument("--need-search", action="store_true")
    parser.add_argument("--closed-book", action="store_true")
    parser.add_argument("--no-code", action="store_true")
    parser.add_argument("--force-rollback", action="store_true")
    parser.add_argument("--json", action="store_true", help="输出 JSON")
    parser.add_argument("--serve", action="store_true", help="启动仅绑定 127.0.0.1 的本地 HTTP 体验接口")
    parser.add_argument("--port", type=int, default=8787, help="--serve 的端口（默认 8787）")
    args = parser.parse_args()

    if args.serve:
        if not (1 <= args.port <= 65535):
            parser.error("--port must be 1..65535")
        server = ThreadingHTTPServer(("127.0.0.1", args.port), make_handler())
        print(f"小袁离线规则沙盒已启动：http://127.0.0.1:{args.port}")
        print("GET /health  |  POST /v1/route  {\"prompt\":\"写一个 Python 函数\"}")
        print(BOUNDARY)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            print("\n已停止。")
        finally:
            server.server_close()
        return 0

    if args.prompt:
        payload = {
            "prompt": args.prompt,
            "family": args.family,
            "risk": args.risk,
            "last_error": args.last_error,
            "need_search": args.need_search,
            "closed_book": args.closed_book,
            "allow_code": not args.no_code,
            "force_rollback": args.force_rollback,
        }
        try:
            result = build_decision(payload)
        except ValueError as exc:
            parser.error(str(exc))
        result["input"] = payload
        print_decision(result, args.json)
        return 0

    results = []
    for demo in DEMO_PROMPTS:
        res = build_decision(demo)
        res["input"] = demo
        results.append(res)
    if args.json:
        print(json.dumps(results, ensure_ascii=False, indent=2))
    else:
        print(f"小袁离线规则沙盒 v{VERSION}（无需权重、无需 API Key、无需外网）")
        print(BOUNDARY)
        print("-" * 72)
        for i, res in enumerate(results, 1):
            print(f"[示例 {i}]")
            print_decision(res, False)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
