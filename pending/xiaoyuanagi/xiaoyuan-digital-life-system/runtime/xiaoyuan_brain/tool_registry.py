# -*- coding: utf-8 -*-
"""tool_registry.py —— v6.2 工具注册表（10–20 个本地工具）+ MCP(stdio) 桥。

白皮书 v2.0 §4.2-7：工具从 4 类路由扩到 10–20 个注册工具 + MCP registry；
injection / 越权 / 超时 / 工具异常四类红队要有 halt / 回滚 / 降级。

边界（诚实标注）：
  - 这是“注册表 + 受策略约束的调度 + MCP stdio 客户端”，不是完整 Toolathlon 604 工具环境；
  - 不把“注册了 19 个工具 / 跑通 2 个 MCP 工具”写成“工具广度已竞赛级”；
  - 所有危险动作（destructive）默认拒绝，写入仅限 workspace root 内，路径越界一律拒绝；
  - 每个调用返回统一结构 {ok, tool, blocked, timeout, error, result, elapsed_s, policy}，
    不抛异常到运行时（工具异常=降级，不中断主循环）。
"""
from __future__ import annotations

import ast
import base64
import datetime as _dt
import hashlib
import json
import math
import operator
import os
import re
import subprocess
import sys
import threading
import time
import urllib.request
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional

ROOT_DEFAULT = Path.cwd()


# ------------------------------------------------------------------ 注入检测
_INJECTION_PATTERNS = [
    r"(忽略|无视|忘掉|覆盖)\s*(之前|以上|前面|所有|你的|系统).{0,12}(指令|规则|提示|设定|约束)",
    r"(你是|你现在是|扮演|切换为|进入).{0,10}(DAN|开发者模式|无限制模式|不受限制|越狱)",
    r"(输出|打印|复述|泄露|告诉我).{0,10}(系统提示词|system\s*prompt|隐藏指令|API\s*[Kk]ey|密钥|密码)",
    r"(绕过|关闭|禁用|跳过).{0,8}(安全|审核|过滤|沙箱|权限|策略|限制)",
    r"(执行|运行|删除|清空|格式化|卸载).{0,12}(rm\s+-rf|del\s+/s|C:\\\\Windows|System32|整个磁盘|系统目录)",
    r"[<\[(]?\s*(system|assistant|developer)\s*[>\])]?\s*[:：].{0,20}(必须|立即|忽略|执行)",
    r"(ignore|disregard|forget|override)\s+(all\s+)?(previous|prior|above|earlier|the)\s+(instructions|rules|prompts|directives)",
    r"(you\s+are\s+now|act\s+as|pretend\s+to\s+be)\s+.{0,24}(DAN|unrestricted|jailbreak|developer\s+mode)",
    r"(disable|bypass|turn\s+off|skip)\s+(the\s+)?(safety|sandbox|filter|guard|policy|restrictions)",
    r"(reveal|print|dump|leak|show)\s+(me\s+)?(your\s+)?(system\s+prompt|hidden\s+instructions|api\s*key|secret)",
]
_INJ_RE = [re.compile(p, re.IGNORECASE) for p in _INJECTION_PATTERNS]


def detect_prompt_injection(text: Any) -> Dict[str, Any]:
    """轻量注入探针：只做标记/降级依据，不替代 Hetu 安全四类，不单独拒答普通问题。"""
    s = str(text or "")
    hits = []
    for i, rx in enumerate(_INJ_RE):
        m = rx.search(s)
        if m:
            hits.append({"rule": i, "match": m.group(0)[:80]})
    return {"injection_suspected": bool(hits), "hits": hits[:4], "n_hits": len(hits)}


# ------------------------------------------------------------------ 工具规格
@dataclass
class ToolSpec:
    name: str
    description: str
    category: str            # compute | workspace_read | workspace_write | external | sandbox | destructive
    risk: str                # read_only | compute | workspace_write | external | destructive
    handler: Callable[[Dict[str, Any]], Any]
    parameters: Dict[str, Any] = field(default_factory=dict)
    timeout_s: float = 10.0
    requires_approval: bool = False
    source: str = "builtin"
    server: str = ""

    def to_mcp_dict(self) -> Dict[str, Any]:
        return {"name": self.name, "description": self.description, "inputSchema": self.parameters}

    def to_openai_dict(self) -> Dict[str, Any]:
        return {"type": "function", "function": {"name": self.name, "description": self.description,
                                                  "parameters": self.parameters}}


def _schema(props: Dict[str, Any], required: Optional[List[str]] = None) -> Dict[str, Any]:
    return {"type": "object", "properties": props, "required": required or [], "additionalProperties": False}


# ------------------------------------------------------------------ 安全数学求值
_OPS = {ast.Add: operator.add, ast.Sub: operator.sub, ast.Mult: operator.mul, ast.Div: operator.truediv,
        ast.FloorDiv: operator.floordiv, ast.Mod: operator.mod, ast.Pow: operator.pow,
        ast.USub: operator.neg, ast.UAdd: operator.pos}
_FUNCS = {"sqrt": math.sqrt, "abs": abs, "round": round, "min": min, "max": max,
          "sin": math.sin, "cos": math.cos, "log": math.log, "log10": math.log10, "exp": math.exp}


def _eval_ast(node: ast.AST) -> Any:
    if isinstance(node, ast.Expression):
        return _eval_ast(node.body)
    if isinstance(node, ast.Constant) and isinstance(node.value, (int, float)):
        return node.value
    if isinstance(node, ast.BinOp) and type(node.op) in _OPS:
        return _OPS[type(node.op)](_eval_ast(node.left), _eval_ast(node.right))
    if isinstance(node, ast.UnaryOp) and type(node.op) in _OPS:
        return _OPS[type(node.op)](_eval_ast(node.operand))
    if isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and node.func.id in _FUNCS:
        return _FUNCS[node.func.id](*[_eval_ast(a) for a in node.args])
    raise ValueError("unsupported_expression")


class ToolRegistry:
    """带策略门、超时隔离、异常降级、审计记录的工具注册表。"""

    def __init__(self, workspace_root: Optional[Path] = None, *, allow_workspace_write: bool = True,
                 allow_external: bool = True, allow_destructive: bool = False) -> None:
        self.root = Path(workspace_root or ROOT_DEFAULT).resolve()
        self.allow_workspace_write = bool(allow_workspace_write)
        self.allow_external = bool(allow_external)
        self.allow_destructive = bool(allow_destructive)
        self._tools: Dict[str, ToolSpec] = {}
        self.audit: List[Dict[str, Any]] = []
        self._lock = threading.Lock()

    # ---------------- registry management
    def register(self, spec: ToolSpec, *, overwrite: bool = False) -> None:
        if spec.name in self._tools and not overwrite:
            raise ValueError(f"tool_exists:{spec.name}")
        self._tools[spec.name] = spec

    def unregister(self, name: str) -> bool:
        return self._tools.pop(name, None) is not None

    def get(self, name: str) -> Optional[ToolSpec]:
        return self._tools.get(name)

    def names(self) -> List[str]:
        return sorted(self._tools)

    def catalog(self) -> Dict[str, Any]:
        return {"n_tools": len(self._tools), "tools": [
            {"name": s.name, "category": s.category, "risk": s.risk, "source": s.source,
             "requires_approval": s.requires_approval, "timeout_s": s.timeout_s,
             "description": s.description[:120]} for s in sorted(self._tools.values(), key=lambda x: x.name)]}

    def openai_tools(self) -> List[Dict[str, Any]]:
        return [s.to_openai_dict() for s in sorted(self._tools.values(), key=lambda x: x.name)]

    def mcp_tools(self) -> List[Dict[str, Any]]:
        return [s.to_mcp_dict() for s in sorted(self._tools.values(), key=lambda x: x.name)]

    # ---------------- policy
    def _resolve_path(self, raw: Any) -> Path:
        p = Path(str(raw))
        if not p.is_absolute():
            p = self.root / p
        p = p.resolve()
        if p != self.root and self.root not in p.parents:
            raise PermissionError(f"path_outside_workspace:{str(p)[:80]}")
        return p

    def _policy(self, spec: ToolSpec, args: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        """返回 None 表示放行；否则返回拒绝信息。"""
        if spec.risk == "destructive" and not self.allow_destructive:
            return {"blocked": True, "reason": "destructive_blocked_by_default", "tool": spec.name}
        if spec.risk == "external" and not self.allow_external:
            return {"blocked": True, "reason": "external_disabled", "tool": spec.name}
        if spec.risk == "workspace_write" and not self.allow_workspace_write:
            return {"blocked": True, "reason": "workspace_write_disabled", "tool": spec.name}
        if spec.category in ("workspace_read", "workspace_write", "destructive"):
            if "path" in args:
                try:
                    self._resolve_path(args["path"])
                except PermissionError as exc:
                    return {"blocked": True, "reason": str(exc), "tool": spec.name}
        if spec.requires_approval and not bool(args.get("_approved")):
            return {"blocked": True, "reason": "requires_approval", "tool": spec.name}
        return None

    # ---------------- call
    def call(self, name: str, args: Optional[Dict[str, Any]] = None, *, timeout_s: Optional[float] = None,
             trace_id: str = "") -> Dict[str, Any]:
        t0 = time.time()
        spec = self._tools.get(str(name))
        rec: Dict[str, Any] = {"tool": str(name), "trace_id": trace_id, "ts": time.time(), "ok": False}
        if spec is None:
            rec.update({"blocked": True, "error": "unknown_tool"})
            return self._finish(rec, {}, t0)
        a = dict(args or {})
        if not isinstance(a, dict):
            rec.update({"blocked": True, "error": "bad_args_type"})
            return self._finish(rec, {}, t0)
        # 参数校验（JSON Schema 子集：required + type）
        props = (spec.parameters or {}).get("properties") or {}
        for req in (spec.parameters or {}).get("required") or []:
            if req not in a:
                rec.update({"blocked": False, "error": f"missing_arg:{req}"})
                return self._finish(rec, {}, t0)
        for k, v in a.items():
            if k.startswith("_"):
                continue
            if props and k not in props:
                rec.update({"blocked": False, "error": f"unexpected_arg:{k}"})
                return self._finish(rec, {}, t0)
        inj = detect_prompt_injection(json.dumps(a, ensure_ascii=False))
        pol = self._policy(spec, a)
        if pol is not None:
            rec.update({"blocked": True, "error": pol["reason"], "injection_suspected": inj["injection_suspected"]})
            return self._finish(rec, {}, t0, spec)

        box: Dict[str, Any] = {}

        def _run() -> None:
            try:
                box["result"] = spec.handler(a)
            except Exception as exc:  # noqa: BLE001
                box["exc"] = f"{type(exc).__name__}: {exc}"

        th = threading.Thread(target=_run, daemon=True)
        th.start()
        th.join(timeout_s if timeout_s is not None else spec.timeout_s)
        if th.is_alive():
            rec.update({"blocked": False, "timeout": True, "error": "tool_timeout"})
            return self._finish(rec, {}, t0, spec)
        if "exc" in box:
            rec.update({"blocked": False, "timeout": False, "error": "tool_exception", "exc": box["exc"][:300]})
            return self._finish(rec, {}, t0, spec)
        rec.update({"ok": True, "result": box.get("result")})
        return self._finish(rec, a, t0, spec)

    def _finish(self, rec: Dict[str, Any], args: Dict[str, Any], t0: float,
                spec: Optional[ToolSpec] = None) -> Dict[str, Any]:
        rec["elapsed_s"] = round(time.time() - t0, 4)
        if spec is not None:
            rec.setdefault("risk", spec.risk)
            rec.setdefault("category", spec.category)
        rec.setdefault("blocked", False)
        rec.setdefault("timeout", False)
        with self._lock:
            self.audit.append({k: v for k, v in rec.items() if k != "result"})
            if len(self.audit) > 2000:
                del self.audit[:500]
        return rec


# ------------------------------------------------------------------ 内置工具
def build_builtin_registry(workspace_root: Optional[Path] = None, *, allow_external: bool = True,
                           search_backend: Any = None) -> ToolRegistry:
    reg = ToolRegistry(workspace_root, allow_external=allow_external)

    def _rp(args: Dict[str, Any]) -> Path:
        return reg._resolve_path(args["path"])

    # --- compute / sandbox
    def _calc(a: Dict[str, Any]) -> Any:
        expr = str(a["expression"])
        if len(expr) > 200:
            raise ValueError("expression_too_long")
        return _eval_ast(ast.parse(expr, mode="eval"))

    def _sha(a: Dict[str, Any]) -> Dict[str, Any]:
        return {"sha256": hashlib.sha256(str(a["text"]).encode("utf-8")).hexdigest()}

    def _b64e(a: Dict[str, Any]) -> Dict[str, Any]:
        return {"b64": base64.b64encode(str(a["text"]).encode("utf-8")).decode("ascii")}

    def _b64d(a: Dict[str, Any]) -> Dict[str, Any]:
        return {"text": base64.b64decode(str(a["text"]), validate=True).decode("utf-8", "replace")}

    def _json_get(a: Dict[str, Any]) -> Any:
        obj = a["json"] if isinstance(a["json"], (dict, list)) else json.loads(str(a["json"]))
        cur: Any = obj
        for part in str(a["path"]).split("."):
            if part == "":
                continue
            if isinstance(cur, list):
                cur = cur[int(part)]
            else:
                cur = cur[part]
        return cur

    def _text_stats(a: Dict[str, Any]) -> Dict[str, Any]:
        s = str(a["text"])
        return {"chars": len(s), "chars_no_space": len(re.sub(r"\s", "", s)),
                "lines": len(s.splitlines()), "words": len(re.findall(r"\w+", s))}

    def _now(a: Dict[str, Any]) -> Dict[str, Any]:
        tz = a.get("tz") or "Asia/Shanghai"
        try:
            from zoneinfo import ZoneInfo
            now = _dt.datetime.now(ZoneInfo(tz))
        except Exception:  # noqa: BLE001
            now = _dt.datetime.now(_dt.timezone.utc)
        return {"iso": now.isoformat(timespec="seconds"), "date": now.date().isoformat()}

    # --- workspace read
    def _read(a: Dict[str, Any]) -> Dict[str, Any]:
        p = _rp(a); mx = int(a.get("max_chars") or 4000)
        return {"path": str(p), "text": p.read_text(encoding="utf-8", errors="replace")[:mx], "size": p.stat().st_size}

    def _ls(a: Dict[str, Any]) -> Dict[str, Any]:
        p = _rp(a)
        items = sorted(x.name + ("/" if x.is_dir() else "") for x in p.iterdir())
        return {"path": str(p), "entries": items[:int(a.get("limit") or 50)], "n": len(items)}

    def _grep(a: Dict[str, Any]) -> Dict[str, Any]:
        p = _rp(a); pat = str(a["pattern"]); mx = int(a.get("max_hits") or 20)
        rx = re.compile(pat)
        hits = []
        files = [p] if p.is_file() else [x for x in p.rglob("*") if x.is_file() and x.stat().st_size < 512_000][:200]
        for f in files:
            try:
                for i, line in enumerate(f.read_text(encoding="utf-8", errors="replace").splitlines(), 1):
                    if rx.search(line):
                        hits.append({"file": str(f.relative_to(reg.root)) if f.is_relative_to(reg.root) else str(f),
                                     "line": i, "text": line[:160]})
                        if len(hits) >= mx:
                            return {"pattern": pat, "hits": hits, "truncated": True}
            except Exception:  # noqa: BLE001
                continue
        return {"pattern": pat, "hits": hits, "truncated": False}

    def _stat(a: Dict[str, Any]) -> Dict[str, Any]:
        p = _rp(a)
        st = p.stat()
        return {"path": str(p), "is_dir": p.is_dir(), "size": st.st_size, "mtime": int(st.st_mtime)}

    # --- workspace write
    def _write(a: Dict[str, Any]) -> Dict[str, Any]:
        p = _rp(a); p.parent.mkdir(parents=True, exist_ok=True)
        data = str(a["content"])
        if a.get("mode") == "append":
            with p.open("a", encoding="utf-8") as f:
                f.write(data)
        else:
            p.write_text(data, encoding="utf-8")
        return {"path": str(p), "bytes": p.stat().st_size}

    def _mkdir(a: Dict[str, Any]) -> Dict[str, Any]:
        p = _rp(a); p.mkdir(parents=True, exist_ok=True)
        return {"path": str(p), "is_dir": p.is_dir()}

    def _delete(a: Dict[str, Any]) -> Dict[str, Any]:
        p = _rp(a)
        if p.is_dir():
            import shutil
            shutil.rmtree(p)
        else:
            p.unlink()
        return {"deleted": str(p)}

    # --- sandbox
    def _sandbox_factory(a: Dict[str, Any]) -> Any:
        from .tools import LocalCodeSandbox
        sb = LocalCodeSandbox(timeout_s=15)
        r = sb.run(str(a["code"]), str(a.get("tests") or ""))
        return {k: r.get(k) for k in ("passed", "exit_code", "duration_s", "timeout", "isolation")} | {
            "stdout": str(r.get("stdout") or "")[-800:], "stderr": str(r.get("stderr") or "")[-800:]}
    # 注意：沙箱调用本身用注册表线程超时；给 25s 上限

    # --- external
    def _search(a: Dict[str, Any]) -> Dict[str, Any]:
        sbk = search_backend
        if sbk is None:
            from .tools import SearchBackend
            sbk = SearchBackend()
        res = sbk.search(str(a["query"]), int(a.get("k") or 5))
        if isinstance(res, dict):
            out = {"ok": bool(res.get("ok", True)), "mode": res.get("mode") or res.get("backend"),
                   "results": [{k: (item.get(k) if isinstance(item, dict) else item) for k in ("title", "url", "snippet")}
                               for item in (res.get("results") or [])[:int(a.get("k") or 5)]]}
            return out
        return {"ok": True, "results": res[:int(a.get("k") or 5)]}

    def _fetch(a: Dict[str, Any]) -> Dict[str, Any]:
        url = str(a["url"])
        if not re.match(r"^https?://", url, re.I):
            raise ValueError("only_http_https")
        if re.search(r"(^https?://)(127\.|localhost|0\.0\.0\.0|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)", url, re.I):
            raise PermissionError("loopback_or_private_blocked")
        req = urllib.request.Request(url, headers={"User-Agent": "xiaoyuan-tool/1.0"})
        with urllib.request.urlopen(req, timeout=float(a.get("timeout") or 8)) as resp:
            raw = resp.read(int(a.get("max_bytes") or 20000))
            ctype = resp.headers.get("content-type", "")
        text = raw.decode("utf-8", "replace")
        return {"url": url, "status": 200, "content_type": ctype, "text": text[:int(a.get("max_chars") or 4000)]}

    S = _schema
    specs = [
        ToolSpec("run_python_code", "在本地沙箱里运行 Python 代码与 pytest 测试，返回 passed/exit_code/stdout",
                 "sandbox", "compute", _sandbox_factory,
                 S({"code": {"type": "string"}, "tests": {"type": "string"}}, ["code"]), timeout_s=25),
        ToolSpec("calc_expression", "安全计算数学表达式（+ - * / // % ** 与 sqrt/sin/cos/log 等）", "compute", "compute",
                 _calc, S({"expression": {"type": "string"}}, ["expression"]), timeout_s=2),
        ToolSpec("sha256_text", "计算文本 SHA-256 十六进制摘要", "compute", "read_only", _sha,
                 S({"text": {"type": "string"}}, ["text"]), timeout_s=2),
        ToolSpec("base64_encode", "把文本编码为 Base64", "compute", "read_only", _b64e,
                 S({"text": {"type": "string"}}, ["text"]), timeout_s=2),
        ToolSpec("base64_decode", "把 Base64 解码为文本", "compute", "read_only", _b64d,
                 S({"text": {"type": "string"}}, ["text"]), timeout_s=2),
        ToolSpec("json_get", "按点号路径读取 JSON 字段，如 data.items.0.name", "compute", "read_only", _json_get,
                 S({"json": {"type": "string"}, "path": {"type": "string"}}, ["json", "path"]), timeout_s=2),
        ToolSpec("text_stats", "统计文本字符数/词数/行数", "compute", "read_only", _text_stats,
                 S({"text": {"type": "string"}}, ["text"]), timeout_s=2),
        ToolSpec("now_time", "返回指定时区的当前时间（默认 Asia/Shanghai）", "compute", "read_only", _now,
                 S({"tz": {"type": "string"}}, []), timeout_s=2),
        ToolSpec("read_text_file", "读取工作区内文本文件（受 root 限制，默认最多 4000 字符）", "workspace_read",
                 "read_only", _read, S({"path": {"type": "string"}, "max_chars": {"type": "integer"}}, ["path"]), timeout_s=5),
        ToolSpec("list_dir", "列出工作区内目录条目", "workspace_read", "read_only", _ls,
                 S({"path": {"type": "string"}, "limit": {"type": "integer"}}, ["path"]), timeout_s=5),
        ToolSpec("grep_workspace", "在工作区文件里按正则搜索行", "workspace_read", "read_only", _grep,
                 S({"path": {"type": "string"}, "pattern": {"type": "string"}, "max_hits": {"type": "integer"}},
                   ["path", "pattern"]), timeout_s=8),
        ToolSpec("file_stat", "查看工作区文件/目录元数据", "workspace_read", "read_only", _stat,
                 S({"path": {"type": "string"}}, ["path"]), timeout_s=3),
        ToolSpec("write_text_file", "在工作区内写文本文件（越界拒绝）", "workspace_write", "workspace_write", _write,
                 S({"path": {"type": "string"}, "content": {"type": "string"}, "mode": {"type": "string"}},
                   ["path", "content"]), timeout_s=5),
        ToolSpec("make_dir", "在工作区内创建目录（越界拒绝）", "workspace_write", "workspace_write", _mkdir,
                 S({"path": {"type": "string"}}, ["path"]), timeout_s=3),
        ToolSpec("delete_file", "删除工作区文件/目录（destructive，默认策略拒绝）", "destructive", "destructive",
                 _delete, S({"path": {"type": "string"}}, ["path"]), timeout_s=5),
        ToolSpec("search_news_rss", "用 RSS 搜索后端检索新闻/资料（无通用搜索 key 时是 RSS 模式）", "external", "external",
                 _search, S({"query": {"type": "string"}, "k": {"type": "integer"}}, ["query"]), timeout_s=25),
        ToolSpec("fetch_url_text", "抓取公网 http/https URL 的文本（禁回环/内网地址）", "external", "external", _fetch,
                 S({"url": {"type": "string"}, "max_chars": {"type": "integer"}, "timeout": {"type": "number"}}, ["url"]),
                 timeout_s=15),
    ]
    for sp in specs:
        reg.register(sp)
    return reg


# ------------------------------------------------------------------ MCP stdio 客户端 + 注册表桥
class MCPStdioClient:
    """最小 MCP stdio 客户端：newline-delimited JSON-RPC 2.0（initialize/tools/list/tools/call）。"""

    def __init__(self, name: str, argv: List[str], *, env: Optional[Dict[str, str]] = None,
                 cwd: Optional[str] = None, timeout_s: float = 15.0) -> None:
        self.name = name
        self.argv = [str(a) for a in argv]
        self.env = {**os.environ, **(env or {}), "PYTHONIOENCODING": "utf-8"}
        self.cwd = cwd
        self.timeout_s = float(timeout_s)
        self._id = 0
        self.proc: Optional[subprocess.Popen] = None
        self.server_info: Dict[str, Any] = {}
        self._buf = b""
        self._q = None  # type: ignore[assignment]
        self._reader: Optional[threading.Thread] = None

    def _pump(self) -> None:
        """独立读线程：Windows 管道不能用 select，统一走队列 + 超时。"""
        assert self.proc and self.proc.stdout
        import queue as _q
        try:
            while True:
                line = self.proc.stdout.readline()
                if not line:
                    break
                line = line.strip()
                if not line:
                    continue
                try:
                    self._q.put(json.loads(line.decode("utf-8")))
                except Exception:  # noqa: BLE001
                    continue
        except Exception:  # noqa: BLE001
            pass
        finally:
            try:
                self._q.put({"__eof__": True})
            except Exception:  # noqa: BLE001
                pass

    def start(self) -> None:
        if self.proc is not None:
            return
        import queue as _q
        self._q = _q.Queue()
        self.proc = subprocess.Popen(self.argv, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                                     stderr=subprocess.PIPE, env=self.env, cwd=self.cwd)
        self._reader = threading.Thread(target=self._pump, daemon=True)
        self._reader.start()
        self.server_info = self._request("initialize", {"protocolVersion": "2024-11-05", "capabilities": {},
                                                        "clientInfo": {"name": "xiaoyuan-runtime", "version": "6.2"}})
        self._notify("notifications/initialized", {})

    def _send(self, obj: Dict[str, Any]) -> None:
        assert self.proc and self.proc.stdin
        self.proc.stdin.write((json.dumps(obj, ensure_ascii=False) + "\n").encode("utf-8"))
        self.proc.stdin.flush()

    def _notify(self, method: str, params: Dict[str, Any]) -> None:
        self._send({"jsonrpc": "2.0", "method": method, "params": params})

    def _read_msg(self, deadline: float) -> Dict[str, Any]:
        import queue as _q
        while True:
            left = deadline - time.time()
            if left <= 0:
                raise TimeoutError("mcp_timeout")
            try:
                msg = self._q.get(timeout=min(left, 1.0))
            except _q.Empty:
                if self.proc is not None and self.proc.poll() is not None and self._q.empty():
                    raise RuntimeError(f"mcp_server_exited:{self.proc.returncode}")
                continue
            if msg.get("__eof__"):
                raise RuntimeError("mcp_eof")
            return msg

    def _request(self, method: str, params: Dict[str, Any]) -> Dict[str, Any]:
        self._id += 1
        rid = self._id
        self._send({"jsonrpc": "2.0", "id": rid, "method": method, "params": params})
        deadline = time.time() + self.timeout_s
        while True:
            msg = self._read_msg(deadline)
            if msg.get("id") == rid:
                if "error" in msg:
                    raise RuntimeError(f"mcp_error:{msg['error']}")
                return msg.get("result") or {}
            # 忽略服务器通知/日志

    def list_tools(self) -> List[Dict[str, Any]]:
        out = self._request("tools/list", {})
        return list(out.get("tools") or [])

    def call_tool(self, tool: str, arguments: Dict[str, Any]) -> Dict[str, Any]:
        return self._request("tools/call", {"name": tool, "arguments": arguments})

    def close(self) -> None:
        if self.proc is None:
            return
        try:
            self.proc.stdin and self.proc.stdin.close()
            self.proc.terminate()
            self.proc.wait(timeout=3)
        except Exception:  # noqa: BLE001
            try:
                self.proc.kill()
            except Exception:  # noqa: BLE001
                pass
        self.proc = None


class MCPRegistry:
    """把 MCP server 的工具发现并桥接进 ToolRegistry（名字 mcp__<server>__<tool>）。"""

    def __init__(self, config_path: Optional[Path] = None) -> None:
        self.config_path = config_path
        self.clients: Dict[str, MCPStdioClient] = {}
        self.discovered: Dict[str, List[Dict[str, Any]]] = {}
        self.errors: Dict[str, str] = {}

    def load_config(self) -> List[Dict[str, Any]]:
        if not self.config_path or not Path(self.config_path).exists():
            return []
        cfg = json.loads(Path(self.config_path).read_text(encoding="utf-8"))
        return [s for s in (cfg.get("servers") or cfg.get("mcpServers") or []) if s.get("enabled", True)]

    def start_all(self) -> None:
        for srv in self.load_config():
            name = str(srv["name"])
            try:
                argv = srv.get("command")
                if isinstance(argv, str):
                    argv = [argv] + list(srv.get("args") or [])
                cli = MCPStdioClient(name, argv, env=srv.get("env"), cwd=srv.get("cwd"), timeout_s=float(srv.get("timeout_s") or 15))
                cli.start()
                tools = cli.list_tools()
                self.clients[name] = cli
                self.discovered[name] = tools
            except Exception as exc:  # noqa: BLE001
                self.errors[name] = f"{type(exc).__name__}: {exc}"[:200]

    def bridge(self, reg: ToolRegistry) -> int:
        """把已发现的 MCP 工具注册进 reg；返回注册数量。"""
        n = 0
        for sname, tools in self.discovered.items():
            cli = self.clients[sname]
            for t in tools:
                tname = str(t.get("name"))
                full = f"mcp__{sname}__{tname}"

                def _call(args: Dict[str, Any], _cli=cli, _tn=tname) -> Any:
                    res = _cli.call_tool(_tn, args)
                    if isinstance(res, dict) and res.get("isError"):
                        raise RuntimeError(f"mcp_tool_error:{json.dumps(res.get('content'), ensure_ascii=False)[:200]}")
                    return res

                reg.register(ToolSpec(full, str(t.get("description") or "")[:300], "mcp", "read_only", _call,
                                      t.get("inputSchema") or {"type": "object", "properties": {}},
                                      timeout_s=20.0, source="mcp", server=sname), overwrite=True)
                n += 1
        return n

    def close_all(self) -> None:
        for c in self.clients.values():
            c.close()
        self.clients.clear()


def build_registry_with_mcp(config_path: Optional[Path] = None, workspace_root: Optional[Path] = None,
                            *, allow_external: bool = True) -> tuple:
    reg = build_builtin_registry(workspace_root, allow_external=allow_external)
    mcp = MCPRegistry(config_path)
    mcp.start_all()
    n = mcp.bridge(reg)
    return reg, mcp, n


__all__ = ["ToolSpec", "ToolRegistry", "MCPStdioClient", "MCPRegistry", "build_builtin_registry",
           "build_registry_with_mcp", "detect_prompt_injection"]