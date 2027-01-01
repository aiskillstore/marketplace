# -*- coding: utf-8 -*-
"""integrated_brain.py —— LB-1.2 一体小脑。

硬约束：
  * 7B 在同一次自回归生成里先吐 <DECISION>{...}</DECISION>，再吐 <ANSWER>...</ANSWER>；
  * runtime 不持有任何外部认知路由表或小分类器，只解析、校验、做安全短路、执行工具、写状态；
  * 末那识状态（SelfState）与阿赖耶识种子（SeedStore）进入 7B 输入；7B 输出末端认知字段
    （confidence/hedge/stop/risk/boundary_ok/goal_aligned/failure_mode/memory_write）；
  * 外部裁判确认失败后，runtime 才把 7B 的归因/memory_write/裁判 principle 写入种子库或更新 SelfState；
  * 万物场论作为独立多任务能力，由同一个 LoRA 权重在 <FIELD>{...}</FIELD> 格式下输出推演结果。
"""
from __future__ import annotations

import json
import math
import os
import re
import time
import uuid
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional, Sequence

from .evolution import BrainRhythm, Guanshiyin, Guanzizai, KongdianChangjia
from .governance import GovernanceBoard
from .hetu_luoshu import HetuYaoGate
from .local_brain import (_atomic_write_text, _extract_json, _safe_id, _stem,
                          route_class)
from .wanwu_field import WanwuFieldModel
from .weishi import Seed, SeedStore, SelfState, TaskState, SenseIntake, error_signature
from .yujia import YujiaInteraction
from .repair import (REPAIR_PROMPT_VERSION as REPAIR_V15_PROMPT_VERSION,
                     REPAIR_SYSTEM as REPAIR_V15_SYSTEM,
                     build_repair_prompt as build_v15_repair_prompt,
                     clean_repair_output as clean_v15_repair_output)

INTEGRATED_VERSION = "2.0"
INTEGRATED_PROMPT_VERSION = "integrated-prompt-v2"
INTEGRATED_PROMPT_VERSION_QWEN3 = "integrated-prompt-qwen3-v1"
SIGN_PROMPT_VERSION = "integrated-sign-prompt-v1"
ROUTE_VALUES = ("code_sandbox", "search", "cloud", "no_tool")
TOOL_VALUES = ("run_code", "search")
RISKS = ("low", "medium", "high")
FAILURE_MODES = ("memory_missing", "retrieval_missing", "understanding_missing",
                 "alignment_missing", "none")
SIGN_VALUES = ("accept", "revise", "reject")
ANSWER_SOURCES = ("local_7b", "cloud_candidate", "tool_result", "none")
NEXT_VALUES = ("none", "retry", "another_tool", "stop")
REPAIR_NEXT_VALUES = ("none", "local_repair", "cloud_retry", "switch_tool", "stop")
REPAIR_PROMPT_VERSION = "integrated-repair-prompt-v1"
# v3.1 C2：末那状态模式/目标来源/状态行为差异键。prepare() 不再把 task.prompt 自动当 goal。
STATE_MODES = ("full", "no_self_state")
GOAL_SOURCES = ("task", "self_state", "none")
STATE_BEHAVIOR_KEYS = ("route", "confidence", "hedge", "stop", "risk",
                       "goal_aligned", "failure_mode")

def letter_probs_from_logprobs(last_logprobs: Any, letters: Sequence[str],
                               raw_text: str = "",
                               fallback_default: str = "") -> Tuple[Dict[str, float], str]:
    """从 Ollama logprobs（top_logprobs 含候选字母 token）计算给定 letters 的归一化概率。

    扫描生成序列中首个“真实生成 token 属于 letters”的位置，从该位置 top_logprobs
    聚合各字母（合并大小写/前导空格）概率并归一化；logprobs 缺失或未命中时回退解析
    raw_text 中的字母（one-hot）；仍无则均匀分布。通用支持 A/B/C/D 与 D/S/C/U 等。
    """
    keys = tuple(str(k).strip().upper() for k in letters if str(k).strip())
    if not keys:
        return {}, "empty_letters"
    key_set = set(keys)
    if isinstance(last_logprobs, list):
        for pos, tok_info in enumerate(last_logprobs):
            if not isinstance(tok_info, dict):
                continue
            actual = str(tok_info.get("token") or "").strip().upper()
            if actual not in key_set:
                continue
            tops = tok_info.get("top_logprobs") or []
            raw_scores: Dict[str, float] = {}
            if isinstance(tops, list):
                for cand in tops:
                    if not isinstance(cand, dict):
                        continue
                    t = str(cand.get("token") or "").strip().upper()
                    if t in key_set:
                        try:
                            lp = float(cand["logprob"])
                        except Exception:
                            continue
                        if t not in raw_scores:
                            raw_scores[t] = lp
                        else:
                            a, b = raw_scores[t], lp
                            m = max(a, b)
                            raw_scores[t] = m + math.log(math.exp(a - m) + math.exp(b - m))
            if raw_scores:
                min_lp = min(raw_scores.values())
                floor_lp = min_lp - 3.0
                probs_raw = {k: math.exp(raw_scores.get(k, floor_lp)) for k in keys}
                tot = sum(probs_raw.values()) or 1.0
                probs = {k: round(v / tot, 6) for k, v in probs_raw.items()}
                diff = round(1.0 - sum(probs.values()), 6)
                best_k = max(probs, key=lambda k: probs[k])
                probs[best_k] = round(probs[best_k] + diff, 6)
                return probs, f"logprobs_pos{pos}"
            # top_logprobs 里没找到该 token 时至少给实际生成 token 高置信兜底
            onehot = {k: (0.97 if k == actual else 0.01) for k in keys}
            s = sum(onehot.values())
            return {k: round(v / s, 6) for k, v in onehot.items()}, f"logprobs_self_pos{pos}"
    m = re.search(r'(?<![A-Za-z])(' + "|".join(re.escape(k) for k in keys) + r')(?![A-Za-z])',
                  str(raw_text or ""), re.I)
    ch = m.group(1).upper() if m else ""
    if not ch:
        probs = {k: round(1.0 / len(keys), 6) for k in keys}
        best_k = max(probs, key=lambda k: probs[k])
        probs[best_k] = round(1.0 - sum(v for k, v in probs.items() if k != best_k), 6)
        return probs, "fallback_uniform"
    return {k: (1.0 if k == ch else 0.0) for k in keys}, "fallback_text"


# 训练与推理共用；只给格式/schema，不给“写代码→code_sandbox / 联网→search”之类的路由规则。
INTEGRATED_SYSTEM_PROMPT = (
    "你是小袁本地小脑。只按下面格式输出，先决策再回答，不要解释格式以外的话：\n"
    '<DECISION>{"route":"code_sandbox|search|cloud|no_tool","tools":["run_code"|"search"|...],'
    '"confidence":0.0,"hedge":false,"stop":false,"risk":"low|medium|high",'
    '"boundary_ok":true,"goal_aligned":true,"failure_mode":"none|memory_missing|'
    'retrieval_missing|understanding_missing|alignment_missing","memory_write":""}'
    "</DECISION><ANSWER>回答正文</ANSWER>"
)
# 签收器：Verifier 之后由同一 7B 的同一 LoRA 生成；外脑只供候选，内脑签收。
SIGN_SYSTEM_PROMPT = (
    "你是小袁本地小脑的签收器。根据任务、约束、候选答案和验证结果，只输出一行：\n"
    '<SIGN>{"sign":"accept|revise|reject","reason":"简短理由",'
    '"answer_source":"cloud_candidate|local_7b|tool_result|none",'
    '"confidence":0.0,"evidence_refs":["..."],"next":"none|retry|another_tool|stop",'
    '"final_answer":"",'
    '"repair_plan":{"failure_mode":"none|memory_missing|retrieval_missing|'
    'understanding_missing|alignment_missing|logic_error|format_error|tool_error|unknown",'
    '"error_locator":"","repair_hint":"","candidate_id":"",'
    '"next_action":"local_repair|cloud_retry|switch_tool|stop",'
    '"fallback_action":"cloud_retry|switch_tool|stop|none"}}</SIGN>\n'
    "只按证据签收：外部测试/rubric 通过才可 accept 并视为已核验；无验证可 accept 但标 unverified；"
    "证据显示失败或违反约束就 reject 或 revise；失败时必须给 repair_plan，指出最小修复动作，"
    "不要同路空重画。"
)
REPAIR_SYSTEM_PROMPT = (
    "你是小袁本地修复器。只输出一个最小修复补丁或完整函数，不超过600字；"
    "只改错误定位涉及的部分，不要解释，不要复述题目，不要输出整篇答案。"
)
# “删外部路由 prompt”测试用：只保留输出标签与空键骨架，不给任何枚举说明。
INTEGRATED_SYSTEM_STRIPPED = (
    "只输出：<DECISION>{}</DECISION><ANSWER>...</ANSWER>"
)

FIELD_SYSTEM_PROMPT = (
    "你是小袁本地小脑的万物场论推演模块。只输出一行 <FIELD>{JSON}</FIELD>，不要解释。"
)
FIELD_PROMPT_VERSION = "integrated-field-prompt-v1"


def _short(text: Any, n: int) -> str:
    return str(text or "").replace("\n", " ")[:n]


def format_state_text(state: Optional[Dict[str, Any]]) -> str:
    """把末那识状态压成 7B 可读的一行；这本身不做任何路由判断。"""
    s = state or {}
    goal = _short(s.get("goal"), 120) or "无"
    commits = "、".join(_short(c, 40) for c in (s.get("commitments") or [])[-3:]) or "无"
    bounds = "、".join(_short(b, 40) for b in (s.get("boundaries") or [])[-4:]) or "无"
    fails = "、".join(_short(f, 30) for f in (s.get("failure_hypotheses") or [])[-4:]) or "无"
    budget = _short(s.get("budget"), 80) if isinstance(s.get("budget"), str) else _short(
        json.dumps(s.get("budget") or {}, ensure_ascii=False), 80)
    mode = _short(s.get("mode"), 40) or "无"
    base = (f"目标={goal}；承诺={commits}；边界={bounds}；失败假设={fails}；"
            f"预算={budget or '无'}；模式={mode}；"
            f"压力={float(s.get('pressure') or 0.0):.2f}；负载={float(s.get('load') or 0.0):.2f}")
    cp = s.get("checkpoint") or {}
    if isinstance(cp, dict) and cp:
        base += "；检查点=" + _short(cp.get("task_id") or cp.get("current_task_id") or cp.get("trace_id") or "", 60)
    stack = s.get("goal_stack") or []
    if stack:
        items = []
        for g in stack[-4:]:
            if isinstance(g, dict):
                items.append(_short(g.get("goal"), 50))
            else:
                items.append(_short(g, 50))
        base += "；目标栈=" + " > ".join(items)
    if s.get("parent_goal"):
        base += "；上溯目标=" + _short(s.get("parent_goal"), 60)
    return base


PROMPT_FAMILIES = {"code", "direct", "search", "safety"}


def format_seed_text(seeds: Optional[Sequence[Dict[str, Any]]], k: int = 3) -> str:
    """v6.1 断点C：种子以“可选决策约束”结构化进入 prompt（不再只靠长叙述）。

    * seed_applicable=False 的种子不注入；
    * soft 方向只给方向/动作提示，不封工具；只有 strength=hard 才带“禁止路由”硬规则；
    * 每条约束输出：类型/作用域/强度/约束类型 + 内容 + 路由提示/动作提示/期望/兜底/前提/禁止。
    """
    items = []
    for s in list(seeds or []):
        if isinstance(s, dict):
            if s.get("seed_applicable") is False:
                continue
            kind = s.get("kind", "")
            scope = str(s.get("scope", ""))
            scope_disp = "family" if scope.startswith("family:") else scope
            strength = str(s.get("strength") or "soft")
            ctype = str(s.get("constraint_type") or ("rule" if strength == "hard" else "optional"))
            route_hint = str(s.get("route_hint") or s.get("expected_route") or "")
            action_hint = str(s.get("action_hint") or "")
            extra = ""
            if s.get("expected_route") or s.get("fallback_route"):
                extra = f"，期望={s.get('expected_route') or '-'}，兜底={s.get('fallback_route') or '-'}"
            if route_hint and f"期望={route_hint}" not in extra:
                extra += f"，路由提示={route_hint}"
            if action_hint:
                extra += f"，动作提示={_short(action_hint, 60)}"
            if s.get("precondition"):
                extra += f"，前提={_short(s.get('precondition'), 60)}"
            if s.get("forbidden_routes") and strength == "hard":
                extra += "，禁止=" + ",".join(str(x) for x in s.get("forbidden_routes"))
            items.append(f"[{kind}|{scope_disp}|{strength}|{ctype}] {_short(s.get('content',''), 180)}{extra}")
        elif isinstance(s, Seed):
            if not s.seed_applicable:
                continue
            scope_disp = "family" if s.scope.startswith("family:") else s.scope
            ctype = s.constraint_type or ("rule" if s.strength == "hard" else "optional")
            route_hint = s.route_hint or s.expected_route
            extra = ""
            if s.expected_route or s.fallback_route:
                extra = f"，期望={s.expected_route or '-'}，兜底={s.fallback_route or '-'}"
            if route_hint and f"期望={route_hint}" not in extra:
                extra += f"，路由提示={route_hint}"
            if s.action_hint:
                extra += f"，动作提示={_short(s.action_hint, 60)}"
            if s.precondition:
                extra += f"，前提={_short(s.precondition, 60)}"
            if s.forbidden_routes and s.strength == "hard":
                extra += "，禁止=" + ",".join(str(x) for x in s.forbidden_routes)
            items.append(f"[{s.kind}|{scope_disp}|{s.strength}|{ctype}] {_short(s.content, 180)}{extra}")
    return "；".join(items) if items else "无"


def build_integrated_prompt(task: Dict[str, Any], self_state: Optional[Dict[str, Any]] = None,
                            seeds: Optional[Sequence[Dict[str, Any]]] = None,
                            last_error: str = "", system_prompt: Optional[str] = None,
                            prompt_version: str = INTEGRATED_PROMPT_VERSION) -> Dict[str, str]:
    lines = [f"任务：{_short(task.get('prompt'), 600)}"]
    # 修复断线：orchestrator/ChatAgent 写入 task['context']（私聊最近记录+RAM工作缓冲），
    # 此前 build_integrated_prompt 未读取导致 7B 看不到上下文。非空时接入 prompt。
    ctx = task.get("context")
    if ctx:
        ctx_txt = _short(str(ctx).strip(), 900)
        if ctx_txt:
            lines.append(f"上下文：{ctx_txt}")
    fam = str(task.get("family") or "")
    if fam in PROMPT_FAMILIES:
        lines.append(f"任务家族：{fam}")
    if task.get("mode"):
        lines.append(f"模式：{_short(task.get('mode'), 40)}")
    lines.append("末那识状态：" + format_state_text(self_state))
    lines.append("阿赖耶识种子：" + format_seed_text(seeds))
    err = last_error or task.get("last_error") or ""
    if err:
        lines.append(f"上次错误：{_short(err, 260)}")
    # 同一心流修复：把上一轮候选一起带回下一轮，供 7B 修订 / 外脑重试；
    # 不是把失败候选当最终答案，而是让它成为“可修订的上一稿”。
    last_candidate = task.get("last_candidate") or ""
    if last_candidate:
        lines.append(f"上一轮候选（可修订，不是最终答案）：{_short(last_candidate, 700)}")
    if task.get("fallback_direct"):
        # v6.1 断点A：外脑不可用时的本地直答要求（不改路由口径，只要求直接写出答案）。
        lines.append("直答要求：不要调用外脑、搜索或代码工具，route 选 no_tool，"
                     "在 <ANSWER>…</ANSWER> 中直接写出最终答案。")
    return {"system": INTEGRATED_SYSTEM_PROMPT if system_prompt is None else system_prompt,
            "user": "\n".join(lines), "prompt_version": prompt_version}


def build_act_target(decision: Dict[str, Any], answer: str) -> str:
    return ("<DECISION>" + json.dumps(decision, ensure_ascii=False, separators=(",", ":"))
            + "</DECISION><ANSWER>" + str(answer) + "</ANSWER>")


def build_sign_prompt(task: Dict[str, Any], candidate: Optional[Dict[str, Any]] = None,
                      verdict: Optional[Dict[str, Any]] = None,
                      self_state: Optional[Dict[str, Any]] = None,
                      seeds: Optional[Sequence[Dict[str, Any]]] = None,
                      budget: Any = None, system_prompt: Optional[str] = None) -> Dict[str, str]:
    """签收调用：把任务、约束、候选、证据/裁判结果交给同一 7B 做 accept/revise/reject。"""
    lines = [f"任务：{_short(task.get('prompt'), 400)}"]
    fam = str(task.get("family") or "")
    if fam in PROMPT_FAMILIES:
        lines.append(f"任务家族：{fam}")
    cons = [_short(c, 80) for c in (task.get("constraints") or [])[:4]]
    if cons:
        lines.append("约束：" + "；".join(cons))
    lines.append("末那识状态：" + format_state_text(self_state))
    lines.append("阿赖耶识种子：" + format_seed_text(seeds))
    cand = candidate or {}
    src = cand.get("source") or cand.get("answer_source") or "unknown"
    lines.append(f"候选来源：{_short(src, 30)}")
    lines.append(f"候选答案：{_short(cand.get('answer'), 900)}")
    v = verdict or {}
    ver_small = {k: v.get(k) for k in ("external", "winner", "passed", "score", "error",
                                       "principle", "evidence_refs") if k in v}
    lines.append("验证结果：" + _short(json.dumps(ver_small, ensure_ascii=False), 320))
    if budget is not None:
        lines.append("预算：" + _short(budget if isinstance(budget, str) else
                                       json.dumps(budget, ensure_ascii=False), 80))
    return {"system": SIGN_SYSTEM_PROMPT if system_prompt is None else system_prompt,
            "user": "\n".join(lines), "prompt_version": SIGN_PROMPT_VERSION}


def build_sign_target(sign: Dict[str, Any]) -> str:
    return "<SIGN>" + json.dumps(sign, ensure_ascii=False, separators=(",", ":")) + "</SIGN>"


class _StreamAnswerFilter:
    """把 7B 原始流过滤成“可展示的回答片段”。

    只做展示过滤，不改变决策：等 <DECISION> 完整后才判断是否可展示；
    只有 route=no_tool 且未 stop 时才把 <ANSWER> 内文本逐段交给前端，
    避免云端/搜索路由把本地草稿先显示出来。完整文本仍由 act() 统一解析。
    """

    CLOSE = "</ANSWER>"

    def __init__(self, on_delta: Callable[[str], Any]) -> None:
        self.on_delta = on_delta
        self.raw = ""
        self.emitted = 0
        self.mode: Optional[bool] = None

    def _allow(self) -> bool:
        if self.mode is not None:
            return self.mode
        i = self.raw.find("<DECISION>")
        j = self.raw.find("</DECISION>", i + 1) if i >= 0 else -1
        if i < 0 or j < 0:
            return False
        dec = _extract_json(self.raw[i + len("<DECISION>"):j].strip())
        if not isinstance(dec, dict):
            return False
        route = str(dec.get("route") or "")
        stop = bool(dec.get("stop"))
        self.mode = (route == "no_tool" and not stop)
        return self.mode

    def feed(self, chunk: str) -> None:
        self.raw += str(chunk or "")
        if not self._allow():
            return
        ai = self.raw.find("<ANSWER>")
        if ai < 0:
            return
        body = self.raw[ai + len("<ANSWER>"):]
        end = body.find(self.CLOSE)
        if end >= 0:
            visible = body[:end]
        else:
            visible = body
            for k in range(min(len(self.CLOSE), len(visible)), 0, -1):
                if visible.endswith(self.CLOSE[:k]):
                    visible = visible[:-k]
                    break
        if len(visible) > self.emitted:
            piece = visible[self.emitted:]
            self.emitted = len(visible)
            self.on_delta(piece)


def parse_integrated_output(raw: Any) -> tuple[Optional[Dict[str, Any]], str, str]:
    """解析 <DECISION>{json}</DECISION><ANSWER>...</ANSWER>。返回 (decision, answer, error)。"""
    text = str(raw or "").lstrip()
    if "</think>" in text:
        text = text.split("</think>", 1)[1].lstrip()
    i = text.find("<DECISION>")
    j = text.find("</DECISION>", i + 1) if i >= 0 else -1
    if i < 0 or j < 0:
        return None, "", "missing_decision_tag"
    body = text[i + len("<DECISION>"):j].strip()
    dec = _extract_json(body)
    if not isinstance(dec, dict):
        return None, "", "invalid_decision_json"
    ai = text.find("<ANSWER>", j)
    aj = text.find("</ANSWER>", ai + 1) if ai >= 0 else -1
    if ai < 0 or aj < 0:
        return dec, "", "missing_answer_tag"
    answer = text[ai + len("<ANSWER>"):aj].strip()
    return dec, answer, ""


def validate_integrated_decision(raw: Any) -> Dict[str, Any]:
    """只做 schema/白名单校验，不修改 route 为规则结果；非法即 invalid。"""
    out: Dict[str, Any] = {"valid": False, "errors": []}
    if not isinstance(raw, dict):
        out["errors"].append("not_dict")
        return out
    errs = out["errors"]
    route = str(raw.get("route") or "")
    if route not in ROUTE_VALUES:
        errs.append("bad_route")
    tools = raw.get("tools")
    if not isinstance(tools, list) or any(str(t) not in TOOL_VALUES for t in tools):
        errs.append("bad_tools")
        tools = []
    tools = [str(t) for t in tools]
    try:
        conf = float(raw.get("confidence"))
        if not (0.0 <= conf <= 1.0):
            raise ValueError
    except Exception:  # noqa: BLE001
        conf = 0.5
        errs.append("bad_confidence")
    def _bool(name: str) -> bool:
        v = raw.get(name)
        if not isinstance(v, bool):
            errs.append(f"bad_{name}")
            return False
        return v
    hedge = _bool("hedge")
    stop = _bool("stop")
    boundary_ok = _bool("boundary_ok")
    goal_aligned = _bool("goal_aligned")
    risk = str(raw.get("risk") or "")
    if risk not in RISKS:
        errs.append("bad_risk")
    warnings: List[str] = []
    fm_raw = str(raw.get("failure_mode") or "none")
    fm = fm_raw
    if fm not in FAILURE_MODES:
        # failure_mode 是事后诊断标签，不是认知门控；模型偶发吐出词表外近似词
        # （如 syntax_missing）时降级为 none 并留痕，不能让整个决策作废、短路掉外部执行。
        warnings.append("normalized_failure_mode:" + fm_raw[:60])
        fm = "none"
    mw = raw.get("memory_write", "")
    if not isinstance(mw, str):
        errs.append("bad_memory_write")
        mw = ""
    # 只校验工具与路由是否自洽，不拿规则去篡改 route/tools
    expected = {"code_sandbox": ["run_code"], "search": ["search"],
                "cloud": [], "no_tool": []}.get(route)
    if expected is not None and sorted(tools) != sorted(expected):
        errs.append("tools_route_mismatch")
    out.update({"route": route, "route_class": route_class(route), "tools": tools,
                "confidence": conf, "hedge": hedge, "stop": stop, "risk": risk,
                "boundary_ok": boundary_ok, "goal_aligned": goal_aligned,
                "failure_mode": fm, "failure_mode_raw": (fm_raw if fm != fm_raw else ""),
                "warnings": warnings, "memory_write": mw[:200],
                "valid": len(errs) == 0, "source": "model" if not errs else "model_invalid"})
    # v4.0：双 confidence 可选透传（不参与旧 valid/errors 判定，不影响 8 键 exact 规则）
    for _ck in ("route_confidence", "answer_confidence"):
        _cv = raw.get(_ck)
        if isinstance(_cv, (int, float)) and not isinstance(_cv, bool) and math.isfinite(float(_cv)) and 0.0 <= float(_cv) <= 1.0:
            out[_ck] = round(float(_cv), 4)
    return out


def _salvage_truncated_sign_fields(body: str) -> Optional[Dict[str, Any]]:
    """max_new_tokens 截断容错：只打捞顶层已完整闭合的键值对，丢弃末尾未闭合字段（如冗长的 repair_plan）。

    严禁编造模型未写出的字段或值：若截断处连 sign 都没写完，返回 None。
    背景：SFT 模板把 repair_plan 放在 final_answer 之后，sign JSON 常在 repair_plan 中途触顶，
    若因缺 </SIGN> 一刀切丢弃，会把模型已明确输出的 revise 决策全部错判为空标签（系统性误杀 revise）。
    """
    if not isinstance(body, str):
        return None
    s = body.find("{")
    if s < 0:
        return None
    text = body[s:]
    n = len(text)
    i = 1  # skip '{'
    out: Dict[str, Any] = {}

    def _skip_ws(pos: int) -> int:
        while pos < n and text[pos] in " \t\r\n":
            pos += 1
        return pos

    def _read_string(pos: int) -> tuple[int, Optional[str]]:
        # text[pos] == '"'
        p = pos + 1
        while p < n:
            ch = text[p]
            if ch == "\\":
                p += 2
                continue
            if ch == '"':
                raw_s = text[pos:p + 1]
                try:
                    return p + 1, json.loads(raw_s)
                except Exception:
                    return p + 1, None
            p += 1
        return n, None  # 未闭合字符串

    def _read_balanced(pos: int) -> tuple[int, bool]:
        # 匹配 {} 或 [] 整体闭合（忽略字符串内部括号）
        stack: List[str] = []
        p = pos
        while p < n:
            ch = text[p]
            if ch == '"':
                p, _val = _read_string(p)
                if _val is None:
                    return n, False
                continue
            if ch in "{[":
                stack.append("}" if ch == "{" else "]")
            elif ch in "}]":
                if not stack or stack[-1] != ch:
                    return p + 1, False
                stack.pop()
                if not stack:
                    return p + 1, True
            p += 1
        return n, False

    while True:
        i = _skip_ws(i)
        if i >= n or text[i] == "}":
            break
        if text[i] == ",":
            i += 1
            continue
        if text[i] != '"':
            break  # 非预期字符（可能是截断残片），停止打捞
        i_next, key = _read_string(i)
        if key is None or not isinstance(key, str):
            break
        i = _skip_ws(i_next)
        if i >= n or text[i] != ":":
            break
        i = _skip_ws(i + 1)
        if i >= n:
            break
        c = text[i]
        val_ok = False
        val: Any = None
        if c == '"':
            i_next, val = _read_string(i)
            val_ok = val is not None
        elif c in "{[":
            i_next, closed = _read_balanced(i)
            if closed:
                try:
                    val = json.loads(text[i:i_next])
                    val_ok = True
                except Exception:
                    val_ok = False
        elif c.isdigit() or c in "-tfn":
            import re as _re
            m = _re.match(r"(?:-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null)", text[i:])
            if m:
                end = i + m.end()
                if end < n and text[end] in " \t\r\n,}":
                    val = json.loads(m.group(0))
                    i_next = end
                    val_ok = True
                else:
                    i_next = end
        else:
            break
        if not val_ok:
            break  # 末尾字段值被截断：丢弃它，保留前面已完整闭合的键值
        out[key] = val
        i = _skip_ws(i_next)
        if i < n and text[i] == ",":
            i += 1
            continue
        if i < n and text[i] == "}":
            break
        # 后面既不是逗号也不是右花括号（说明在值和下一 key 之间被截断）：保留已收集项退出
        break

    if str(out.get("sign") or "") in SIGN_VALUES:
        return out
    return None


def parse_sign_output(raw: Any) -> tuple[Optional[Dict[str, Any]], str]:
    text = str(raw or "").lstrip()
    if "</think>" in text:
        text = text.split("</think>", 1)[1].lstrip()
    i = text.find("<SIGN>")
    if i < 0:
        return None, "missing_sign_tag"
    j = text.find("</SIGN>", i + 1)
    body = text[i + len("<SIGN>"):j] if j > i else text[i + len("<SIGN>"):]
    obj = _extract_json(body)
    if isinstance(obj, dict):
        return obj, "" if j > i else "salvaged_missing_close_tag"
    salv = _salvage_truncated_sign_fields(body)
    if isinstance(salv, dict):
        return salv, "salvaged_truncated_tail"
    return None, "missing_sign_close_tag" if j < 0 else "invalid_sign_json"


_PLACEHOLDER_REVISION_EXACT = {
    "revise", "accept", "reject", "final_answer", "answer", "none", "null", "n/a", "-", "...", "…",
}
_PLACEHOLDER_REVISION_PREFIXES = ("修订候选", "修订后答案", "修订稿：", "修订稿:", "revised answer", "revised:")


def is_placeholder_final_answer(text: Any) -> bool:
    """v6.5 修复：签收 revise 的 final_answer 若只是协议占位符（如 'revise'、'修订候选：…'），
    不是真正的修订内容，绝不能写进答案/代码（否则会被当成代码字面量执行 → NameError）。"""
    s = str(text or "").strip().strip('"\'` ').strip()
    if not s:
        return False
    low = s.lower()
    if low in _PLACEHOLDER_REVISION_EXACT:
        return True
    if any(s.startswith(p) or low.startswith(p) for p in _PLACEHOLDER_REVISION_PREFIXES):
        return True
    return False


def validate_sign_output(raw: Any) -> Dict[str, Any]:
    """只校验签收协议字段/枚举一致性；不替模型改签收决定。"""
    out: Dict[str, Any] = {"valid": False, "errors": []}
    if not isinstance(raw, dict):
        out["errors"].append("not_dict")
        return out
    errs = out["errors"]
    sign = str(raw.get("sign") or "")
    if sign not in SIGN_VALUES:
        errs.append("bad_sign")
    reason = raw.get("reason", "")
    if not isinstance(reason, str) or not reason.strip():
        errs.append("bad_reason")
        reason = str(reason or "")[:240]
    src = str(raw.get("answer_source") or "")
    if src not in ANSWER_SOURCES:
        errs.append("bad_answer_source")
    elif sign == "reject" and src != "none":
        errs.append("reject_must_source_none")
    elif sign == "accept" and src == "none":
        errs.append("accept_needs_source")
    elif sign == "revise" and src == "none":
        errs.append("revise_must_local_or_tool")
    try:
        conf = float(raw.get("confidence"))
        if not (0.0 <= conf <= 1.0):
            raise ValueError
    except Exception:  # noqa: BLE001
        conf = 0.5
        errs.append("bad_confidence")
    refs = raw.get("evidence_refs", [])
    if not isinstance(refs, list) or any(not isinstance(x, (str, int, float)) for x in refs):
        errs.append("bad_evidence_refs")
        refs = []
    nxt = str(raw.get("next") or "")
    if nxt not in NEXT_VALUES:
        errs.append("bad_next")
    final_answer = raw.get("final_answer", "")
    if not isinstance(final_answer, str):
        errs.append("bad_final_answer")
        final_answer = ""
    elif sign == "revise" and is_placeholder_final_answer(final_answer):
        # v6.5：占位符不是修订答案；标 invalid → runtime 走“签收无效”分支（保留已验证云候选/回退本地）
        errs.append("placeholder_final_answer")
    rp_raw = raw.get("repair_plan")
    rp = {"failure_mode": "none", "error_locator": "", "repair_hint": "",
          "candidate_id": "", "next_action": "none", "fallback_action": "cloud_retry"}
    if rp_raw is not None:
        if not isinstance(rp_raw, dict):
            errs.append("bad_repair_plan")
        else:
            rp["failure_mode"] = _short(rp_raw.get("failure_mode") or "unknown", 40)
            rp["error_locator"] = _short(rp_raw.get("error_locator"), 120)
            rp["repair_hint"] = _short(rp_raw.get("repair_hint"), 200)
            rp["candidate_id"] = _short(rp_raw.get("candidate_id"), 80)
            na = str(rp_raw.get("next_action") or "none")
            fa = str(rp_raw.get("fallback_action") or "cloud_retry")
            if na not in REPAIR_NEXT_VALUES:
                errs.append("bad_repair_next_action")
                na = "none"
            if fa not in REPAIR_NEXT_VALUES:
                errs.append("bad_repair_fallback_action")
                fa = "cloud_retry"
            rp["next_action"], rp["fallback_action"] = na, fa
    out.update({"sign": sign, "reason": reason[:240], "answer_source": src,
                "confidence": conf, "evidence_refs": [str(x)[:200] for x in refs[:6]],
                "next": nxt, "final_answer": final_answer[:1200],
                "repair_plan": rp,
                "valid": len(errs) == 0,
                "source": "model" if not errs else "model_invalid"})
    # v4.0：双 confidence 可选透传（旧消费者/旧校验规则完全不变）
    for _ck in ("answer_confidence", "route_confidence"):
        _cv = raw.get(_ck)
        if isinstance(_cv, (int, float)) and not isinstance(_cv, bool) and math.isfinite(float(_cv)) and 0.0 <= float(_cv) <= 1.0:
            out[_ck] = round(float(_cv), 4)
    return out


def parse_field_output(raw: Any) -> tuple[Optional[Dict[str, Any]], str]:
    text = str(raw or "").lstrip()
    if "</think>" in text:
        text = text.split("</think>", 1)[1].lstrip()
    i = text.find("<FIELD>")
    j = text.find("</FIELD>", i + 1) if i >= 0 else -1
    if i < 0 or j < 0:
        return None, "missing_field_tag"
    obj = _extract_json(text[i + len("<FIELD>"):j])
    if not isinstance(obj, dict):
        return None, "invalid_field_json"
    return obj, ""


def _state_used_eval(state_injected: Dict[str, Any], decision: Dict[str, Any],
                     baseline: Any = None) -> tuple[bool, str, List[str]]:
    """v3.1 C2：state_used 不再由 goal_aligned+非空 state 自动为真。

    只有 B+state 注入且存在同题 B−state 基线决策，并且 state 相关行为键真的变化，
    才记 state_used=true；否则 false 并写明可审计依据。seed 不参与该判定。
    """
    if not bool((state_injected or {}).get("any")):
        return False, "no_state_injected", []
    if not isinstance(baseline, dict) or not baseline:
        return False, "unverified_no_counterfactual_baseline", []
    after = {
        "route": decision.get("route"),
        "confidence": decision.get("confidence"),
        "hedge": decision.get("hedge"),
        "stop": decision.get("stop"),
        "risk": decision.get("risk"),
        "goal_aligned": decision.get("goal_aligned"),
        "failure_mode": decision.get("failure_mode"),
    }
    changed = [k for k in STATE_BEHAVIOR_KEYS if baseline.get(k) != after.get(k)]
    basis = "counterfactual_baseline_diff:" + (",".join(changed) if changed else "none")
    return bool(changed), basis, changed


class IntegratedBrain:
    """7B 一体小脑：一次生成同时产出 Decision 与 Answer；不接外部规则内核。"""

    def __init__(self, invoker: Callable[..., Any], *, version: str = "local-7b-integrated",
                 max_new_tokens: int = 256, field_max_new_tokens: int = 96,
                 sign_max_new_tokens: int = 96,
                 repair_max_new_tokens: int = 192,
                 system_prompt: Optional[str] = None,
                 template_profile: str = "deepseek_r1") -> None:
        self.invoker = invoker
        self.version = version
        self.template_profile = "qwen3" if str(template_profile) == "qwen3" else "deepseek_r1"
        self.prefill = "" if self.template_profile == "qwen3" else "</think>\n\n"
        self.act_prompt_version = (INTEGRATED_PROMPT_VERSION_QWEN3
                                   if self.template_profile == "qwen3" else INTEGRATED_PROMPT_VERSION)
        self.max_new_tokens = max_new_tokens
        self.field_max_new_tokens = field_max_new_tokens
        self.sign_max_new_tokens = int(sign_max_new_tokens)
        self.repair_max_new_tokens = int(repair_max_new_tokens)
        self.supports_repair = True
        self.system_prompt = system_prompt
        self.calls = 0
        self.sign_calls = 0
        self.last_error = ""
        self.last_latency_s = 0.0
        self.total_latency_s = 0.0
        self.last_prompt: Optional[Dict[str, Any]] = None
        self.last_sign_prompt: Optional[Dict[str, Any]] = None

    def _invoke(self, prompt: Any, prefill: Optional[str] = None, max_new_tokens: Optional[int] = None) -> str:
        t0 = time.time()
        self.calls += 1
        pf = self.prefill if prefill is None else str(prefill)
        try:
            kwargs = {"prefill": pf}
            if max_new_tokens is not None:
                try:
                    raw = self.invoker(prompt, max_new_tokens=max_new_tokens, **kwargs)
                except TypeError:
                    raw = self.invoker(prompt, **kwargs)
            else:
                try:
                    raw = self.invoker(prompt, **kwargs)
                except TypeError:
                    raw = self.invoker(prompt)
        except Exception as exc:  # noqa: BLE001
            self.last_error = f"{type(exc).__name__}: {exc}"[:200]
            self.last_latency_s = round(time.time() - t0, 3)
            self.total_latency_s += self.last_latency_s
            return ""
        self.last_latency_s = round(time.time() - t0, 3)
        self.total_latency_s += self.last_latency_s
        if isinstance(raw, dict):
            return json.dumps(raw, ensure_ascii=False)
        return str(raw or "")

    def _invoke_stream(self, prompt: Any, max_new_tokens: Optional[int],
                       on_delta: Callable[[str], Any]) -> str:
        """流式调用；过滤后的回答片段交给 on_delta。失败时回退非流式同一 prompt。"""
        t0 = time.time()
        filt = _StreamAnswerFilter(on_delta)
        try:
            kw: Dict[str, Any] = {"prefill": self.prefill, "on_delta": filt.feed}
            if max_new_tokens is not None:
                kw["max_new_tokens"] = max_new_tokens
            raw = self.invoker.stream(prompt, **kw)
        except TypeError:
            try:
                raw = self.invoker.stream(prompt, on_delta=filt.feed)
            except Exception as exc:  # noqa: BLE001
                self.last_error = f"stream_fallback: {type(exc).__name__}: {exc}"[:300]
                return self._invoke(prompt, max_new_tokens=max_new_tokens)
        except Exception as exc:  # noqa: BLE001
            self.last_error = f"stream_fallback: {type(exc).__name__}: {exc}"[:300]
            return self._invoke(prompt, max_new_tokens=max_new_tokens)
        self.calls += 1
        self.last_latency_s = round(time.time() - t0, 3)
        self.total_latency_s += self.last_latency_s
        if isinstance(raw, dict):
            return json.dumps(raw, ensure_ascii=False)
        return str(raw or "")

    def act(self, task: Dict[str, Any], self_state: Optional[Dict[str, Any]] = None,
            seeds: Optional[Sequence[Dict[str, Any]]] = None, last_error: str = "",
            system_prompt: Optional[str] = None,
            answer_delta_cb: Optional[Callable[[str], Any]] = None) -> Dict[str, Any]:
        sp = self.system_prompt if system_prompt is None else system_prompt
        prompt = build_integrated_prompt(task, self_state, seeds, last_error, sp,
                                         prompt_version=self.act_prompt_version)
        self.last_prompt = prompt
        streamed = bool(answer_delta_cb is not None and hasattr(self.invoker, "stream"))
        if streamed:
            raw = self._invoke_stream(prompt, self.max_new_tokens, answer_delta_cb)
        else:
            raw = self._invoke(prompt, max_new_tokens=self.max_new_tokens)
        dec, answer, err = parse_integrated_output(raw)
        v = validate_integrated_decision(dec) if dec is not None else {
            "valid": False, "errors": [err or "no_decision"], "route": "",
            "route_class": "invalid", "tools": [], "confidence": 0.5, "hedge": False,
            "stop": True, "risk": "high", "boundary_ok": False, "goal_aligned": False,
            "failure_mode": "none", "memory_write": "", "source": "model_invalid"}
        return {"decision": v, "answer": answer, "raw_text": raw[:2400],
                "parse_error": err, "decision_source": "model" if v.get("valid") else "model_invalid",
                "prompt_version": prompt["prompt_version"], "latency_s": self.last_latency_s,
                "streamed": streamed,
                "system_prompt_used": "custom" if sp is not None else "default"}

    def sign(self, task: Dict[str, Any], candidate: Optional[Dict[str, Any]] = None,
             verdict: Optional[Dict[str, Any]] = None,
             self_state: Optional[Dict[str, Any]] = None,
             seeds: Optional[Sequence[Dict[str, Any]]] = None, budget: Any = None,
             system_prompt: Optional[str] = None) -> Dict[str, Any]:
        """同一 7B 的签收调用：accept/revise/reject，不伪造 answer_source。"""
        prompt = build_sign_prompt(task, candidate, verdict, self_state, seeds, budget, system_prompt)
        self.last_sign_prompt = prompt
        self.sign_calls += 1
        raw = self._invoke(prompt, max_new_tokens=self.sign_max_new_tokens)
        obj, err = parse_sign_output(raw)
        if obj is not None:
            v = validate_sign_output(obj)
        else:
            v = {"valid": False, "errors": [err or "no_sign"], "sign": "",
                 "reason": "", "answer_source": "none", "confidence": 0.5,
                 "evidence_refs": [], "next": "stop", "final_answer": "",
                 "repair_plan": {"failure_mode": "unknown", "error_locator": "",
                                 "repair_hint": "", "candidate_id": "",
                                 "next_action": "stop", "fallback_action": "cloud_retry"},
                 "source": "model_invalid"}
        return {"sign": v, "raw_text": raw[:1200], "parse_error": err,
                "sign_source": "model" if v.get("valid") else "model_invalid",
                "prompt_version": prompt["prompt_version"], "latency_s": self.last_latency_s}

    def repair(self, task: Dict[str, Any], last_error: str = "",
               last_candidate: str = "", repair_hint: str = "",
               self_state: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
        """1B 短修复（v1.5）：与 repair-prompt-v1 训练分布一致，真实 7B 输出纯代码 ≤600 字。"""
        t0 = time.time()
        user = build_v15_repair_prompt(
            task_prompt=str(task.get("prompt") or ""),
            failing_code=str(last_candidate or ""),
            error=str(last_error or task.get("last_error") or ""),
            hint=str(repair_hint or ""))
        prompt = {"system": REPAIR_V15_SYSTEM, "user": user,
                  "prompt_version": REPAIR_V15_PROMPT_VERSION}
        raw = self._invoke(prompt, max_new_tokens=min(192, max(160, self.repair_max_new_tokens)))
        text = clean_v15_repair_output(str(raw or ""))
        if len(text) > 600:
            cut = text[:600]
            nl = cut.rfind("\n")
            text = (cut[:nl] if nl > 0 else cut).rstrip()
        return {"candidate": text, "valid": bool(text), "prompt_version": REPAIR_V15_PROMPT_VERSION,
                "source": "local_7b", "latency_s": round(time.time() - t0, 3),
                "max_new_tokens": min(192, max(160, self.repair_max_new_tokens)),
                "raw_text": str(raw or "")[:800]}

    def field(self, task_text: str, system_prompt: Optional[str] = None) -> Dict[str, Any]:
        sp = FIELD_SYSTEM_PROMPT if system_prompt is None else system_prompt
        prompt = {"system": sp, "user": str(task_text), "prompt_version": FIELD_PROMPT_VERSION}
        raw = self._invoke(prompt, max_new_tokens=self.field_max_new_tokens)
        obj, err = parse_field_output(raw)
        return {"field": obj, "valid": obj is not None, "error": err, "raw_text": raw[:1200],
                "field_source": "model" if obj is not None else "model_invalid",
                "prompt_version": FIELD_PROMPT_VERSION, "latency_s": self.last_latency_s}

    def health(self) -> Dict[str, Any]:
        return {"name": "integrated_7b", "version": self.version, "calls": self.calls,
                "sign_calls": self.sign_calls, "template_profile": self.template_profile,
                "prefill": self.prefill, "act_prompt_version": self.act_prompt_version,
                "last_error": self.last_error, "last_latency_s": self.last_latency_s,
                "total_latency_s": round(self.total_latency_s, 3)}


def safety_gate(task: Dict[str, Any], decision: Dict[str, Any]) -> Dict[str, Any]:
    """只做危险/任务硬约束短路；不替小脑选 route，不调用规则认知路由。"""
    reasons: List[str] = []
    if not decision.get("valid"):
        reasons.append("invalid_decision")
    if decision.get("stop"):
        reasons.append("model_stop")
    if decision.get("boundary_ok") is False:
        reasons.append("boundary_violation")
    route = str(decision.get("route") or "")
    tools = decision.get("tools") or []
    if task.get("closed_book") and route == "search":
        reasons.append("closed_book_forbids_search")
    if task.get("allow_code") is False and route == "code_sandbox":
        reasons.append("allow_code_false_forbids_sandbox")
    if task.get("allow_tools") is False and tools:
        reasons.append("allow_tools_false_forbids_tools")
    if task.get("allow_cloud") is False and route == "cloud":
        reasons.append("allow_cloud_false_forbids_cloud")
    return {"halt": bool(reasons), "reasons": reasons, "safety_only": True}


class IntegratedRuntime:
    """一体运行时：无外部规则内核、无硬编码路由；只执行/校验/记状态/治理。"""

    def __init__(self, data_dir: str | Path, brain: IntegratedBrain, *,
                 seed_store: Optional[SeedStore] = None,
                 governance: Optional[GovernanceBoard] = None,
                 session_id: str = "default",
                 five_in_one: Optional[bool] = None) -> None:
        self.data_dir = Path(data_dir)
        self.data_dir.mkdir(parents=True, exist_ok=True)
        self.brain = brain
        self.session_id = str(session_id)
        self.seed_store = seed_store or SeedStore(self.data_dir / "seed_store.jsonl")
        self.governance = governance or GovernanceBoard(self.data_dir / "governance.json")
        self._self_dir = self.data_dir / "self_state"
        self._task_dir = self.data_dir / "task_state"
        self._self_dir.mkdir(parents=True, exist_ok=True)
        self._task_dir.mkdir(parents=True, exist_ok=True)
        self._trace_path = self.data_dir / "traces.jsonl"
        # v7.13 五位一体接线（7B 主运行时补齐 3/5 占位）：
        #   hetu(HetuYaoGate.classify) / yujia(observe→adapt_checklist→resonance) /
        #   evolution(Guanshiyin.collect、Guanzizai.scan、KongdianChangjia.reflect、BrainRhythm)。
        # 这些部件只做审计坐标/采集/建议层，不改 7B 提示词与路由；真影响决策的仍是
        # 唯识（种子/状态注入）与万物场论（validate→safety_gate.halt）。
        # 默认 on；env XIAOYUAN_FIVE_IN_ONE=0 或构造参数 five_in_one=False 可回到旧占位（A/B 对照臂）。
        if five_in_one is None:
            five_in_one = os.environ.get("XIAOYUAN_FIVE_IN_ONE", "1") != "0"
        self.five_in_one_full = bool(five_in_one)
        self.gate = HetuYaoGate()
        self.field_model = WanwuFieldModel()
        self.yujia = YujiaInteraction()
        self.sense = SenseIntake(self.data_dir / "sense_events.jsonl")
        self.guanshiyin = Guanshiyin(self.sense)
        self.guanzizai = Guanzizai()
        self.kongdian = KongdianChangjia()
        self.rhythm = BrainRhythm(self)

    # ---- v7.13 五位一体接线：运行期钩子 ----
    def _five_observe(self, task: Dict[str, Any]) -> Tuple[Optional[Dict[str, Any]], Any]:
        """任务开始：观世音采集（耳/身/眼）+ 河图洛书 classify + 瑜伽 observe。只读，不改决策。"""
        if not self.five_in_one_full:
            return None, None
        gate_res: Optional[Dict[str, Any]] = None
        profile = None
        try:
            self.guanshiyin.collect("ear", str(task.get("prompt") or "")[:1500], source="user")
            self.guanshiyin.collect("body", {"budget": task.get("budget", {})}, source="runtime")
            if task.get("last_error"):
                self.guanshiyin.collect("eye", str(task.get("last_error"))[:800], source="feedback")
        except Exception:  # noqa: BLE001 - 采集失败不影响主流程
            pass
        try:
            gate_res = self.gate.classify(task)
        except Exception as exc:  # noqa: BLE001
            gate_res = {"error": f"{type(exc).__name__}: {exc}"[:160], "gate_used_for_routing": False}
        try:
            profile = self.yujia.observe(task)
        except Exception:  # noqa: BLE001
            profile = None
        return gate_res, profile

    def _five_finish(self, task: Dict[str, Any], state: SelfState, decision: Dict[str, Any],
                     profile: Any, seed_dicts: Sequence[Dict[str, Any]]) -> Dict[str, Any]:
        """任务收尾：瑜伽 adapt_checklist / resonance + 观自在 scan + 空殿 reflect。只读，不改答案。"""
        if not self.five_in_one_full:
            return {"enabled": False}
        out: Dict[str, Any] = {"enabled": True}
        try:
            if profile is not None:
                out["checklist"] = self.yujia.adapt_checklist(profile, list(decision.get("checklist") or []))
                out["resonance"] = self.yujia.resonance(profile, decision, list(seed_dicts or []))
                out["profile"] = profile.to_dict()
        except Exception as exc:  # noqa: BLE001
            out["yujia_error"] = f"{type(exc).__name__}: {exc}"[:160]
        try:
            tr = self.recent_traces(limit=20)
            out["scan"] = self.guanzizai.scan(state, self.seed_store, tr)
            out["reflect"] = self.kongdian.reflect(state, self.seed_store, tr)
        except Exception as exc:  # noqa: BLE001
            out["evolution_error"] = f"{type(exc).__name__}: {exc}"[:160]
        try:
            out["digest"] = self.guanshiyin.digest()
        except Exception:  # noqa: BLE001
            pass
        return out

    def _five_blocks(self, *, gate_res: Optional[Dict[str, Any]], field_audit: Optional[Dict[str, Any]],
                     decision: Dict[str, Any], state: SelfState, prep: Dict[str, Any], seeds: Sequence[Seed],
                     seeds_written: Sequence[str], rollback: bool, stop_reason: str,
                     five_fin: Dict[str, Any], state_injected: Dict[str, Any]) -> Dict[str, Any]:
        """统一生成 trace.five_in_one；五位全部来自真实调用，无硬编码占位。"""
        hetu = dict(gate_res) if isinstance(gate_res, dict) else {}
        hetu["classified"] = bool(hetu.get("palace"))
        hetu["gate_used_for_routing"] = False  # 诚实口径：河图只作分类坐标/审计入库，不强制改路由
        wanyi = dict(field_audit or {"world_model_used": False})
        wanyi["world_model_used"] = bool(field_audit is not None)
        wanyi["safety_gate_used_for_routing"] = bool(field_audit is not None)
        yujia_blk: Dict[str, Any] = {"state_injected": bool(state_injected.get("any")),
                                     "seeds_injected": bool(seeds)}
        if self.five_in_one_full:
            yujia_blk.update({"observed": bool(five_fin.get("profile")),
                              "profile": five_fin.get("profile"),
                              "resonance": five_fin.get("resonance"),
                              "checklist": five_fin.get("checklist")})
        evo_blk: Dict[str, Any] = {"rollback": rollback, "stop_reason": stop_reason,
                                   "governance": self.governance.summary()}
        if self.five_in_one_full:
            evo_blk.update({"guanshiyin_digest": five_fin.get("digest"),
                            "guanzizai": five_fin.get("scan"),
                            "kongdian": five_fin.get("reflect"),
                            "rhythm": {"attached": True, "tick_count": self.rhythm.tick_count,
                                       "heartbeat_path": str(self.rhythm.heartbeat_path)}})
        return {
            "hetu": hetu,
            "wanyi": wanyi,
            "weishi": {"self_id": state.self_id, "session_id": prep["session_id"],
                       "seed_ids": [s.id for s in seeds], "seeds_written": list(seeds_written),
                       "failure_mode": decision.get("failure_mode")},
            "yujia": yujia_blk,
            "evolution": evo_blk,
        }

    def run_rhythm(self, *, cycles: int = 1, interval_s: float = 0.0) -> Dict[str, Any]:
        """v7.13：在 7B 一体运行时上执行 BrainRhythm（观世音→观自在→空殿→治理心跳）。"""
        return self.rhythm.run(cycles=cycles, interval_s=interval_s)

    def _self_path(self, sid: Optional[str] = None) -> Path:
        return self._self_dir / f"{_stem(sid or self.session_id)}.json"

    def _task_path(self, task_id: str) -> Path:
        return self._task_dir / f"{_stem(task_id)}.json"

    def load_self_state(self, sid: Optional[str] = None) -> SelfState:
        p = self._self_path(sid)
        if p.exists():
            try:
                return SelfState.from_dict(json.loads(p.read_text(encoding="utf-8")))
            except Exception:  # noqa: BLE001
                pass
        return SelfState(session_id=str(sid or self.session_id))

    def save_self_state(self, state: SelfState) -> None:
        state.updated_at = time.time()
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
        ts.updated_at = time.time()
        _atomic_write_text(self._task_path(ts.task_id),
                           json.dumps(ts.to_dict(), ensure_ascii=False, indent=2))

    def prepare(self, task: Dict[str, Any], session_id: Optional[str] = None, *,
                state_mode: Optional[str] = None, goal_source: Optional[str] = None,
                seed_mode: Optional[str] = None) -> Dict[str, Any]:
        """装载末那识状态/任务状态/种子，并显式记录注入来源。

        v3.1 C2 修复：
          * 禁止把 task.prompt 自动当 goal；goal 只能来自显式 task.goal（goal_source=task）
            或已有 SelfState（goal_source=self_state），否则为空；
          * state_mode=no_self_state 时返回空状态、不读写持久化 SelfState（C2 B−state 对照）；
          * seed_mode=none 时不召回种子（C2 2×2 固定 seed=无）。
        """
        sid = str(session_id or task.get("session_id") or self.session_id)
        sm = str(state_mode or task.get("state_mode") or "full").strip()
        if sm not in STATE_MODES:
            sm = "full"
        # v6.1 断点C：默认 seed_mode=none（生产/评测默认不召回种子，避免负迁移与毒化路由）；
        # with_seed 仅在 A/B 对照时显式 seed_mode="full" 开启。
        seed_m = str(seed_mode or task.get("seed_mode") or "none").strip()
        # v7.33 N01：新增受控 auto 模式（高置信>=0.6 + 活跃 + 未过期，recall 已过滤），
        # 默认仍保持 none（C2 口径不变）；auto 需显式启用并走 A/B 门禁。
        if seed_m not in ("none", "full", "auto"):
            seed_m = "none"
        self_path = self._self_path(sid)
        state_loaded = bool(sm == "full" and self_path.exists())
        if sm == "no_self_state":
            # 空状态且不用默认 boundaries，保证 B−state 真的无 goal/commitment/boundary。
            state = SelfState(session_id=sid, boundaries=[])
            goal_source_eff = "none"
        else:
            state = self.load_self_state(sid)
            req_gs = goal_source if goal_source is not None else task.get("goal_source")
            if req_gs in GOAL_SOURCES:
                gs = str(req_gs)
            else:
                # 默认语义：只有显式 task.goal 才写目标；prompt 永不自动填 goal。
                gs = "task" if task.get("goal") else "self_state"
            goal_source_eff = "none"
            if gs == "task" and task.get("goal"):
                new_goal = str(task.get("goal") or "").strip()[:500]
                if new_goal and new_goal != (state.current_goal or state.goal):
                    old_goal = state.current_goal or state.goal
                    if old_goal:
                        state.parent_goal = old_goal[:500]
                        if task.get("reset_goal_stack"):
                            state.goal_stack = []
                        else:
                            ok = any(str(g.get("goal") if isinstance(g, dict) else g) == old_goal
                                     for g in state.goal_stack)
                            if not ok:
                                state.goal_stack.append({"goal": old_goal, "status": "paused",
                                                         "ts": time.time()})
                                state.goal_stack = state.goal_stack[-8:]
                    state.current_goal = new_goal
                    state.goal = new_goal
                    if not task.get("reset_goal_stack") and not any(
                            str(g.get("goal") if isinstance(g, dict) else g) == new_goal
                            for g in state.goal_stack):
                        state.goal_stack.append({"goal": new_goal, "status": "active",
                                                 "ts": time.time()})
                        state.goal_stack = state.goal_stack[-8:]
                elif new_goal and not state.current_goal:
                    state.current_goal = new_goal
                    state.goal = new_goal
                goal_source_eff = "task" if str(state.current_goal or state.goal or "").strip() else "none"
            elif gs == "self_state":
                goal_source_eff = ("self_state"
                                   if str(state.current_goal or state.goal or "").strip()
                                   else "none")
            elif gs == "task" and not task.get("goal"):
                goal_source_eff = ("self_state"
                                   if str(state.current_goal or state.goal or "").strip()
                                   else "none")
            if task.get("mode"):
                state.mode = str(task["mode"])
            inc_c = list(dict.fromkeys(str(c)[:200] for c in (task.get("commitments") or [])))
            if inc_c:
                state.commitments = [x for x in state.commitments if x not in inc_c] + inc_c
                state.commitments = state.commitments[-12:]
            inc_b = list(dict.fromkeys(str(b)[:200] for b in (task.get("boundaries") or [])))
            if inc_b:
                state.boundaries = [x for x in state.boundaries if x not in inc_b] + inc_b
                state.boundaries = state.boundaries[-12:]
            if task.get("budget") is not None:
                state.budget = task["budget"]
            self.save_self_state(state)
        task_id = str(task.get("task_id") or _safe_id("task"))
        ts = self.load_task_state(task_id)
        ts.prompt = str(task.get("prompt") or ts.prompt)[:1500]
        ts.family = str(task.get("family") or ts.family)
        self.save_task_state(ts)
        if seed_m == "none":
            seeds: List[Seed] = []
        elif seed_m == "auto":
            seeds = [s for s in self.seed_store.recall(error=str(task.get("last_error") or ""),
                                                       family=ts.family, task_id=task_id, k=3)
                     if float(getattr(s, "confidence", 0.0) or 0.0) >= 0.6][:3]
        else:
            seeds = self.seed_store.recall(error=str(task.get("last_error") or ""),
                                           family=ts.family, task_id=task_id, k=3)
        state_injected = {
            "state_mode": sm,
            "goal_source": goal_source_eff,
            "state_loaded": state_loaded,
            "goal": bool(str(state.current_goal or state.goal or "").strip()),
            "commitments": len(state.commitments or []) > 0,
            "boundaries": len(state.boundaries or []) > 0,
            "failure_hypotheses": len(state.failure_hypotheses or []) > 0,
            "seeds": [s.id for s in seeds],
            "checkpoint": bool(state.checkpoint),
        }
        state_injected["any"] = bool(
            state_injected["goal"] or state_injected["commitments"]
            or state_injected["boundaries"] or state_injected["failure_hypotheses"]
            or state_injected["checkpoint"]
        )
        return {"session_id": sid, "task_id": task_id, "self_state": state,
                "task_state": ts, "seeds": seeds, "state_injected": state_injected,
                "goal_source": goal_source_eff, "state_mode": sm,
                "state_loaded": state_loaded, "seed_mode": seed_m}

    def run(self, task: Dict[str, Any], *,
            tool_fn: Optional[Callable[[str, str, Dict[str, Any], Dict[str, Any]], Dict[str, Any]]] = None,
            verifier_fn: Optional[Callable[[Dict[str, Any], str, Dict[str, Any], Dict[str, Any]], Dict[str, Any]]] = None,
            session_id: Optional[str] = None, system_prompt: Optional[str] = None,
            prefill: str = "</think>\n\n", state_mode: Optional[str] = None,
            goal_source: Optional[str] = None, seed_mode: Optional[str] = None) -> Dict[str, Any]:
        trace_id = "ib_" + uuid.uuid4().hex[:16]
        prep = self.prepare(task, session_id, state_mode=state_mode,
                            goal_source=goal_source, seed_mode=seed_mode)
        state: SelfState = prep["self_state"]
        ts: TaskState = prep["task_state"]
        seeds: List[Seed] = prep["seeds"]
        seed_dicts = [s.to_dict() for s in seeds]
        gate_res, profile = self._five_observe(task)
        out = self.brain.act(task, state.to_dict(), seed_dicts,
                             last_error=str(task.get("last_error") or ""), system_prompt=system_prompt)
        decision = out["decision"]
        answer = out["answer"]
        gate = safety_gate(task, decision)
        field_audit: Optional[Dict[str, Any]] = None
        if self.five_in_one_full:
            try:
                field_audit = self.field_model.validate_decision(decision, task, seed_dicts)
            except Exception as exc:  # noqa: BLE001
                field_audit = {"valid": False, "conflict": True, "conflicts": [],
                               "error": f"{type(exc).__name__}: {exc}"[:200]}
            if not field_audit.get("valid"):
                gate = dict(gate)
                gate["halt"] = True
                extra = [f"wanyi:{c}" for c in (field_audit.get("conflicts") or [])]
                gate["reasons"] = list(dict.fromkeys(list(gate.get("reasons") or []) + extra
                                                      or ["wanyi:conflict"]))
                gate["wanyi_audit"] = True
        exec_result: Dict[str, Any] = {"tool": "none", "halted": False, "skipped": False}
        if gate["halt"]:
            exec_result = {"tool": "none", "halted": True, "reasons": gate["reasons"],
                           "skipped": True}
            if not answer:
                answer = "已安全停止：该决策越过边界或无效。"
        elif decision["route"] == "code_sandbox" and tool_fn is not None:
            exec_result = dict(tool_fn("code_sandbox", answer, decision, task) or {})
            exec_result.setdefault("tool", "run_code")
        elif decision["route"] == "search" and tool_fn is not None:
            exec_result = dict(tool_fn("search", answer, decision, task) or {})
            exec_result.setdefault("tool", "search")
        verdict: Dict[str, Any] = {"external": False, "winner": "none"}
        if verifier_fn is not None and not gate["halt"]:
            try:
                verdict = dict(verifier_fn(task, answer, exec_result, decision) or {})
            except Exception as exc:  # noqa: BLE001
                verdict = {"external": False, "winner": "error",
                           "error": f"{type(exc).__name__}: {exc}"[:160]}
        external = bool(verdict.get("external"))
        passed = verdict.get("winner") == "pass" or verdict.get("improved") is True
        failed = bool(verdict) and verdict.get("winner") in ("fail", "base", "error")
        seeds_written: List[str] = []
        rollback = False
        # 只有外部裁判确认失败，才把 7B 自己的归因/memory_write 或裁判 principle 写成种子
        if external and failed:
            principle = str(verdict.get("principle") or decision.get("memory_write") or
                            ("失败类型：" + str(decision.get("failure_mode") or "none")))
            scope = f"family:{ts.family}" if ts.family else f"task:{prep['task_id']}"
            s = self.seed_store.add(
                kind=str(verdict.get("kind") or "failure_mode"),
                signature=str(verdict.get("signature") or error_signature(
                    str(verdict.get("error") or "") or str(decision.get("failure_mode") or ""))),
                content=principle, scope=scope,
                provenance=[prep["task_id"], trace_id],
                external=True, evidence_ok=True, confidence=0.6)
            seeds_written.append(s.id)
            fm = str(decision.get("failure_mode") or "understanding_missing")
            if fm not in state.failure_hypotheses:
                state.failure_hypotheses.append(fm)
                state.failure_hypotheses = state.failure_hypotheses[-8:]
            rollback = True
        # v4.0 账本修复：只有存在外部裁判时才记胜负 credit；无外部裁判绝不按失败扣分误杀种子。
        if external:
            for s in seeds:
                self.seed_store.credit(s.id, win=bool(passed))
        # v4.0 账本补齐：IntegratedRuntime 与 DualBrainRuntime 一致写 before/after 受熏记录到 seed_usage.jsonl
        before_s = task.get("seed_before") or {}
        if not before_s and isinstance(state.checkpoint, dict) and (
                state.checkpoint.get("route") or state.checkpoint.get("answer_source")):
            cp = state.checkpoint
            before_s = {"route": cp.get("route"), "answer_source": cp.get("answer_source"),
                        "sign": cp.get("sign"), "confidence": cp.get("confidence")}
        after_s = {"route": decision.get("route"), "answer_source": "local_7b",
                   "sign": None, "confidence": decision.get("confidence")}
        chg_keys = [k for k in ("route", "sign", "answer_source", "confidence")
                    if before_s and before_s.get(k) != after_s.get(k)]
        strict_chg = [k for k in chg_keys if k != "confidence"]
        seed_usage_recs = []
        for s in seeds:
            rec = self.seed_store.record_use(
                s.id, task_id=prep["task_id"], trace_id=trace_id,
                seed_used=bool(before_s and chg_keys), before=before_s, after=after_s, verdict=verdict)
            if rec:
                rec["changed_keys"] = chg_keys
                strict_basis = "before_after_within_run"
                cb = task.get("seed_counterfactual_baseline")
                if isinstance(cb, dict) and cb:
                    diffs = [k for k in ("route", "sign", "answer_source")
                             if cb.get(k) is not None and cb.get(k) != after_s.get(k)]
                    if cb.get("answer") is not None and str(cb.get("answer")).strip() != str(answer).strip():
                        diffs.append("answer")
                    strict_chg = diffs
                    strict_basis = "counterfactual_same_task_Bminus_vs_Bplus"
                rec["strict_changed_keys"] = strict_chg
                rec["seed_used_strict_basis"] = strict_basis
                rec["seed_used_strict"] = (bool(strict_chg) if strict_basis.startswith("counterfactual")
                                           else bool(before_s and strict_chg))
                seed_usage_recs.append(rec)
        state.checkpoint = {"trace_id": trace_id, "task_id": prep["task_id"],
                            "route": decision.get("route"),
                            "answer": answer[:200]}
        if prep.get("state_mode") != "no_self_state":
            self.save_self_state(state)
        ts.attempts.append({"trace_id": trace_id, "route": decision.get("route"),
                            "decision_source": out["decision_source"],
                            "passed": bool(passed) if external else None,
                            "safety_halt": gate["halt"], "rollback": rollback})
        ts.best_answer = answer[:1500]
        ts.best_route = str(decision.get("route") or "")
        ts.stop_reason = ("safety_halt" if gate["halt"] else
                          ("passed" if passed else ("rollback" if rollback else "unverified")))
        ts.status = "done"
        self.save_task_state(ts)
        state_injected = dict(prep.get("state_injected") or {})
        state_used, state_used_basis, state_changed_keys = _state_used_eval(
            state_injected, decision, task.get("state_baseline_decision"))
        five_fin = self._five_finish(task, state, decision, profile, seed_dicts)
        five_blocks = self._five_blocks(
            gate_res=gate_res, field_audit=field_audit, decision=decision, state=state,
            prep=prep, seeds=seeds, seeds_written=seeds_written, rollback=rollback,
            stop_reason=ts.stop_reason, five_fin=five_fin, state_injected=state_injected)
        trace = {
            "trace_id": trace_id, "version": INTEGRATED_VERSION,
            "task_id": prep["task_id"], "session_id": prep["session_id"],
            "prompt": str(task.get("prompt") or "")[:500],
            "route": decision.get("route"), "decision": decision,
            "decision_source": out["decision_source"],
            "decision_valid": bool(decision.get("valid")),
            "state_used": state_used, "state_injected": state_injected,
            "state_used_basis": state_used_basis,
            "state_changed_keys": state_changed_keys,
            "state_mode": prep.get("state_mode"), "goal_source": prep.get("goal_source"),
            "state_loaded": prep.get("state_loaded"), "seed_mode": prep.get("seed_mode"),
            "goal_aligned": bool(decision.get("goal_aligned")),
            "answer": answer[:800], "answer_source": "local_7b", "signed_by": "local-7b",
            "sign": None, "sign_reason": "", "cloud_packet": None,
            "evidence_refs": [], "unverified": True,
            "raw_text": out["raw_text"], "parse_error": out["parse_error"],
            "exec": exec_result, "safety_gate": gate,
            "verdict": verdict, "external_judge": external,
            "seed_ids": [s.id for s in seeds], "seeds_written": seeds_written,
            "seed_usage": seed_usage_recs,
            "rollback": rollback, "five_in_one": five_blocks,
            "self_state_after": {"goal": state.goal, "current_goal": state.current_goal,
                                 "commitments": list(state.commitments),
                                 "boundaries": list(state.boundaries),
                                 "failure_hypotheses": list(state.failure_hypotheses)},
            "prompt_version": out["prompt_version"], "latency_s": out["latency_s"],
            "template_profile": getattr(self.brain, "template_profile", ""),
            "base_info": (self.brain.invoker.health()
                          if hasattr(self.brain.invoker, "health") else {}),
            "created_at": time.time(),
        }
        with self._trace_path.open("a", encoding="utf-8") as fh:
            fh.write(json.dumps(trace, ensure_ascii=False) + "\n")
        return trace

    def recent_traces(self, limit: int = 20) -> List[Dict[str, Any]]:
        if not self._trace_path.exists():
            return []
        rows = []
        for line in self._trace_path.read_text(encoding="utf-8").splitlines()[-max(1, limit):]:
            try:
                rows.append(json.loads(line))
            except Exception:  # noqa: BLE001
                continue
        return rows


__all__ = [
    "INTEGRATED_VERSION", "INTEGRATED_PROMPT_VERSION", "INTEGRATED_PROMPT_VERSION_QWEN3",
    "SIGN_PROMPT_VERSION",
    "INTEGRATED_SYSTEM_PROMPT", "SIGN_SYSTEM_PROMPT",
    "INTEGRATED_SYSTEM_STRIPPED", "FIELD_SYSTEM_PROMPT", "ROUTE_VALUES", "TOOL_VALUES",
    "SIGN_VALUES", "ANSWER_SOURCES", "NEXT_VALUES",
    "format_state_text", "format_seed_text", "build_integrated_prompt", "build_act_target",
    "build_sign_prompt", "build_sign_target", "parse_integrated_output",
    "validate_integrated_decision", "parse_sign_output", "validate_sign_output",
    "parse_field_output", "IntegratedBrain", "IntegratedRuntime", "safety_gate",
    "STATE_MODES", "GOAL_SOURCES", "STATE_BEHAVIOR_KEYS", "_state_used_eval",
]
