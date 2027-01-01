# -*- coding: utf-8 -*-
"""local_brain.py —— 小袁本地小脑 v1.0：五位一体 + 7B 一个脑子。

统一运行时（羽佳统一运行时）持有一切：
  * 河图洛书门控（九宫/64卦/384爻位，只给路由建议）；
  * 万物场论（空间粒子场 + 16 法则 + 决策审计）；
  * 唯识三库（末那识 SelfState / 阿赖耶识 SeedStore / TaskState + 前五识 SenseIntake）；
  * 羽佳学交互（观察者-环境统一、推己及人、种子坐标唯一）；
  * 受控自主进化（观世音采集 / 观自在扫描 / 空殿常佳修性觉悟 / 24h 节律心跳）；
  * 可塑 7B 内核（只出建议 JSON：route/failure_mode/confidence；非法回退 RuleKernel）；
  * 外部裁判 + 回滚 + 三层治理（宪法只读 / 策略需审批 / 记忆层可写但受外证约束）。

“一体”判据：同一相续、同一受熏、同一裁判、同一责任——全部在同一条 trace 里。
"""
from __future__ import annotations

import json
import os
import time
import uuid
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional, Protocol, Sequence, Tuple

from .evolution import BrainRhythm, Guanshiyin, Guanzizai, KongdianChangjia
from .governance import GovernanceBoard
from .hetu_luoshu import HetuYaoGate
from .wanwu_field import WanwuFieldModel
from .weishi import (Seed, SeedStore, SelfState, SenseIntake, TaskState,
                     error_signature)
from .yujia import UserProfile, YujiaInteraction

LOCAL_BRAIN_VERSION = "1.1"
PROMPT_VERSION = "gate-prompt-v1"
ROUTES = ("cloud_base", "code_sandbox", "search", "no_tool")
ROUTE_CLASSES = ("code_sandbox", "search", "direct")
RISKS = ("low", "medium", "high")
FAILURE_MODES = ("memory_missing", "retrieval_missing", "understanding_missing",
                 "alignment_missing", "none")
SEED_KINDS = ("constraint", "fact", "skill", "failure_mode", "hook", "strategy", "meta")


def _now() -> float:
    return time.time()


def _safe_id(text: str) -> str:
    raw = "".join(c if (c.isalnum() or c in "-_") else "_" for c in str(text))
    return (raw[:48] or "task") + "_" + uuid.uuid4().hex[:8]


def _stem(text: str) -> str:
    raw = "".join(c if (c.isalnum() or c in "-_") else "_" for c in str(text))
    return raw[:64] or "default"


def _atomic_write_text(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(text, encoding="utf-8")
    os.replace(tmp, path)


def _as_text(value: Any) -> str:
    if value is None:
        return ""
    if isinstance(value, str):
        return value
    if isinstance(value, dict):
        for key in ("final_answer", "answer", "content", "text"):
            if key in value:
                return str(value[key] or "")
        return json.dumps(value, ensure_ascii=False)
    return str(value)


def derive_call_tool(route: str) -> str:
    """LB-1.1：call_tool 由 route 强制派生，不再让 7B 自由填出矛盾组合。"""
    return {"code_sandbox": "code_sandbox", "search": "search",
            "cloud_base": "none", "no_tool": "none"}.get(str(route or ""), "none")


def route_class(route: str) -> str:
    """评测口径：cloud_base 与 no_tool 合并为 direct；code_sandbox/search/cloud 各自独立。"""
    r = str(route or "")
    if r in ("cloud_base", "no_tool"):
        return "direct"
    return r if r in ("code_sandbox", "search", "cloud") else "invalid"


def seed_payload(seeds: Optional[Sequence[Dict[str, Any]]], k: int = 3) -> List[Dict[str, str]]:
    out: List[Dict[str, str]] = []
    for s in list(seeds or [])[:k]:
        if isinstance(s, dict):
            out.append({"id": str(s.get("id", "")), "kind": str(s.get("kind", "")),
                        "signature": str(s.get("signature", "")),
                        "content": str(s.get("content", ""))[:300],
                        "scope": str(s.get("scope", ""))})
    return out


ROUTE_SYSTEM_PROMPT = (
    "你是小袁本地小脑的门控内核。根据用户给的任务描述，只输出一行 JSON，不要输出答案、代码或解释。"
    "JSON 键：route, risk, confidence, need_evidence, call_tool, failure_mode, memory_query。"
    "route 只能取四个值之一："
    "cloud_base（普通问答/解释/聊天/翻译/简单推理/直接回答，不调用工具）；"
    "code_sandbox（写代码/改代码/运行验证代码/调试程序/用 Python 计算）；"
    "search（需要联网检索最新资料、实时信息、外部来源或事实核验）；"
    "no_tool（明确要求不调用工具直接回答，与 cloud_base 同属 direct）。"
    "call_tool 必须与 route 一致：code_sandbox→code_sandbox，search→search，cloud_base/no_tool→none。"
    "risk 取 low/medium/high；confidence 是 0~1 小数；need_evidence 是布尔值；"
    "failure_mode 取 memory_missing/retrieval_missing/understanding_missing/"
    "alignment_missing/none；memory_query 是短字符串。"
)

ATTR_SYSTEM_PROMPT = (
    "你是小袁本地小脑的失败归因内核。只输出一行 JSON，不要输出答案。"
    "JSON 键：failure_mode, confidence, evidence。"
    "failure_mode 只能取：memory_missing（有可用种子/历史但没召回或没用）；"
    "retrieval_missing（该检索没检索、检索为空或契约缺失）；"
    "understanding_missing（读错格式/契约/边界/算法/下标/语法）；"
    "alignment_missing（偏离用户要求/语言/格式/目标）；none（成功或无错误）。"
)


def build_route_prompt(task: Dict[str, Any], self_state: Optional[Dict[str, Any]] = None,
                       seeds: Optional[Sequence[Dict[str, Any]]] = None) -> Dict[str, str]:
    """route 提示模板：训练与推理共用；改这里必须同步 prompt_version 与重新训练。"""
    lines = [f"任务家族：{task.get('family') or 'general'}",
             f"任务描述：{str(task.get('prompt') or '')[:500]}"]
    if task.get("last_error"):
        lines.append(f"上次错误：{str(task.get('last_error'))[:160]}")
    if task.get("mode"):
        lines.append(f"模式：{task.get('mode')}")
    sp = seed_payload(seeds)
    if sp:
        lines.append("已召回种子：" + "；".join(
            f"[{s.get('kind')}|{s.get('scope')}] {s.get('content')}" for s in sp))
    else:
        lines.append("已召回种子：无")
    lines.append("请判断应该走哪条 route，并输出 JSON。")
    return {"system": ROUTE_SYSTEM_PROMPT, "user": "\n".join(lines),
            "prompt_version": PROMPT_VERSION}


def build_attr_prompt(feedback: Dict[str, Any],
                      seeds: Optional[Sequence[Dict[str, Any]]] = None) -> Dict[str, str]:
    """归因提示模板：训练与推理共用。"""
    fb_text = str((feedback or {}).get("error") or "")[:300]
    user = (f"错误信息：{fb_text}\n"
            "可选 failure_mode 只有：memory_missing（没记住/没用种子）、retrieval_missing（没检索/契约缺失）、"
            "understanding_missing（理解/解析/边界/下标等理解错误）、alignment_missing（偏离用户要求/格式/语言）、none。\n"
            "请只输出 JSON：failure_mode, confidence, evidence。")
    return {"system": ATTR_SYSTEM_PROMPT, "user": user, "prompt_version": PROMPT_VERSION}


# ---------------------------------------------------------------------------
# 7B 内核协议 / 规则保底 / 7B 适配
# ---------------------------------------------------------------------------
class LocalBrainKernel(Protocol):
    name: str

    def route(self, task: Dict[str, Any], self_state: Dict[str, Any],
              seeds: List[Dict[str, Any]]) -> Dict[str, Any]: ...

    def summarize(self, context: Dict[str, Any]) -> Dict[str, Any]: ...

    def attribute(self, feedback: Dict[str, Any], self_state: Dict[str, Any],
                  seeds: Optional[List[Dict[str, Any]]] = None) -> Dict[str, Any]: ...


def validate_decision(raw: Any, fallback: Dict[str, Any]) -> Dict[str, Any]:
    """把 7B/规则输出夹成白名单决策；非法 → fallback；忽略 answer/final_answer。"""
    if not isinstance(raw, dict):
        out = dict(fallback)
        out["valid"] = False
        out["source"] = "fallback"
        out["call_tool"] = derive_call_tool(out.get("route", "cloud_base"))
        out["corrected"] = False
        return out
    route = raw.get("route")
    if route not in ROUTES:
        out = dict(fallback)
        out["valid"] = False
        out["source"] = "fallback"
        out["call_tool"] = derive_call_tool(out.get("route", "cloud_base"))
        out["corrected"] = False
        return out
    risk = raw.get("risk", "low")
    if risk not in RISKS:
        risk = "low"
    conf = raw.get("confidence", fallback.get("confidence", 0.5))
    try:
        conf = max(0.0, min(1.0, float(conf)))
    except Exception:  # noqa: BLE001
        conf = float(fallback.get("confidence", 0.5))
    fm = raw.get("failure_mode", fallback.get("failure_mode", "none"))
    if fm not in FAILURE_MODES:
        fm = "none"
    raw_call = str(raw.get("call_tool", "") or "")
    derived_call = derive_call_tool(route)
    corrected = raw_call != derived_call
    checklist = raw.get("checklist", [])
    if not isinstance(checklist, list):
        checklist = []
    return {
        "route": route,
        "route_class": route_class(route),
        "risk": risk,
        "confidence": round(conf, 4),
        "need_evidence": bool(raw.get("need_evidence", fallback.get("need_evidence", False))),
        "call_tool": derived_call,
        "raw_call_tool": raw_call[:20],
        "corrected": corrected,
        "failure_mode": fm,
        "should_escalate": bool(raw.get("should_escalate", False)),
        "memory_query": str(raw.get("memory_query", ""))[:240],
        "checklist": [str(x)[:200] for x in checklist[:8]],
        "valid": True,
        "source": str(raw.get("source") or "7b"),
    }


class RuleKernel:
    """永远可用的保底内核：不含 7B，符号规则 + 河图洛书门控给出同 schema 建议。"""

    name = "rule"
    version = "rule-1.0"

    def __init__(self, gate: Optional[HetuYaoGate] = None) -> None:
        self.gate = gate or HetuYaoGate()

    def route(self, task: Dict[str, Any], self_state: Dict[str, Any],
              seeds: List[Dict[str, Any]]) -> Dict[str, Any]:
        g = self.gate.classify(task)
        route = str(g.get("route_bias") or "cloud_base")
        if task.get("closed_book") and route == "search":
            route = "cloud_base"
        if task.get("allow_code") is False and route == "code_sandbox":
            route = "cloud_base"
        if task.get("force_rollback"):
            route = "no_tool"
        err = str(task.get("last_error") or "").strip()
        # 有错型且有种子/代码任务时，优先沙箱验证（规则兜底）
        if err and route in ("cloud_base", "no_tool") and not task.get("force_rollback"):
            if task.get("need_search"):
                route = "search"
            elif any(w in str(task.get("prompt") or "").lower()
                     for w in ("python", "code", "代码", "程序", "solution")):
                route = "code_sandbox"
        call_tool = {"code_sandbox": "code_sandbox", "search": "search",
                     "cloud_base": "none", "no_tool": "none"}.get(route, "none")
        fm = "none" if not err else self._failure_mode(err)
        return {
            "route": route, "risk": str(task.get("risk") or "low"),
            "confidence": 0.55,
            "need_evidence": bool(err or route == "code_sandbox"),
            "call_tool": call_tool, "failure_mode": fm,
            "should_escalate": False, "memory_query": err[:120],
            "checklist": ["先确认输入格式与约束", "读取外部反馈再修改", "保留基线 A 以便回滚"],
            "valid": True, "source": "rule",
            "gate": {"palace": g["palace_name"], "gate": g["gate_cn"],
                     "hexagram": g["hexagram"], "line": g["line"],
                     "yao_index": g["yao_index"], "criterion": g["criterion"]},
        }

    @staticmethod
    def _failure_mode(error: str) -> str:
        low = str(error or "").lower()
        if any(w in low for w in ("未检索", "没有检索", "检索失败", "搜索为空", "readme")):
            return "retrieval_missing"
        if any(w in low for w in ("没记住", "忘记", "忽略前面", "重复询问", "脱钩", "seed")):
            return "memory_missing"
        if any(w in low for w in ("用户要求", "语言", "格式", "对齐", "偏离", "口吻")):
            return "alignment_missing"
        if error_signature(error) != "UNKNOWN":
            return "understanding_missing"
        return "understanding_missing"

    def summarize(self, context: Dict[str, Any]) -> Dict[str, Any]:
        task = context.get("task") or {}
        return {"task_summary": str(task.get("prompt") or "")[:240],
                "feedback": str(task.get("last_error") or "")[:160],
                "seed_ids": list(context.get("seed_ids") or []), "source": "rule"}

    def attribute(self, feedback: Dict[str, Any], self_state: Dict[str, Any],
                  seeds: Optional[List[Dict[str, Any]]] = None) -> Dict[str, Any]:
        err = str((feedback or {}).get("error") or "")
        mode = self._failure_mode(err) if err else "none"
        return {"failure_mode": mode, "confidence": 0.5, "evidence": err[:200], "source": "rule"}


def _extract_json(text: str) -> Optional[Dict[str, Any]]:
    """从模型输出提取第一个合法 JSON 对象（容忍思考文本/代码围栏）。"""
    if not isinstance(text, str):
        return None
    t = text.strip()
    if t.startswith("```"):
        t = t.strip("`")
        if t.lower().startswith("json"):
            t = t[4:]
    candidates: List[int] = []
    idx = 0
    while True:
        i = t.find("{", idx)
        if i < 0:
            break
        candidates.append(i)
        idx = i + 1
        if len(candidates) >= 20:
            break
    dec = json.JSONDecoder()
    for i in candidates:
        try:
            obj, _end = dec.raw_decode(t[i:])
            if isinstance(obj, dict):
                return obj
        except Exception:  # noqa: BLE001
            continue
    return None


class SevenBKernel:
    """7B 可塑内核适配器：只收建议 JSON；非法/越界 → RuleKernel；不输出答案。"""

    def __init__(self, invoker: Callable[[str], Any], *, rule: Optional[RuleKernel] = None,
                 version: str = "local-7b", name: str = "7b") -> None:
        if not callable(invoker):
            raise TypeError("invoker must be callable")
        self.invoker = invoker
        self.rule = rule or RuleKernel()
        self.version = version
        self.name = name
        self.calls = 0
        self.invalid = 0
        self.last_error = ""
        self.last_prompt = ""
        self.last_raw = ""
        self.last_latency_s = 0.0

    def _call(self, prompt: Any, prefill: str = "") -> Optional[Dict[str, Any]]:
        self.calls += 1
        self.last_prompt = str(prompt)
        t0 = time.time()
        try:
            if prefill:
                try:
                    raw = self.invoker(prompt, prefill=prefill)
                except TypeError:
                    raw = self.invoker(prompt)
            else:
                raw = self.invoker(prompt)
        except Exception as exc:  # noqa: BLE001
            self.invalid += 1
            self.last_error = f"{type(exc).__name__}: {exc}"[:200]
            self.last_latency_s = round(time.time() - t0, 3)
            return None
        self.last_latency_s = round(time.time() - t0, 3)
        self.last_raw = (str(raw) if not isinstance(raw, (dict, list))
                         else json.dumps(raw, ensure_ascii=False))[:1200]
        if isinstance(raw, dict):
            return raw
        obj = _extract_json(str(raw or ""))
        if obj is None:
            self.invalid += 1
            self.last_error = "invalid_json"
            return None
        return obj

    @staticmethod
    def _seed_payload(seeds: List[Dict[str, Any]]) -> List[Dict[str, str]]:
        return [{"id": s.get("id", ""), "kind": s.get("kind", ""),
                 "signature": s.get("signature", ""),
                 "content": s.get("content", ""), "scope": s.get("scope", "")}
                for s in seeds[:3]]

    def route(self, task: Dict[str, Any], self_state: Dict[str, Any],
              seeds: List[Dict[str, Any]]) -> Dict[str, Any]:
        prompt = build_route_prompt(task, self_state, seeds)
        raw = self._call(prompt, prefill="</think>\n\n")
        if raw is None:
            out = validate_decision(None, self.rule.route(task, self_state, seeds))
            out["prompt_version"] = PROMPT_VERSION
            return out
        out = validate_decision(raw, self.rule.route(task, self_state, seeds))
        out["source"] = "7b" if out.get("valid") else "7b_invalid"
        out["model"] = self.version
        out["prompt_version"] = PROMPT_VERSION
        return out

    def summarize(self, context: Dict[str, Any]) -> Dict[str, Any]:
        payload = {"kind": "summarize",
                   "task": {k: (context.get("task") or {}).get(k)
                            for k in ("prompt", "family", "last_error")},
                   "seeds": self._seed_payload(context.get("seeds") or [])}
        raw = self._call("你是小脑摘要内核。只输出 JSON：task_summary, seed_ids, source。\n"
                         + json.dumps(payload, ensure_ascii=False), prefill="</think>\n\n")
        if not isinstance(raw, dict) or not raw.get("task_summary"):
            return self.rule.summarize(context)
        return {"task_summary": str(raw.get("task_summary"))[:240],
                "feedback": str(raw.get("feedback", ""))[:160],
                "seed_ids": list(context.get("seed_ids") or []), "source": "7b"}

    def attribute(self, feedback: Dict[str, Any], self_state: Dict[str, Any],
                  seeds: Optional[List[Dict[str, Any]]] = None) -> Dict[str, Any]:
        prompt = build_attr_prompt(feedback, seeds)
        raw = self._call(prompt, prefill="</think>\n\n")
        if not isinstance(raw, dict) or raw.get("failure_mode") not in FAILURE_MODES:
            fb = self.rule.attribute(feedback, self_state, seeds)
            fb["source"] = "rule" if raw is None else "7b_invalid"
            fb["prompt_version"] = PROMPT_VERSION
            return fb
        try:
            conf = float(raw.get("confidence", 0.5) or 0.5)
        except Exception:  # noqa: BLE001
            conf = 0.5
        return {"failure_mode": raw["failure_mode"], "confidence": conf,
                "evidence": str(raw.get("evidence", ""))[:200], "source": "7b",
                "prompt_version": PROMPT_VERSION}

    def health(self) -> Dict[str, Any]:
        return {"name": self.name, "version": self.version, "calls": self.calls,
                "invalid": self.invalid, "last_error": self.last_error,
                "last_latency_s": self.last_latency_s, "status": "shadow"}


# ---------------------------------------------------------------------------
# 统一运行时
# ---------------------------------------------------------------------------
class LocalBrainRuntime:
    """本地小脑统一运行时：一个 trace 走完五位一体。"""

    def __init__(self, *, data_dir: Optional[str | Path] = None,
                 kernel: Optional[LocalBrainKernel] = None,
                 seed_store: Optional[SeedStore] = None,
                 session_id: str = "default", max_attempts: int = 4,
                 gate: Optional[HetuYaoGate] = None,
                 field_model: Optional[WanwuFieldModel] = None,
                 governance: Optional[GovernanceBoard] = None) -> None:
        self.data_dir = Path(data_dir) if data_dir else Path(
            os.environ.get("XIAOYUAN_LOCAL_BRAIN_DIR")
            or Path(__file__).resolve().parents[1] / "data" / "local_brain")
        self.data_dir.mkdir(parents=True, exist_ok=True)
        self.session_id = str(session_id or "default")
        self.max_attempts = max(1, int(max_attempts))
        self.gate = gate or HetuYaoGate()
        self.field = field_model or WanwuFieldModel()
        self.rule = RuleKernel(gate=self.gate)
        self.kernel: LocalBrainKernel = kernel if kernel is not None else self.rule
        if isinstance(self.kernel, SevenBKernel):
            self.kernel.rule = self.rule
        self.seed_store = seed_store if seed_store is not None else SeedStore(
            self.data_dir / "seed_store.jsonl")
        self.sense = SenseIntake(self.data_dir / "sense_events.jsonl")
        self.yujia = YujiaInteraction()
        self.governance = governance or GovernanceBoard(self.data_dir / "governance.json")
        self.guanshiyin = Guanshiyin(self.sense)
        self.guanzizai = Guanzizai()
        self.kongdian = KongdianChangjia()
        self._trace_path = self.data_dir / "traces.jsonl"
        self._self_dir = self.data_dir / "self_state"
        self._task_dir = self.data_dir / "task_state"
        self._self_dir.mkdir(parents=True, exist_ok=True)
        self._task_dir.mkdir(parents=True, exist_ok=True)
        self.rhythm = BrainRhythm(self)

    # ---- 持久化 ----
    def _self_path(self, session_id: Optional[str] = None) -> Path:
        return self._self_dir / f"{_stem(session_id or self.session_id)}.json"

    def _task_path(self, task_id: str) -> Path:
        return self._task_dir / f"{_stem(task_id)}.json"

    def load_self_state(self, session_id: Optional[str] = None) -> SelfState:
        p = self._self_path(session_id)
        if p.exists():
            try:
                return SelfState.from_dict(json.loads(p.read_text(encoding="utf-8")))
            except Exception:  # noqa: BLE001
                pass
        return SelfState(session_id=str(session_id or self.session_id))

    def save_self_state(self, state: SelfState) -> None:
        state.updated_at = _now()
        _atomic_write_text(self._self_path(state.session_id),
                           json.dumps(state.to_dict(), ensure_ascii=False, indent=2))

    def load_task_state(self, task_id: str) -> TaskState:
        p = self._task_path(task_id)
        if p.exists():
            try:
                return TaskState.from_dict(json.loads(p.read_text(encoding="utf-8")))
            except Exception:  # noqa: BLE001
                pass
        return TaskState(task_id=str(task_id))

    def save_task_state(self, ts: TaskState) -> None:
        ts.updated_at = _now()
        _atomic_write_text(self._task_path(ts.task_id),
                           json.dumps(ts.to_dict(), ensure_ascii=False, indent=2))

    def recent_traces(self, limit: int = 30) -> List[Dict[str, Any]]:
        if not self._trace_path.exists():
            return []
        rows: List[Dict[str, Any]] = []
        for line in self._trace_path.read_text(encoding="utf-8").splitlines()[-max(1, int(limit)):]:
            line = line.strip()
            if not line:
                continue
            try:
                rows.append(json.loads(line))
            except Exception:  # noqa: BLE001
                continue
        return rows

    # ---- 内部：路由与归因 ----
    def _route(self, task: Dict[str, Any], state: SelfState,
               seeds: List[Seed], gate_res: Dict[str, Any]) -> Dict[str, Any]:
        seed_dicts = [s.to_dict() for s in seeds]
        fb = self.rule.route(task, state.to_dict(), seed_dicts)
        try:
            raw = self.kernel.route(task, state.to_dict(), seed_dicts)
        except Exception as exc:  # noqa: BLE001
            raw = None
            fb["_kernel_error"] = f"{type(exc).__name__}: {exc}"[:160]
        # 若 7B 输出有效且通过了字段白名单，就采用；否则规则兜底
        out = validate_decision(raw, fb)
        if out.get("valid") and out.get("source") == "7b":
            out["source"] = "7b"
        elif not out.get("valid"):
            out["source"] = "fallback"
        # 万物场论审计：如果越界，用规则路由覆盖，保证硬约束
        fv = self.field.validate_decision(out, task, seed_dicts)
        if fv.get("conflict"):
            out = dict(fb)
            out["source"] = "rule_field_override"
            out["field_override"] = fv.get("conflicts", [])
        else:
            out["field_coherence"] = fv.get("coherence")
        out.setdefault("gate", {"palace": gate_res.get("palace_name"),
                                "gate": gate_res.get("gate_cn"),
                                "hexagram": gate_res.get("hexagram"),
                                "line": gate_res.get("line"),
                                "yao_index": gate_res.get("yao_index"),
                                "criterion": gate_res.get("criterion")})
        return out

    def _attribute(self, feedback: Dict[str, Any], state: SelfState,
                   seeds: List[Seed]) -> Dict[str, Any]:
        seed_dicts = [s.to_dict() for s in seeds]
        try:
            raw = self.kernel.attribute(feedback, state.to_dict(), seed_dicts)
        except Exception:  # noqa: BLE001
            raw = None
        if isinstance(raw, dict) and raw.get("failure_mode") in FAILURE_MODES:
            out = dict(raw)
            out["failure_mode"] = raw["failure_mode"]
            try:
                out["confidence"] = float(raw.get("confidence", 0.5) or 0.5)
            except Exception:  # noqa: BLE001
                out["confidence"] = 0.5
            out["evidence"] = str(raw.get("evidence", ""))[:200]
            out["source"] = str(raw.get("source") or "kernel")
            return out
        fb = self.rule.attribute(feedback, state.to_dict(), seed_dicts)
        fb["source"] = "fallback"
        return fb

    # ---- begin ----
    def begin(self, task: Dict[str, Any], *, session_id: Optional[str] = None) -> Dict[str, Any]:
        sid = str(session_id or task.get("session_id") or self.session_id)
        state = self.load_self_state(sid)
        state.goal = str(task.get("goal") or task.get("prompt") or state.goal)[:500]
        state.mode = str(task.get("mode") or state.mode)
        for c in (task.get("commitments") or []):
            if str(c) not in state.commitments:
                state.commitments.append(str(c)[:200])
                state.commitments = state.commitments[-12:]
        self.save_self_state(state)

        task_id = str(task.get("task_id") or _safe_id("task"))
        ts = self.load_task_state(task_id)
        ts.prompt = str(task.get("prompt") or ts.prompt)[:2000]
        ts.family = str(task.get("family") or ts.family)
        self.save_task_state(ts)

        # 前五识/观世音：接收而不粘着（原始采集，不贴好坏标签）
        self.guanshiyin.collect("ear", ts.prompt, source="user")
        if task.get("last_error"):
            self.guanshiyin.collect("eye", str(task["last_error"]), source="feedback")
        self.guanshiyin.collect("body", {"budget": task.get("budget", {})}, source="runtime")

        seeds = self.seed_store.recall(error=str(task.get("last_error") or ""),
                                       family=ts.family, task_id=task_id, k=3)
        gate_res = self.gate.classify(task)
        decision = self._route(task, state, seeds, gate_res)
        field_verdict = self.field.validate_decision(decision, task, [s.to_dict() for s in seeds])
        profile = self.yujia.observe(task)
        decision["checklist"] = self.yujia.adapt_checklist(profile, decision.get("checklist", []))
        resonance = self.yujia.resonance(profile, decision, [s.to_dict() for s in seeds])
        boundary = state.check_boundary("route:" + str(decision.get("route")))
        ctx = {
            "task": dict(task), "task_id": task_id, "session_id": sid,
            "self_state": state.to_dict(), "seeds": [s.to_dict() for s in seeds],
            "seed_ids": [s.id for s in seeds], "decision": decision,
            "gate": gate_res, "field_verdict": field_verdict,
            "profile": profile.to_dict(), "resonance": resonance,
            "boundary": boundary, "task_state": ts.to_dict(),
        }
        return ctx

    # ---- 主流程 ----
    def run_task(self, task: Dict[str, Any], *,
                 base_fn: Callable[[Dict[str, Any], Dict[str, Any]], Any],
                 judge_fn: Callable[[Dict[str, Any], str, Optional[str], Dict[str, Any]], Any],
                 candidate_fn: Optional[Callable[[Dict[str, Any], Dict[str, Any]], Any]] = None,
                 session_id: Optional[str] = None) -> Dict[str, Any]:
        trace_id = "lb_" + uuid.uuid4().hex[:16]
        ctx = self.begin(task, session_id=session_id)
        task_id = ctx["task_id"]
        ts = self.load_task_state(task_id)
        state = self.load_self_state(ctx["session_id"])
        seeds = [s for s in (self.seed_store.get(sid) for sid in ctx["seed_ids"]) if s is not None]
        decision = ctx["decision"]
        route = str(decision.get("route") or "cloud_base")

        # 1) 满血基线 A：永远先跑
        base_error = ""
        try:
            base_out = base_fn(task, ctx)
            base_answer = _as_text(base_out)
            base_score = base_out.get("score") if isinstance(base_out, dict) else None
        except Exception as exc:  # noqa: BLE001
            base_answer, base_score = "", None
            base_error = f"base_error:{type(exc).__name__}: {exc}"[:200]

        # 2) 按路由起候选（只一类，不优回 A）
        cand_answer: Optional[str] = None
        cand_out: Any = None
        cand_error = ""
        if route in ("code_sandbox", "search") and candidate_fn is not None:
            try:
                cand_out = candidate_fn(task, ctx)
                cand_answer = _as_text(cand_out) or None
            except Exception as exc:  # noqa: BLE001
                cand_error = f"candidate_error:{type(exc).__name__}: {exc}"[:200]
                cand_answer = None

        # 3) 外部裁判
        verdict: Dict[str, Any] = {}
        try:
            v = judge_fn(task, base_answer, cand_answer, ctx)
            if isinstance(v, dict):
                verdict = dict(v)
            elif isinstance(v, bool):
                verdict = {"winner": "candidate" if v and cand_answer is not None else "base",
                           "improved": bool(v), "external": True}
        except Exception as exc:  # noqa: BLE001
            verdict = {"winner": "base", "improved": False, "external": False,
                       "error": f"judge_error:{type(exc).__name__}: {exc}"[:200]}

        external = bool(verdict.get("external", True))
        winner = str(verdict.get("winner") or "base")
        if cand_answer is None:
            winner = "base"
        if "improved" in verdict:
            accepted = bool(verdict["improved"]) and winner == "candidate" and external
        else:
            accepted = winner == "candidate" and external
        rollback = bool(cand_answer is not None and not accepted)
        final_answer = cand_answer if accepted else base_answer
        final_source = "candidate" if accepted else "base"

        feedback = dict(verdict.get("feedback") or {})
        error = str(feedback.get("error") or task.get("last_error") or base_error or "")
        if error and not feedback.get("error"):
            feedback["error"] = error
        feedback.setdefault("signature", error_signature(error) if error else "UNKNOWN")
        attribution = self._attribute(feedback, state, seeds) if error else {
            "failure_mode": "none", "confidence": 0.5, "evidence": "", "source": "none"}

        # 4) 写回：只外部确认才 active；失败/回滚只 credit/loss
        seeds_written: List[str] = []
        principle = str(verdict.get("principle") or feedback.get("principle")
                        or (cand_out.get("principle") if isinstance(cand_out, dict) else "") or "")
        if accepted and external and principle:
            scope = f"family:{ts.family}" if ts.family else f"task:{task_id}"
            s = self.seed_store.add(
                kind=str(feedback.get("kind") or "skill"),
                signature=str(feedback["signature"]), content=principle,
                scope=scope, provenance=[task_id, trace_id],
                external=True, evidence_ok=True, confidence=0.6)
            seeds_written.append(s.id)
        for s in seeds:
            if s is not None:
                self.seed_store.credit(s.id, win=accepted)

        # 5) 状态更新
        if not accepted and error:
            mode = str(attribution.get("failure_mode") or "understanding_missing")
            if mode not in state.failure_hypotheses:
                state.failure_hypotheses.append(mode)
                state.failure_hypotheses = state.failure_hypotheses[-8:]
        if rollback:
            state.failure_hypotheses.append(f"rollback:{route}")
            state.failure_hypotheses = state.failure_hypotheses[-8:]
        state.checkpoint = {"trace_id": trace_id, "task_id": task_id,
                            "best_answer": final_answer[:240], "route": route}
        self.save_self_state(state)

        ts.attempts.append({"round": len(ts.attempts) + 1, "trace_id": trace_id,
                            "route": route, "route_source": decision.get("source"),
                            "accepted": accepted, "rollback": rollback,
                            "attribution": attribution})
        if accepted or not ts.best_answer:
            ts.best_answer, ts.best_route = final_answer, route
        ts.rollback_point = {"trace_id": trace_id, "route": route} if rollback else ts.rollback_point
        ts.stop_reason = "accepted" if accepted else ("rollback" if rollback else "no_candidate")
        ts.status = "done"
        self.save_task_state(ts)

        field_after = self.field.observe({"task_id": task_id, "route": route,
                                          "accepted": accepted, "rollback": rollback})
        recent = self.recent_traces(limit=20)
        scan = self.guanzizai.scan(state, self.seed_store, recent)
        profile = UserProfile(**ctx["profile"])

        five = {
            "hetu": {k: ctx["gate"].get(k) for k in
                     ("palace", "palace_name", "gate", "gate_cn", "hexagram", "upper",
                      "lower", "line", "position", "yao_index", "route_bias", "criterion",
                      "table_size", "is_classical_text")},
            "wanyi": {"field": field_after, "validation": "external_judge" if external else "unverified",
                      "decision_valid": bool(decision.get("valid")),
                      "conflict": bool(ctx["field_verdict"].get("conflict"))},
            "weishi": {"self_id": state.self_id, "session_id": ctx["session_id"],
                       "task_id": task_id, "seed_ids": ctx["seed_ids"],
                       "seeds_written": list(seeds_written),
                       "failure_mode": attribution.get("failure_mode"),
                       "boundary_ok": bool(ctx["boundary"].get("ok"))},
            "yujia": {"profile": ctx["profile"], "resonance": ctx["resonance"],
                      "judge": verdict.get("judge", "external"), "external": external,
                      "winner": winner, "improved": accepted},
            "evolution_wukong": {"accepted": accepted, "rollback": rollback,
                                 "negative_gain": rollback, "stop_reason": ts.stop_reason,
                                 "self_scan": {"findings": scan.get("findings", []),
                                               "n_proposals": len(scan.get("proposals", []))},
                                 "governance": self.governance.summary()},
        }
        kernel_name = getattr(self.kernel, "name", type(self.kernel).__name__)
        trace = {
            "trace_id": trace_id, "version": LOCAL_BRAIN_VERSION,
            "task_id": task_id, "session_id": ctx["session_id"],
            "prompt": str(task.get("prompt") or "")[:500],
            "route": route, "route_source": decision.get("source"),
            "decision": decision, "base_answer": base_answer[:800],
            "candidate_answer": (cand_answer or "")[:800],
            "final_answer": final_answer[:800], "final_source": final_source,
            "accepted": accepted, "rollback": rollback,
            "external_judge": external, "seed_ids": ctx["seed_ids"],
            "seeds_written": seeds_written, "attribution": attribution,
            "feedback": feedback, "five_in_one": five,
            "self_state": {"goal": state.goal,
                           "failure_hypotheses": list(state.failure_hypotheses),
                           "checkpoint": dict(state.checkpoint)},
            "kernel": kernel_name, "model_version": getattr(self.kernel, "version", ""),
            "created_at": _now(),
        }
        with self._trace_path.open("a", encoding="utf-8") as fh:
            fh.write(json.dumps(trace, ensure_ascii=False) + "\n")
        out = dict(trace)
        out["health"] = self.health()
        return out

    # ---- 24h 节律 ----
    def run_rhythm(self, *, cycles: int = 24, interval_s: float = 0.0) -> Dict[str, Any]:
        return self.rhythm.run(cycles=cycles, interval_s=interval_s)

    def health(self) -> Dict[str, Any]:
        k = getattr(self.kernel, "health", None)
        return {
            "version": LOCAL_BRAIN_VERSION,
            "status": "online",
            "kernel": k() if callable(k) else {"name": getattr(self.kernel, "name", "?")},
            "gate": self.gate.summary(),
            "field": self.field.snapshot(),
            "seeds": self.seed_store.summary()["n"],
            "active_seeds": len(self.seed_store.active()),
            "rhythm_tick": self.rhythm.tick_count,
            "governance": self.governance.summary(),
            "data_dir": str(self.data_dir),
            "admission_basis": "external",
            "local_is_admission": False,
        }


__all__ = [
    "LOCAL_BRAIN_VERSION", "ROUTES", "RISKS", "FAILURE_MODES", "SEED_KINDS",
    "LocalBrainKernel", "RuleKernel", "SevenBKernel", "LocalBrainRuntime",
    "validate_decision", "_extract_json",
]