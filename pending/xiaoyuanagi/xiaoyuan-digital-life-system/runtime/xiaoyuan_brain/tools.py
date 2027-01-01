# -*- coding: utf-8 -*-
"""tools.py —— 真实工具：本地 pytest 代码沙箱 + 可配置 SearchBackend。

说明：
  * LocalCodeSandbox 是真实子进程 + 临时目录 + pytest 执行，不是远程容器；报告中如实写
    “本地子进程沙箱，无容器隔离”，不冒充 Docker/云沙箱；
  * SearchBackend 优先使用 BRAVE_API_KEY / SERPER_API_KEY（或配置文件同名字段）；
    未配置 key 时默认启用 Bing RSS 实时检索（真实 HTTP 请求，非本地索引/非模型编造），
    网络失败或解析为 0 条时明确返回 ERROR，不伪造联网结果。
"""
from __future__ import annotations

import html
import json
import os
import re
import subprocess
import sys
import tempfile
import time
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import Any, Dict, List, Optional

from .local_brain import _atomic_write_text


def extract_code(text: Any) -> str:
    """从候选文本提取 Python 代码；有围栏取围栏内，否则去首尾空白。"""
    t = str(text or "").strip()
    m = re.search(r"```(?:python|py)?\s*\n(.*?)```", t, re.S | re.I)
    if m:
        return m.group(1).strip()
    if t.startswith("```"):
        t = re.sub(r"^```(?:python|py)?\s*", "", t, flags=re.I)
        t = re.sub(r"\s*```$", "", t)
    return t.strip()


_PLACEHOLDER_ANSWER_RE = re.compile(
    r"(先调用代码沙箱工具|已安全停止[：:]|请调用代码沙箱|需要调用.{0,8}(?:沙箱|工具|外脑|检索).{0,6}才能|"
    r"正在调用.{0,8}(?:工具|沙箱|外脑)|将调用.{0,8}(?:工具|沙箱|外脑)|\[tool_call\]|<tool_call>|"
    r"先调用.{0,8}(?:工具|外脑|搜索|检索|沙箱|cloud|云端|sandbox)|"
    r"^\s*(?:需要|请)?调用.{0,8}(?:外部工具|外脑|检索|search|run_code|代码沙箱|cloud|云端|沙箱)|"
    r"^\s*(?:需要|请)调用.{0,6}(?:search|run_code|代码沙箱))"
)


def is_placeholder_answer(text: Any) -> bool:
    """v6.1 断点B：工具调用占位句/安全停在句不得当作最终答案上屏（代码正文不算占位）。"""
    t = str(text or "").strip()
    if not t:
        return False
    if re.search(r"(?m)^\s*(?:def |class |import |from |print\(|for |while |if )", t):
        return False
    return bool(_PLACEHOLDER_ANSWER_RE.search(t))


class LocalCodeSandbox:
    """真实执行：写 solution.py + test_solution.py，跑 pytest 并回灌 stdout/stderr/exit_code。"""

    def __init__(self, timeout_s: int = 20, python_exe: Optional[str] = None) -> None:
        self.timeout_s = int(timeout_s)
        self.python_exe = python_exe or sys.executable
        self.calls = 0
        self.total_latency_s = 0.0

    def run(self, candidate_answer: Any, tests_code: str = "", *,
            extra_files: Optional[Dict[str, str]] = None,
            filename: str = "solution.py") -> Dict[str, Any]:
        self.calls += 1
        t0 = time.time()
        code = extract_code(candidate_answer)
        if not code.strip():
            return {"tool": "run_code", "passed": False, "exit_code": -2,
                    "stdout": "", "stderr": "empty code", "duration_s": 0.0,
                    "timeout": False, "isolation": "local_subprocess_no_container"}
        if not str(tests_code or "").strip():
            tests_code = ("from solution import *\n\n"
                          "def test_smoke_import():\n    assert True\n")
        try:
            with tempfile.TemporaryDirectory(prefix="xy_sandbox_") as td:
                d = Path(td)
                _atomic_write_text(d / filename, code + "\n")
                for fn, content in (extra_files or {}).items():
                    p = d / str(fn)
                    p.parent.mkdir(parents=True, exist_ok=True)
                    _atomic_write_text(p, str(content))
                _atomic_write_text(d / "test_solution.py", str(tests_code))
                env = dict(os.environ)
                env["PYTHONIOENCODING"] = "utf-8"
                env["PYTHONDONTWRITEBYTECODE"] = "1"
                py_path = str(d)
                env["PYTHONPATH"] = py_path + (os.pathsep + env["PYTHONPATH"]
                                                if env.get("PYTHONPATH") else "")
                try:
                    proc = subprocess.run(
                        [self.python_exe, "-m", "pytest", "-q", "test_solution.py",
                         "--tb=short", "-p", "no:cacheprovider"],
                        cwd=str(d), env=env, capture_output=True, text=True,
                        encoding="utf-8", errors="replace", timeout=self.timeout_s)
                    rc, out, err, timed_out = proc.returncode, proc.stdout, proc.stderr, False
                except subprocess.TimeoutExpired as exc:
                    rc = -9
                    out = (exc.stdout or "") if isinstance(exc.stdout, str) else ""
                    err = (exc.stderr or "") if isinstance(exc.stderr, str) else ""
                    timed_out = True
                elapsed = round(time.time() - t0, 3)
                self.total_latency_s += elapsed
                passed = (rc == 0 and not timed_out)
                return {"tool": "run_code", "passed": passed, "exit_code": int(rc),
                        "stdout": str(out)[-4000:], "stderr": str(err)[-4000:],
                        "duration_s": elapsed, "timeout": bool(timed_out),
                        "isolation": "local_subprocess_no_container"}
        except Exception as exc:  # noqa: BLE001
            elapsed = round(time.time() - t0, 3)
            self.total_latency_s += elapsed
            return {"tool": "run_code", "passed": False, "exit_code": -1,
                    "stdout": "", "stderr": f"{type(exc).__name__}: {exc}"[:1000],
                    "duration_s": elapsed, "timeout": False,
                    "isolation": "local_subprocess_no_container"}

    def run_script(self, candidate_answer: Any, *, timeout_s: Optional[int] = None) -> Dict[str, Any]:
        """直接运行 Python 脚本并回传真实 print stdout（供私聊数值计算/脚本执行）。

        与 run() 的 pytest 契约分离：run(tests='') 只跑恒真 smoke test 且 pytest 会捕获 print，
        导致计算题 stdout 只有 '1 passed' 而没有任何计算数字（假闭环）。
        本方法用 python -I main.py 直接执行并原样返回 stdout/stderr/exit_code。
        """
        self.calls += 1
        t0 = time.time()
        code = extract_code(candidate_answer)
        if not code.strip():
            return {"tool": "run_script", "passed": False, "exit_code": -2,
                    "stdout": "", "stderr": "empty code", "duration_s": 0.0,
                    "timeout": False, "isolation": "local_subprocess_no_container"}
        to_s = int(timeout_s or self.timeout_s or 20)
        try:
            with tempfile.TemporaryDirectory(prefix="xy_script_") as td:
                d = Path(td)
                _atomic_write_text(d / "main.py", code + "\n")
                env = dict(os.environ)
                env["PYTHONIOENCODING"] = "utf-8"
                env["PYTHONDONTWRITEBYTECODE"] = "1"
                env.pop("PYTHONPATH", None)
                try:
                    proc = subprocess.run(
                        [self.python_exe, "-I", "-X", "utf8", "main.py"],
                        cwd=str(d), env=env, capture_output=True, text=True,
                        encoding="utf-8", errors="replace", timeout=to_s)
                    rc, out, err, timed_out = proc.returncode, proc.stdout, proc.stderr, False
                except subprocess.TimeoutExpired as exc:
                    rc = -9
                    out = (exc.stdout or "") if isinstance(exc.stdout, str) else ""
                    err = (exc.stderr or "") if isinstance(exc.stderr, str) else ""
                    timed_out = True
                elapsed = round(time.time() - t0, 3)
                self.total_latency_s += elapsed
                return {"tool": "run_script", "passed": bool(rc == 0 and not timed_out),
                        "exit_code": int(rc), "stdout": str(out)[-4000:], "stderr": str(err)[-4000:],
                        "duration_s": elapsed, "timeout": bool(timed_out),
                        "isolation": "local_subprocess_no_container"}
        except Exception as exc:  # noqa: BLE001
            elapsed = round(time.time() - t0, 3)
            self.total_latency_s += elapsed
            return {"tool": "run_script", "passed": False, "exit_code": -1,
                    "stdout": "", "stderr": f"{type(exc).__name__}: {exc}"[:1000],
                    "duration_s": elapsed, "timeout": False,
                    "isolation": "local_subprocess_no_container"}

    def health(self) -> Dict[str, Any]:
        return {"name": "local_code_sandbox", "calls": self.calls,
                "total_latency_s": round(self.total_latency_s, 3),
                "timeout_s": self.timeout_s, "isolation": "local_subprocess_no_container"}


class SearchBackend:
    """真实检索后端；无 key 可用 Bing RSS 实时检索，失败明确 ERROR，不伪造联网结果。"""

    _BING_URL = "https://www.bing.com/search"
    _BING_HEADERS = {
        "User-Agent": ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                       "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0 Safari/537.36"),
        "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
    }

    def __init__(self, cfg_path: Optional[str | Path] = None,
                 allow_bing_rss: bool = True) -> None:
        self.cfg_path = Path(cfg_path) if cfg_path else None
        self.cfg: Dict[str, Any] = {}
        if self.cfg_path and self.cfg_path.exists():
            try:
                self.cfg = json.loads(self.cfg_path.read_text(encoding="utf-8"))
            except Exception:  # noqa: BLE001
                self.cfg = {}
        self.allow_bing_rss = bool(allow_bing_rss) and not bool(self.cfg.get("disable_bing_rss"))
        self.calls = 0

    def _cred(self) -> tuple[str, str]:
        bk = str(os.environ.get("BRAVE_API_KEY") or self.cfg.get("brave_api_key") or "").strip()
        if bk:
            return "brave", bk
        sk = str(os.environ.get("SERPER_API_KEY") or self.cfg.get("serper_api_key") or "").strip()
        if sk:
            return "serper", sk
        if self.allow_bing_rss and os.environ.get("XY_DISABLE_BING_RSS", "0") != "1":
            return "live_rss", ""
        return "none", ""

    def status(self) -> Dict[str, Any]:
        prov, _key = self._cred()
        available = prov != "none"
        mode = ("keyed_api" if prov in ("brave", "serper")
                else ("live_web_search_no_key" if prov == "live_rss" else "none"))
        return {"provider": prov, "available": available, "mode": mode,
                "status": "READY" if available else "NOT_RUN"}

    def _search_bing_rss(self, query: str, k: int, timeout: int) -> List[Dict[str, Any]]:
        import requests
        r = requests.get(
            self._BING_URL,
            params={"q": str(query)[:400], "format": "rss", "count": max(1, int(k))},
            headers=self._BING_HEADERS,
            timeout=timeout,
        )
        r.raise_for_status()
        root = ET.fromstring(r.content)
        items: List[Dict[str, Any]] = []
        now = time.strftime("%Y-%m-%dT%H:%M:%S")
        for x in root.findall(".//item")[:max(1, int(k))]:
            title = html.unescape(str(x.findtext("title") or "")).strip()
            url = str(x.findtext("link") or "").strip()
            if not url:
                continue
            raw_desc = str(x.findtext("description") or "")
            snippet = html.unescape(re.sub(r"<[^>]+>", " ", raw_desc))
            snippet = re.sub(r"\s+", " ", snippet).strip()
            items.append({"title": title[:200], "url": url,
                          "snippet": snippet[:500],
                          "published": str(x.findtext("pubDate") or "").strip(),
                          "fetched_at": now})
        return items

    def _search_so360(self, query: str, k: int, timeout: int) -> List[Dict[str, Any]]:
        """无 key 中文兜底通道：360 搜索 HTML（Bing RSS 对中文查询返回 0 条时使用）。"""
        import requests
        r = requests.get("https://www.so.com/s", params={"q": str(query)[:200]},
                         headers=self._BING_HEADERS, timeout=timeout)
        r.raise_for_status()
        txt = r.text
        now = time.strftime("%Y-%m-%dT%H:%M:%S")
        items: List[Dict[str, Any]] = []
        blocks = re.findall(r'<li class="res-list[^"]*"[^>]*>(.*?)</li>', txt, flags=re.S)
        for b in blocks:
            b2 = re.sub(r"<(style|script)[^>]*>.*?</\1>", " ", b, flags=re.S)
            m = re.search(r"<h3[^>]*>(.*?)</h3>", b2, flags=re.S)
            if not m:
                continue
            am = re.search(r'href="([^"]+)"', m.group(1))
            if not am:
                continue
            url = html.unescape(am.group(1)).strip()
            if not url.startswith("http"):
                continue
            if any(h in url for h in ("news.so.com", "ai.so.com", "www.so.com", "so.com/s?")):
                continue
            title = html.unescape(re.sub(r"<[^>]+>", "", m.group(1))).strip()
            snippet = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", b2))).strip()
            items.append({"title": title[:200], "url": url, "snippet": snippet[:500],
                          "published": "", "fetched_at": now})
            if len(items) >= max(1, int(k)):
                break
        return items

    def _search_google_news_rss(self, query: str, k: int, timeout: int) -> List[Dict[str, Any]]:
        import requests
        q = str(query)[:400]
        zh = bool(re.search(r"[\u4e00-\u9fff]", q))
        params = {"q": q, "hl": "zh-CN", "gl": "CN", "ceid": "CN:zh-Hans"} if zh else {
            "q": q, "hl": "en-US", "gl": "US", "ceid": "US:en"}
        r = requests.get("https://news.google.com/rss/search", params=params,
                         headers=self._BING_HEADERS, timeout=timeout)
        r.raise_for_status()
        root = ET.fromstring(r.content)
        items: List[Dict[str, Any]] = []
        now = time.strftime("%Y-%m-%dT%H:%M:%S")
        for x in root.findall(".//item")[:max(1, int(k))]:
            title = html.unescape(str(x.findtext("title") or "")).strip()
            url = str(x.findtext("link") or "").strip()
            if not url:
                continue
            snippet = html.unescape(str(x.findtext("description") or ""))
            snippet = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", snippet)).strip()
            items.append({"title": title[:200], "url": url,
                          "snippet": snippet[:500],
                          "published": str(x.findtext("pubDate") or "").strip(),
                          "fetched_at": now})
        return items

    def search(self, query: str, k: int = 5, *, timeout: int = 20) -> Dict[str, Any]:
        self.calls += 1
        now = time.strftime("%Y-%m-%dT%H:%M:%S")
        prov, key = self._cred()
        if prov == "none":
            return {"provider": "none", "available": False, "status": "NOT_RUN",
                    "query": str(query)[:300], "results": [],
                    "error": "no BRAVE/SERPER key and Bing RSS disabled"}
        try:
            import requests
            if prov == "brave":
                # 端点可用 BRAVE_API_BASE 覆盖（默认官方；用于代理/本地 mock 管道测试）
                brave_base = (os.environ.get("BRAVE_API_BASE") or "https://api.search.brave.com").rstrip("/")
                r = requests.get(brave_base + "/res/v1/web/search",
                                 headers={"X-Subscription-Token": key,
                                          "Accept": "application/json"},
                                 params={"q": str(query)[:400], "count": int(k)},
                                 timeout=timeout)
                r.raise_for_status()
                data = r.json()
                items = []
                for x in (data.get("web", {}) or {}).get("results", [])[:int(k)]:
                    items.append({"title": str(x.get("title") or "")[:200],
                                  "url": str(x.get("url") or ""),
                                  "snippet": str(x.get("description") or "")[:500],
                                  "published": str(x.get("age") or ""),
                                  "fetched_at": now})
            elif prov == "live_rss":
                ql = str(query).lower()
                if any(w in ql for w in ("新闻", "头条", "要闻", "时讯", "news", "headline")):
                    prov = "google_news_rss"
                    try:
                        items = self._search_google_news_rss(query, k, timeout)
                    except Exception:  # noqa: BLE001
                        # Google News RSS 偶发 429，退避一次；再失败降级到 Bing RSS。
                        time.sleep(1.5)
                        try:
                            items = self._search_google_news_rss(query, k, timeout)
                        except Exception:  # noqa: BLE001
                            prov = "bing_rss_fallback"
                            items = self._search_bing_rss(query, k, timeout)
                else:
                    prov = "bing_rss"
                    items = self._search_bing_rss(query, k, timeout)
                    if not items:
                        # Bing RSS 偶发限流 0 条：退避 1.2s 重试一次。
                        time.sleep(1.2)
                        try:
                            items = self._search_bing_rss(query, k, timeout)
                        except Exception:  # noqa: BLE001
                            items = []
                    if not items:
                        # Bing RSS 对中文查询长期返回 0 条：无 key 中文兜底走 360 搜索 HTML（可能遇反爬）。
                        try:
                            items2 = self._search_so360(query, k, timeout)
                        except Exception:  # noqa: BLE001
                            items2 = []
                        if items2:
                            prov = "bing_rss>so360_html_fallback"
                            items = items2
            else:
                serper_base = (os.environ.get("SERPER_API_BASE") or "https://google.serper.dev").rstrip("/")
                r = requests.post(serper_base + "/search",
                                  headers={"X-API-KEY": key, "Content-Type": "application/json"},
                                  json={"q": str(query)[:400], "num": int(k)},
                                  timeout=timeout)
                r.raise_for_status()
                data = r.json()
                items = []
                for x in (data.get("organic") or [])[:int(k)]:
                    items.append({"title": str(x.get("title") or "")[:200],
                                  "url": str(x.get("link") or ""),
                                  "snippet": str(x.get("snippet") or "")[:500],
                                  "published": str(x.get("date") or ""),
                                  "fetched_at": now})
            status = "OK" if items else "ERROR"
            error = "" if items else f"{prov} returned 0 results for query"
            return {"provider": prov, "available": True, "status": status,
                    "query": str(query)[:300], "results": items,
                    "fetched_at": now, "error": error}
        except Exception as exc:  # noqa: BLE001
            return {"provider": prov, "available": True, "status": "ERROR",
                    "query": str(query)[:300], "results": [],
                    "fetched_at": now,
                    "error": f"{type(exc).__name__}: {exc}"[:300]}


__all__ = ["extract_code", "is_placeholder_answer", "LocalCodeSandbox", "SearchBackend"]