# -*- coding: utf-8 -*-
"""cerebrum_tool.py —— 外脑工具（DeepSeek 强底座），只供候选/证据，不做最终拍板。

边界：
  * 外脑不写 SelfState/SeedStore、不绕过 Verifier、不自己签收；
  * 返回包只保留 candidates/assumptions/evidence_refs/uncertainty/next_tool_suggestion；
  * 配置从本地 backend.local.json 读取，api key 不落盘、不打印、不进 trace；
  * 支持注入 transport 做离线单测；默认走真实 OpenAI 兼容 /chat/completions。
"""
from __future__ import annotations

import hashlib
import json
import re
import time
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional

DEFAULT_CFG_PATH = Path(r"C:\Users\a\DoubaoWork\chats\2026-11-03\new-chat\config\backend.local.json")
DEFAULT_CLOUD_MODEL = "deepseek-v4-pro"
RUNTIME_CONFIG_PATH = Path(__file__).resolve().parents[1] / "config" / "runtime.json"
CLOUD_CONSENT_PATH = Path(__file__).resolve().parents[1] / "config" / "cloud_consent.json"
CLOUD_CONSENT_POLICY = "v1.1.2"
CLOUD_CONSENT_PHRASE = "我已知悉并同意数据外传"

CLOUD_SYSTEM_PROMPT = (
    "你是外脑候选生成器，不是最终决策者。只输出一个 JSON 对象，不要 markdown 围栏，不要解释：\n"
    '{"candidates":[{"answer":"候选答案或完整代码","evidence":["证据或推理要点"],"uncertainty":0.0}],'
    '"assumptions":["假设"],"evidence_refs":["来源或标识"],"uncertainty":0.0,'
    '"next_tool_suggestion":"none|search|code_sandbox"}\n'
    "代码任务：answer 只放可运行 Python 代码，不要输出解释文字，不要写 \u201c通过测试\u201d 之类的结论。"
    "不要输出 final_answer、memory_write 或签收决定。"
)


def _sha256_json(obj: Any) -> str:
    raw = json.dumps(obj, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(raw).hexdigest()


def _strip_fences(text: str) -> str:
    t = str(text or "").strip()
    m = re.search(r"```(?:json)?\s*(.*?)```", t, re.S | re.I)
    if m:
        return m.group(1).strip()
    return t


def _parse_json_obj(text: str) -> Optional[Dict[str, Any]]:
    t = _strip_fences(text)
    try:
        obj = json.loads(t)
        if isinstance(obj, dict):
            return obj
    except Exception:  # noqa: BLE001
        pass
    i, j = t.find("{"), t.rfind("}")
    if i >= 0 and j > i:
        try:
            obj = json.loads(t[i:j + 1])
            if isinstance(obj, dict):
                return obj
        except Exception:  # noqa: BLE001
            return None
    return None


def _as_str_list(x: Any, limit: int = 6) -> List[str]:
    if isinstance(x, (str, int, float)):
        x = [x]
    if not isinstance(x, list):
        return []
    return [str(v)[:400] for v in x[:limit] if str(v).strip()]


_SENSITIVE_PATTERNS = {
    "private_key": re.compile(r"-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----"),
    "api_key_or_token": re.compile(
        r"(?i)(?:\b(?:sk|rk)-[A-Za-z0-9_-]{12,}\b|\bBearer\s+[A-Za-z0-9._-]{16,}\b|"
        r"\bAKIA[0-9A-Z]{16}\b|\bgh[pousr]_[A-Za-z0-9]{20,}\b|\bxox[baprs]-[A-Za-z0-9-]{12,}\b)"
    ),
    "password_or_secret": re.compile(
        r"(?i)(?:password|passwd|pwd|api[_-]?key|secret|token)\s*[:=：]\s*\S+|"
        r"(?:密码|口令|密钥|令牌)\s*(?:是|为|[:=：])\s*\S+"
    ),
    "resident_id": re.compile(
        r"(?<!\d)[1-9]\d{5}(?:19|20)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\d{3}[\dXx](?!\d)"
    ),
    "phone_number": re.compile(r"(?<!\d)1[3-9]\d{9}(?!\d)"),
    "email": re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}"),
}


def _luhn_valid(digits: str) -> bool:
    if len(digits) < 16 or len(digits) > 19 or not digits.isdigit():
        return False
    total = 0
    parity = len(digits) % 2
    for i, ch in enumerate(digits):
        n = int(ch)
        if i % 2 == parity:
            n *= 2
            if n > 9:
                n -= 9
        total += n
    return total % 10 == 0


def detect_sensitive_input(text: str) -> List[str]:
    """返回命中的敏感输入类别；用于在真实外脑请求前本地拦截，不记录原文。"""
    s = str(text or "")
    hits = [name for name, rx in _SENSITIVE_PATTERNS.items() if rx.search(s)]
    for m in re.finditer(r"(?<!\d)(?:\d[ -]?){15,18}\d(?!\d)", s):
        digits = re.sub(r"\D", "", m.group(0))
        if _luhn_valid(digits):
            hits.append("bank_card")
            break
    return sorted(set(hits))


def cloud_access_status(messages: Optional[List[Dict[str, str]]] = None) -> Dict[str, Any]:
    """双闸门：runtime.json allow_cloud 必须为 true，且用户交互式同意文件有效。"""
    allow_cloud = False
    reasons: List[str] = []
    try:
        cfg = json.loads(RUNTIME_CONFIG_PATH.read_text(encoding="utf-8"))
        modes = cfg.get("modes") if isinstance(cfg, dict) else {}
        allow_cloud = isinstance(modes, dict) and modes.get("allow_cloud") is True
    except Exception:  # noqa: BLE001 - missing/unreadable config stays closed
        allow_cloud = False
    if not allow_cloud:
        reasons.append("allow_cloud_false")
    consent_granted = False
    if allow_cloud:
        try:
            consent = json.loads(CLOUD_CONSENT_PATH.read_text(encoding="utf-8"))
            consent_granted = (
                isinstance(consent, dict)
                and consent.get("granted") is True
                and consent.get("policy_version") == CLOUD_CONSENT_POLICY
            )
        except Exception:  # noqa: BLE001 - absent/invalid consent stays closed
            consent_granted = False
        if not consent_granted:
            reasons.append("cloud_consent_required")
    if allow_cloud and consent_granted and messages is not None:
        text = "\n".join(str(m.get("content") or "") for m in messages if isinstance(m, dict))
        reasons.extend("sensitive_input:" + h for h in detect_sensitive_input(text))
    return {"allowed": not reasons, "reasons": reasons, "allow_cloud": allow_cloud,
            "consent_granted": consent_granted}


def _cloud_block_error(messages: List[Dict[str, str]]) -> Optional[str]:
    status = cloud_access_status(messages)
    if status["allowed"]:
        return None
    return (
        "CloudAccessBlocked:" + ",".join(status["reasons"])
        + "；云端外脑默认关闭，须先阅读风险告知并用 scripts/cloud_consent.py grant 明确确认；"
        "检测到密钥、密码、证件号、银行卡、手机号或邮箱等敏感输入时会本地拦截，不会发送。"
    )


def _real_http_enabled(requests_mod: Any) -> bool:
    """仅对真实 requests.post 生效；离线注入或 monkeypatch 的测试替身不触网，直接放行。"""
    return getattr(requests_mod, "post", None) is getattr(getattr(requests_mod, "api", None), "post", None)


class CerebrumTool:
    """OpenAI 兼容外脑；只返回候选包，不接触本地记忆与最终签收。"""

    def __init__(self, cfg_path: str | Path = DEFAULT_CFG_PATH,
                 model: Optional[str] = None, *, max_tokens: int = 900,
                 timeout: int = 120, retries: int = 1,
                 transport: Optional[Callable[[Dict[str, Any]], Dict[str, Any]]] = None) -> None:
        import os as _os
        self._explicit_cfg = bool(cfg_path) and Path(cfg_path) != DEFAULT_CFG_PATH
        self.cfg_path = Path(cfg_path or DEFAULT_CFG_PATH)
        self.resolved_cfg_path = self.cfg_path
        self.model = model or ""
        self.max_tokens = int(max_tokens)
        self.timeout = int(timeout)
        self.retries = int(retries)
        self.transport = transport
        self._cfg_cache: Optional[Dict[str, Any]] = None
        self.calls = 0
        self.total_latency_s = 0.0
        self.last_error = ""
        self.last_model = ""
        self._last_used_model = ""
        self._last_truncated = False
        self._last_env_local = _os.environ.get("LOCALAPPDATA", "")

    def _resolve_cfg_path(self) -> Path:
        import os
        cands: List[Path] = []
        if self._explicit_cfg:
            cands.append(self.cfg_path)
        env_cfg = os.environ.get("XIAOYUAN_BACKEND_CONFIG") or ""
        if env_cfg.strip():
            cands.append(Path(env_cfg.strip()))
        local_app = os.environ.get("LOCALAPPDATA") or ""
        if local_app:
            cands.append(Path(local_app) / "XiaoyuanASI" / "config" / "backend.local.json")
        cands.append(Path.cwd() / "config" / "backend.local.json")
        cands.append(Path(__file__).resolve().parents[1] / "config" / "backend.local.json")
        cands.append(self.cfg_path)
        cands.append(DEFAULT_CFG_PATH)
        for p in cands:
            try:
                if p and p.exists():
                    return p
            except Exception:
                continue
        return self.cfg_path

    def _cfg(self) -> Dict[str, Any]:
        if self._cfg_cache is None:
            p = self._resolve_cfg_path()
            if not p.exists():
                raise FileNotFoundError(f"cloud config not found: {p} (env XIAOYUAN_BACKEND_CONFIG 或 %LOCALAPPDATA%\\XiaoyuanASI\\config\\backend.local.json 均未配置)")
            self.resolved_cfg_path = p
            self._cfg_cache = json.loads(p.read_text(encoding="utf-8"))
        return self._cfg_cache

    def _model_name(self) -> str:
        if self.model:
            return self.model
        try:
            return str(self._cfg().get("model") or DEFAULT_CLOUD_MODEL)
        except Exception:  # noqa: BLE001
            return DEFAULT_CLOUD_MODEL

    def _chat(self, messages: List[Dict[str, str]], max_tokens: int) -> tuple[str, float, str]:
        t0 = time.time()
        model_name = self._model_name()
        self._last_used_model = model_name
        # v6.5 修复：云端响应被 max_tokens 截断（finish_reason=length）时自动放大预算重试一次；
        # 否则截断的 JSON 会走 raw_fallback，把半截答案（如缺尾的代码）当成候选去验，造成 k1b_f1_brackets 类误败。
        self._last_truncated = False
        mt_try = int(max_tokens)
        if self.transport is not None:
            resp: Dict[str, Any] = {}
            for _ in range(2):
                resp = self.transport({"model": model_name, "messages": messages,
                                       "max_tokens": mt_try, "temperature": 0.0})
                if str(resp.get("finish_reason") or "") == "length" and mt_try < 4096:
                    self._last_truncated = True
                    mt_try = min(4096, mt_try * 2)
                    continue
                return (str(resp.get("content") or ""), round(time.time() - t0, 3),
                        str(resp.get("error") or ""))
            return ("", round(time.time() - t0, 3), "truncated_after_retry")
        import requests
        if _real_http_enabled(requests):
            blocked = _cloud_block_error(messages)
            if blocked:
                self.last_error = blocked
                return "", round(time.time() - t0, 3), blocked
        cfg = self._cfg()
        base = str(cfg["base_url"]).rstrip("/")
        timeout_s = int(cfg.get("timeout") or self.timeout)
        # v6.2 修复（白皮书 2.0 第 4.2 节）：外脑总预算封顶，避免 3 模型 × 2 次 × 60–180 s 拖成 12 分钟单题。
        budget_s = float(cfg.get("total_timeout") or 45.0)
        t_budget = time.time()
        fb_max = int(cfg.get("fallback_models_max") or 1)
        last = ""
        models_to_try = [model_name] + [str(m) for m in (cfg.get("fallback_models") or [])
                                        if m and str(m) != model_name][:fb_max]
        for m_name in models_to_try:
            mt_cur = int(max_tokens)
            attempt = 0
            while attempt <= self.retries:
                remain = budget_s - (time.time() - t_budget)
                if remain <= 1.0:
                    last = (last + f"|budget_exhausted_{budget_s:.0f}s")[:200]
                    break
                req_to = max(1.0, min(float(timeout_s), remain))
                try:
                    r = requests.post(
                        base + "/chat/completions",
                        headers={"Authorization": f"Bearer {cfg['api_key']}",
                                 "Content-Type": "application/json"},
                        json={"model": m_name, "messages": messages,
                              "max_tokens": int(mt_cur), "temperature": 0.0},
                        timeout=(min(8.0, req_to), req_to))
                    if r.status_code < 400:
                        d = r.json()
                        choices = d.get("choices") or [{}]
                        ch = choices[0] or {}
                        content = str((ch.get("message") or {}).get("content") or "")
                        if str(ch.get("finish_reason") or "") == "length" and mt_cur < 4096 and remain > 2.0:
                            self._last_truncated = True
                            mt_cur = min(4096, mt_cur * 2)
                            last = f"truncated_retry_mt{mt_cur}@{m_name}"
                            continue  # 同模型同 attempt 放大预算重发
                        self._last_used_model = m_name
                        return content, round(time.time() - t0, 3), ""
                    last = f"HTTP{r.status_code}@{m_name}"
                except Exception as exc:  # noqa: BLE001
                    last = f"{type(exc).__name__}:{exc}"[:120] + f"@{m_name}"
                attempt += 1
                if attempt > self.retries:
                    break
                if (budget_s - (time.time() - t_budget)) <= 1.0:
                    break
                time.sleep(min(0.5, max(0.0, budget_s - (time.time() - t_budget))))
            if (budget_s - (time.time() - t_budget)) <= 1.0:
                break
        return "", round(time.time() - t0, 3), last

    def propose(self, packet: Dict[str, Any], *, max_tokens: Optional[int] = None) -> Dict[str, Any]:
        """请求外脑候选包。packet 里不得带 api key；返回值不含任何密钥。"""
        self.calls += 1
        safe_packet = dict(packet or {})
        request_sha = _sha256_json(safe_packet)
        mt = int(max_tokens or self.max_tokens)
        messages = [{"role": "system", "content": CLOUD_SYSTEM_PROMPT},
                    {"role": "user", "content": json.dumps(safe_packet, ensure_ascii=False)}]
        content, latency, err = self._chat(messages, mt)
        self.total_latency_s += float(latency)
        self.last_model = self._last_used_model or self._model_name()
        self.last_error = err
        parsed = _parse_json_obj(content) if content else None
        parse_mode = "json"
        if parsed is None:
            parse_mode = "raw_fallback" if content.strip() else "empty"
            parsed = ({"candidates": [{"answer": content.strip(), "evidence": [],
                                       "uncertainty": "unknown"}]} if content.strip() else {})
        cands: List[Dict[str, Any]] = []
        for c in (parsed.get("candidates") or [])[:3]:
            if isinstance(c, str):
                c = {"answer": c}
            if not isinstance(c, dict):
                continue
            ans = str(c.get("answer") or "").strip()
            if not ans:
                continue
            cands.append({"answer": ans[:6000], "evidence": _as_str_list(c.get("evidence")),
                          "uncertainty": c.get("uncertainty", parsed.get("uncertainty", "unknown"))})
        ok = bool(cands) and not err
        return {
            "ok": ok,
            "candidates": cands,
            "assumptions": _as_str_list(parsed.get("assumptions")),
            "evidence_refs": _as_str_list(parsed.get("evidence_refs") or parsed.get("evidence")),
            "uncertainty": parsed.get("uncertainty", "unknown"),
            "next_tool_suggestion": str(parsed.get("next_tool_suggestion") or "none")[:40],
            "error": err,
            "latency_s": round(float(latency), 3),
            "model": self.last_model,
            "request_sha256": request_sha,
            "parse_mode": parse_mode,
            "truncated_retry": bool(getattr(self, "_last_truncated", False)),
            "raw_chars": len(content),
        }

    def propose_text(self, question: str, context: str = "", *,
                     max_tokens: int = 560) -> Dict[str, Any]:
        """私聊专用的轻量纯文本候选接口（不改考场 propose 的 JSON 契约）。

        避免考场 CLOUD_SYSTEM_PROMPT 的冗长嵌套 JSON 公文导致 12s 非流式等待；
        输出纯文本供本地 7B 用 brain.sign 审核后再决定 accept/revise/reject。
        """
        self.calls += 1
        sys_p = (
            "你是外脑候选助手，请直接、准确、清晰地用中文回答用户问题（必要处可用简洁条目），"
            "总长度控制在 500 字以内，不编造来源或数据；答案将由本地小脑独立审核，不要自称最终决定者。"
            "若附带参考背景，它与当前问题无关时直接忽略，严禁在回答中提及“参考背景/上下文无关”或复述无关前文。"
        )
        user_p = question.strip()[:900]
        if context:
            user_p += f"\n\n（参考背景）\n{context[:700]}"
        content, latency, err = self._chat(
            [{"role": "system", "content": sys_p}, {"role": "user", "content": user_p}],
            int(max_tokens),
        )
        self.total_latency_s += float(latency)
        self.last_model = self._last_used_model or self._model_name()
        self.last_error = err
        ans = str(content or "").strip()
        ok = bool(ans) and not err
        return {
            "ok": ok, "answer": ans, "text": ans, "content": ans,
            "error": err, "latency_s": round(float(latency), 3),
            "model": self.last_model,
        }

    def propose_text_stream(self, question: str, context: str = "", *,
                            max_tokens: int = 560) -> Dict[str, Any]:
        """SSE 流式接收纯文本候选全文（仍由本地 7B 审核后统一上屏，不绕过签收）。

        实测：流式总生成耗时约 6.3s（TTFT ~3.7s），比非流式 propose 的 12.25s 快约一半，
        减少私聊难题等待。返回值结构同 propose_text，额外带 ttft_s。
        """
        self.calls += 1
        t0 = time.time()
        sys_p = (
            "你是外脑候选助手，请直接、准确、清晰地用中文回答用户问题（必要处可用简洁条目），"
            "总长度控制在 500 字以内，不编造来源或数据；答案将由本地小脑独立审核，不要自称最终决定者。"
            "若附带参考背景，它与当前问题无关时直接忽略，严禁在回答中提及“参考背景/上下文无关”或复述无关前文。"
        )
        user_p = question.strip()[:900]
        if context:
            user_p += f"\n\n（参考背景）\n{context[:700]}"
        messages = [{"role": "system", "content": sys_p}, {"role": "user", "content": user_p}]
        model_name = self._model_name()
        self._last_used_model = model_name
        if self.transport is not None:
            # 兼容注入 transport 的单测：直接退化为非流式文本接口
            r = self.propose_text(question, context, max_tokens=max_tokens)
            r["transport_stream_emulated"] = True
            return r
        import requests
        if _real_http_enabled(requests):
            blocked = _cloud_block_error(messages)
            if blocked:
                self.last_error = blocked
                return {"ok": False, "answer": "", "text": "", "content": "",
                        "error": blocked, "latency_s": round(time.time() - t0, 3),
                        "ttft_s": None, "model": self._last_used_model}
        try:
            cfg = self._cfg()
        except Exception as exc:  # noqa: BLE001
            return {"ok": False, "answer": "", "error": f"cfg:{type(exc).__name__}", "latency_s": round(time.time() - t0, 3)}
        base = str(cfg["base_url"]).rstrip("/")
        timeout_s = int(cfg.get("timeout") or self.timeout)
        budget_s = float(cfg.get("total_timeout") or 45.0)
        fb_max = int(cfg.get("fallback_models_max") or 1)
        models_to_try = [model_name] + [str(m) for m in (cfg.get("fallback_models") or [])
                                        if m and str(m) != model_name][:fb_max]
        last_err = ""
        ttft = None
        for m_name in models_to_try:
            remain = budget_s - (time.time() - t0)
            if remain <= 1.0:
                last_err = (last_err + f"|budget_exhausted_{budget_s:.0f}s")[:200]
                break
            req_to = max(1.0, min(float(timeout_s), remain))
            try:
                r = requests.post(
                    base + "/chat/completions",
                    headers={"Authorization": f"Bearer {cfg['api_key']}",
                             "Content-Type": "application/json"},
                    json={"model": m_name, "messages": messages,
                          "max_tokens": int(max_tokens), "temperature": 0.0, "stream": True},
                    stream=True, timeout=(min(8.0, req_to), req_to))
                if r.status_code >= 400:
                    last_err = f"HTTP{r.status_code}@{m_name}"
                    continue
                r.encoding = "utf-8"
                pieces: List[str] = []
                for raw_line in r.iter_lines(decode_unicode=False):
                    if (time.time() - t0) > budget_s + 0.5:
                        last_err = f"stream_budget_exceeded_{budget_s:.0f}s@{m_name}"
                        break
                    if not raw_line:
                        continue
                    line = raw_line.decode("utf-8", errors="replace").strip()
                    if not line.startswith("data:"):
                        continue
                    data = line[5:].strip()
                    if data == "[DONE]":
                        break
                    try:
                        obj = json.loads(data)
                        delta = (obj.get("choices") or [{}])[0].get("delta") or {}
                        c = delta.get("content") or ""
                        if c:
                            if ttft is None:
                                ttft = round(time.time() - t0, 3)
                            pieces.append(c)
                    except Exception:
                        continue
                ans = "".join(pieces).strip()
                latency = round(time.time() - t0, 3)
                self.total_latency_s += float(latency)
                if ans:
                    self._last_used_model = m_name
                    self.last_model = m_name
                    self.last_error = ""
                    return {"ok": True, "answer": ans, "text": ans, "content": ans,
                            "error": "", "latency_s": latency, "ttft_s": ttft,
                            "model": m_name, "streamed": True}
                last_err = f"stream_empty@{m_name}"
            except Exception as exc:  # noqa: BLE001
                last_err = f"{type(exc).__name__}:{exc}"[:120] + f"@{m_name}"
            if (budget_s - (time.time() - t0)) <= 1.0:
                break
        latency = round(time.time() - t0, 3)
        self.total_latency_s += float(latency)
        self.last_error = last_err
        return {"ok": False, "answer": "", "error": last_err, "latency_s": latency,
                "ttft_s": ttft, "model": self._last_used_model}

    def health(self) -> Dict[str, Any]:
        return {"name": "cerebrum_tool", "model": self._model_name(), "calls": self.calls,
                "total_latency_s": round(self.total_latency_s, 3),
                "last_error": self.last_error,
                "cfg_exists": self.cfg_path.exists(),
                "transport": "injected" if self.transport is not None else "http"}


__all__ = ["CerebrumTool", "DEFAULT_CFG_PATH", "DEFAULT_CLOUD_MODEL", "CLOUD_SYSTEM_PROMPT"]