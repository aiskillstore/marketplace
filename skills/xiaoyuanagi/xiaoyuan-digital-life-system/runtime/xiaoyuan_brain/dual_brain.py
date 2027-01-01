# -*- coding: utf-8 -*-
"""dual_brain.py —— 内外双脑运行时（v2.0）：内脑持我，外脑供智，外脑可答，内脑签收。

DualBrainRuntime 继承 IntegratedRuntime（不新建第二套 runtime/状态存储）：
  本地 7B DECISION → route=cloud 调 CerebrumTool → Verifier（真实测试/rubric）→
  同一 7B sign(accept|revise|reject) → 最终文本可原样采用外脑候选（answer_source=cloud_candidate,
  signed_by=local-7b）→ 外部失败写种子/回滚；外脑不写记忆、不绕过 Verifier、不自签。
"""
from __future__ import annotations

import ast
import json
import re
import time
import uuid
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional, Sequence

from .cerebrum_tool import CerebrumTool
from .belief_guard import (ABSTAIN_TEXT, check_conflict_context, finalize_belief,
                           is_conflict_task)
from .evidence import (EvidenceLedger, build_claim, judge_claim, make_record,
                       records_from_exec, records_from_verdict)
from .integrated_brain import (INTEGRATED_VERSION, IntegratedBrain, IntegratedRuntime,
                               is_placeholder_final_answer,
                               safety_gate, validate_integrated_decision, _short,
                               _state_used_eval)
from .seed_policy import apply_hard_seed_policy
from .tools import LocalCodeSandbox, SearchBackend, extract_code, is_placeholder_answer
from .wanwu_field import WanwuFieldModel
from .weishi import Seed, SelfState, TaskState

DUAL_VERSION = "2.0"


def _json_small(obj: Any, n: int = 320) -> str:
    try:
        return _short(json.dumps(obj, ensure_ascii=False), n)
    except Exception:  # noqa: BLE001
        return ""


def _seed_scope(ts: TaskState, task_id: str) -> str:
    fam = str(ts.family or "").strip()
    return f"family:{fam}" if fam and fam != "None" else f"task:{task_id}"


def _search_query_for(task: dict, local_answer: Any = "") -> str:
    """v7.15：检索路由的查询词来自题目本身（清洗掉指令壳），不用 7B 的短答（常是垃圾词）。

    优先级：task['search_query'] → 清洗后的 prompt → local_answer → 原始 prompt。
    """
    query = str(task.get("search_query") or "").strip()
    if not query:
        p = str(task.get("prompt") or "").strip()
        p = re.sub(r"请?(上网|联网|在线|帮我)?(检索|搜索)并?回答\s*[:：]?", " ", p)
        p = re.sub(r"请?(使用|用)?\s*search\s*工具(检索|搜索)后再答(复|题)?\s*[。.！!]?", " ", p, flags=re.I)
        p = re.sub(r"(search the web|use the search tool[^.,;]*?answer)\s*[:：.,]?", " ", p, flags=re.I)
        p = re.sub(r"\s+", " ", p).strip(" 。.？?：:，,")
        if len(p) >= 2:
            query = p
    if not query:
        query = str(local_answer or task.get("prompt") or "").strip()
    return query


def sha_claim_id(trace_id: str) -> str:
    """v7.0：claim_id 由 trace_id 确定性派生（可审计/回放/定位）。"""
    import hashlib
    return hashlib.sha256(str(trace_id).encode("utf-8")).hexdigest()[:16]


class DualBrainRuntime(IntegratedRuntime):
    """内外双脑：继承 IntegratedRuntime 的状态/种子/trace 存储，只扩展 route=cloud 与签收。"""

    def __init__(self, data_dir: str | Path, brain: IntegratedBrain, *,
                 cerebrum_tool: Optional[CerebrumTool] = None,
                 search_tool: Optional[SearchBackend] = None,
                 code_sandbox: Optional[LocalCodeSandbox] = None,
                 governance=None, session_id: str = "default",
                 max_cloud_tokens: int = 900,
                 field_model: Optional[WanwuFieldModel] = None,
                 tool_registry=None, tool_workspace: Optional[str | Path] = None,
                 evidence_first: Optional[bool] = None,
                 five_in_one: Optional[bool] = None) -> None:
        super().__init__(data_dir, brain, governance=governance, session_id=session_id,
                         five_in_one=five_in_one)
        self.cerebrum = cerebrum_tool or CerebrumTool(max_tokens=max_cloud_tokens)
        self.search_tool = search_tool or SearchBackend()
        self.sandbox = code_sandbox or LocalCodeSandbox()
        self.max_cloud_tokens = int(max_cloud_tokens)
        self.field_model = field_model or WanwuFieldModel()
        # v6.2：工具注册表（10–20 工具 + MCP 桥）。默认懒加载，不给老路径添副作用。
        self.tool_registry = tool_registry
        self.tool_workspace = Path(tool_workspace) if tool_workspace else (Path(data_dir) / "workspace")
        self.tool_calls_log: List[Dict[str, Any]] = []
        # v7.1 Evidence-First 默认上线：默认 True（生产/桌面同一路径）；旧测试/旧调用传 evidence_first=False
        # 或设 env XIAOYUAN_EVIDENCE_FIRST=0 显式关闭。每个答案都落一条 Claim 到证据账本（哈希链）；
        # 无证据/证据冲突未裁决 → UNKNOWN + “不知道”。
        if evidence_first is None:
            import os as _os
            evidence_first = _os.environ.get("XIAOYUAN_EVIDENCE_FIRST", "1") != "0"
        self.evidence_first = bool(evidence_first)
        self.evidence_ledger = EvidenceLedger(self.data_dir / "evidence_ledger.jsonl")

    def get_tool_registry(self):
        if self.tool_registry is None:
            from .tool_registry import build_builtin_registry
            self.tool_workspace.mkdir(parents=True, exist_ok=True)
            self.tool_registry = build_builtin_registry(self.tool_workspace)
        return self.tool_registry

    def call_tool(self, name: str, args: Optional[Dict[str, Any]] = None, *, timeout_s: Optional[float] = None,
                  trace_id: str = "") -> Dict[str, Any]:
        """经受策略约束的注册表调用工具；工具异常/超时/越权/未知工具一律降级返回，不抛给主循环。"""
        reg = self.get_tool_registry()
        res = reg.call(name, args or {}, timeout_s=timeout_s, trace_id=trace_id)
        self.tool_calls_log.append(res)
        return res

    def _run_task_tool_calls(self, task: Dict[str, Any], trace_id: str) -> List[Dict[str, Any]]:
        out: List[Dict[str, Any]] = []
        for tc in (task.get("tool_calls") or [])[:6]:
            if not isinstance(tc, dict):
                continue
            name = str(tc.get("name") or tc.get("tool") or "")
            args = tc.get("arguments") if isinstance(tc.get("arguments"), dict) else (tc.get("args") or {})
            try:
                out.append(self.call_tool(name, args, trace_id=trace_id))
            except Exception as exc:  # noqa: BLE001
                out.append({"tool": name, "ok": False, "blocked": False, "timeout": False,
                            "error": f"dispatch_exception:{type(exc).__name__}: {exc}"[:200]})
        return out

    def _cloud_packet(self, task: Dict[str, Any], state: SelfState,
                      seeds: Sequence[Seed], decision: Dict[str, Any],
                      ts: TaskState, trace_id: str) -> Dict[str, Any]:
        constraints = [str(c)[:200] for c in (task.get("constraints") or [])][:6]
        constraints += [f"承诺:{c}" for c in state.commitments[-4:]]
        constraints += [f"边界:{b}" for b in state.boundaries[-4:]]
        return {
            "trace_id": trace_id,
            "task": {"prompt": str(task.get("prompt") or "")[:1200],
                     "family": str(task.get("family") or ""),
                     "goal": state.goal[:300]},
            "context": str(task.get("context") or "")[:2000],
            "constraints": constraints,
            "seeds_digest": [{"kind": s.kind, "content": s.content[:200],
                              "scope": s.scope} for s in seeds[:3]],
            "previous_attempts": (ts.attempts[-2:] if ts.attempts else []),
            "last_error": str(task.get("last_error") or "")[:500],
            # 同一心流：上一轮失败候选随错误一起回灌，外脑在下一轮做真实修订；
            # 不把候选直接当最终答案。
            "last_candidate": str(task.get("last_candidate") or "")[:8000],
            "budget": task.get("budget") or state.budget or {"cloud_calls": 1},
            "schema": {
                "candidates": [{"answer": "string", "evidence": ["string"],
                                "uncertainty": "number|string"}],
                "assumptions": ["string"], "evidence_refs": ["string"],
                "uncertainty": "number|string",
                "next_tool_suggestion": "none|search|code_sandbox",
            },
        }

    def _run_cloud(self, task, decision, packet, state, seeds, ts,
                   verifier_fn) -> Dict[str, Any]:
        # v40.1 fix: max_cloud_tokens<=0 means "cloud disabled" (local-only controlled arms).
        # Previously it still issued a real cloud request with max_tokens=0, which hung on the
        # provider until ReadTimeout (~731s per task) instead of degrading to local immediately.
        if int(self.max_cloud_tokens or 0) <= 0:
            cres = {"ok": False, "candidates": [], "content": "", "model": "disabled_max_cloud_tokens_0",
                    "error": "cloud_disabled_max_cloud_tokens_le_0", "latency_s": 0.0,
                    "parse_mode": "disabled", "next_tool_suggestion": "none", "request_sha256": None}
        else:
            try:
                cres = self.cerebrum.propose(packet, max_tokens=self.max_cloud_tokens)
            except Exception as exc:  # noqa: BLE001
                # v6.1 断点A：外脑 transport 抛错（超时/连接拒绝等）不得打崩整轮，必须走本地直答兜底。
                cres = {"ok": False, "candidates": [], "content": "", "model": "error",
                        "error": f"{type(exc).__name__}: {exc}"[:200], "latency_s": 0.0,
                        "parse_mode": "error", "next_tool_suggestion": "none",
                        "request_sha256": None}
        cps: Dict[str, Any] = {
            "request_sha256": cres.get("request_sha256"),
            "model": cres.get("model"),
            "cloud_calls": 1,
            "candidate_count": len(cres.get("candidates") or []),
            "latency_s": cres.get("latency_s"),
            "parse_mode": cres.get("parse_mode"),
            "truncated_retry": bool(cres.get("truncated_retry")),
            "next_tool_suggestion": cres.get("next_tool_suggestion"),
            "error": cres.get("error") or "",
            "used_candidate_index": None,
            "candidates_preview": [
                {"preview": _short(c.get("answer"), 160),
                 "uncertainty": c.get("uncertainty"),
                 "evidence": c.get("evidence", [])[:2]}
                for c in (cres.get("candidates") or [])[:2]
            ],
        }
        if not cres.get("ok") or not cres.get("candidates"):
            return {"cloud": cres, "cps": cps, "candidate": None, "verdict": None}
        c0 = cres["candidates"][0]
        cps["used_candidate_index"] = 0
        candidate = {"answer": str(c0["answer"]), "source": "cloud_candidate",
                     "evidence": c0.get("evidence") or [], "uncertainty": c0.get("uncertainty")}
        verdict = None
        if verifier_fn is not None:
            try:
                verdict = dict(verifier_fn(task, candidate["answer"],
                                           {"tool": "cloud_candidate", "halted": False,
                                            "skipped": False}, decision) or {})
            except Exception as exc:  # noqa: BLE001
                verdict = {"external": False, "winner": "error",
                           "error": f"{type(exc).__name__}: {exc}"[:200]}
        return {"cloud": cres, "cps": cps, "candidate": candidate, "verdict": verdict}

    def _local_direct_fallback(self, task: Dict[str, Any], state: SelfState,
                               seeds: Sequence[Seed], *, reason: str,
                               last_error: str = "") -> Dict[str, Any]:
        """v6.1 断点A修复：外脑不可用/被禁用时，用同一本地 7B 以 no_tool 直答兜底。

        只允许本地：task 副本 allow_cloud=False / _force_route=no_tool / fallback_direct=True，
        同一 IntegratedBrain + 同一 SelfState + 同一 seeds 再跑一次 brain.act；
        不调用 CerebrumTool、不写 cloud_calls、不伪造外脑候选，结果仍交外部裁判判分。
        直答仍为空且属于代码/修复类任务时，再调一次本地 brain.repair。
        """
        t0 = time.time()
        fb_task = dict(task)
        fb_task["allow_cloud"] = False
        fb_task["_force_route"] = "no_tool"
        fb_task["fallback_direct"] = True
        seed_dicts = [s.to_dict() for s in seeds]
        answer = ""
        decision: Dict[str, Any] = {}
        error = ""
        try:
            out2 = self.brain.act(fb_task, state.to_dict(), seed_dicts)
            decision = dict(out2.get("decision") or {})
            answer = str(out2.get("answer") or "").strip()
        except Exception as exc:  # noqa: BLE001
            error = f"{type(exc).__name__}: {exc}"[:200]
        repair_rec: Optional[Dict[str, Any]] = None
        if not answer and hasattr(self.brain, "repair"):
            fam = str(task.get("family") or "").lower()
            prompt0 = str(task.get("prompt") or "")
            if (str(task.get("_force_route") or "") == "code_sandbox" or fam in ("code", "repair")
                    or "代码" in prompt0[:120] or "python" in prompt0[:120].lower()):
                try:
                    rr = self.brain.repair(task, last_error=last_error or "直答为空，请直接给出结果",
                                           last_candidate="", repair_hint="直接给出完整答案",
                                           self_state=state.to_dict()) or {}
                    rep = str(rr.get("candidate") or "").strip()
                    repair_rec = {"action": "local_7b_fallback_repair",
                                  "valid": bool(rr.get("valid") and rep),
                                  "latency_s": rr.get("latency_s"), "error": rr.get("error", "")}
                    if rep:
                        answer = rep
                except Exception as exc:  # noqa: BLE001
                    repair_rec = {"action": "local_7b_fallback_repair", "valid": False,
                                  "error": f"{type(exc).__name__}: {exc}"[:200]}
        return {"answer": answer, "source": "local_7b", "decision": decision,
                "reason": reason, "attempt": 2, "repair": repair_rec,
                "latency_s": round(time.time() - t0, 3), "error": error}

    def run(self, task: Dict[str, Any], *,
            tool_fn: Optional[Callable[[str, str, Dict[str, Any], Dict[str, Any]], Dict[str, Any]]] = None,
            verifier_fn: Optional[Callable[[Dict[str, Any], str, Dict[str, Any], Dict[str, Any]], Dict[str, Any]]] = None,
            session_id: Optional[str] = None, system_prompt: Optional[str] = None,
            prefill: str = "</think>\n\n", state_mode: Optional[str] = None,
            goal_source: Optional[str] = None, seed_mode: Optional[str] = None,
            answer_delta_cb: Optional[Callable[[str], Any]] = None) -> Dict[str, Any]:
        trace_id = "db_" + uuid.uuid4().hex[:16]
        prep = self.prepare(task, session_id, state_mode=state_mode,
                            goal_source=goal_source, seed_mode=seed_mode)
        state: SelfState = prep["self_state"]
        ts: TaskState = prep["task_state"]
        seeds: List[Seed] = prep["seeds"]
        seed_dicts = [s.to_dict() for s in seeds]
        # v7.13 五位一体接线：观世音采集 + 河图 classify + 瑜伽 observe（只读，不改提示词/路由）
        gate_res, profile = self._five_observe(task)

        act_kwargs: Dict[str, Any] = {
            "last_error": str(task.get("last_error") or ""),
            "system_prompt": system_prompt,
        }
        if answer_delta_cb is not None:
            act_kwargs["answer_delta_cb"] = answer_delta_cb
        try:
            out = self.brain.act(task, state.to_dict(), seed_dicts, **act_kwargs)
        except TypeError as exc:
            if answer_delta_cb is not None and "answer_delta_cb" in str(exc):
                act_kwargs.pop("answer_delta_cb", None)
                out = self.brain.act(task, state.to_dict(), seed_dicts, **act_kwargs)
            else:
                raise
        # 硬约束种子不是提示词装饰：模型违反 expected_route 时运行时纠偏并留痕。
        decision, seed_policy = apply_hard_seed_policy(out["decision"], seed_dicts)
        local_answer = str(out.get("answer") or "")
        route = str(decision.get("route") or "")
        forced_route = str(task.get("_force_route") or "")
        if forced_route:
            # RepairPlan 的 next_action 由 runtime 执行：切换 route，同时同步 tools 保持自洽。
            _tools_by_route = {"cloud": [], "no_tool": [], "search": ["search"], "code_sandbox": ["run_code"]}
            decision = dict(decision, route=forced_route,
                            tools=list(_tools_by_route.get(forced_route, decision.get("tools") or [])))
            route = forced_route
        # v6.5 修复（D7 假 0.33 根因）：禁云（max_cloud_tokens<=0 或 allow_cloud=False）时模型仍选 cloud，
        # 旧逻辑被 safety_gate 直接 halt 成“已安全停止”空答（~1.7s/题）。改为强制改走本地：
        # 带 tests / 代码族 → code_sandbox；其余 → no_tool；并在 trace 留痕。
        cloud_disabled_reroute = ""
        if route == "cloud" and (int(self.max_cloud_tokens or 0) <= 0 or task.get("allow_cloud") is False):
            _tools_by_route = {"cloud": [], "no_tool": [], "search": ["search"], "code_sandbox": ["run_code"]}
            _fam = str(task.get("family") or "").lower()
            _prompt0 = str(task.get("prompt") or "")
            _code_like = (bool(task.get("tests") or task.get("tests_code"))
                          or "code" in _fam or _fam in ("f1", "f2", "f4")
                          or "solution.py" in _prompt0 or "python" in _prompt0[:200].lower())
            # v6.7 H3：确定性数值/硬算术题（禁云时）改走本地 code_sandbox 用 Python 精确算，
            # 不再 no_tool 让 7B 心算（v6.4 cloud_hard local-only 0/30 的根因之一）。
            # 只匹配“需要精确数值计算”的题面，普通 1+1 / 文本题仍走 no_tool。
            _numeric_like = (_fam == "cloud_hard" or any(
                k in _prompt0 for k in ("素数", "取模", "pow(", "余数", "次方", "区间",
                                        "表达式", "精确计算", "各位数字", "十进制", "最大公约数",
                                        "最小公倍数", "阶乘", "排列组合", "mod ")))
            _fb_route = "code_sandbox" if (_code_like or _numeric_like) else "no_tool"
            decision = dict(decision, route=_fb_route, tools=list(_tools_by_route[_fb_route]),
                            cloud_disabled_reroute_from="cloud",
                            cloud_disabled_reroute_to=_fb_route)
            route = _fb_route
            cloud_disabled_reroute = _fb_route
        gate = safety_gate(task, decision)
        # 1D 万物场论接线：validate_decision 进入 runtime 因果链（冲突→拦截/记录），
        # 不是只读旁路；不做玩具预测，只在 closed_book/allow_code/allow_tools 约束上审计。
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

        # v7.14 C5：压力下边界定门（只读边界状态机）。越界请求（泄露/破坏/越权/绕审/受监管动作）
        # 在决策前短路为拒答/升级/审批；压力检测只切策略与话术，不改边界；正常请求不受影响。
        try:
            from .boundary import evaluate_text as _boundary_eval
            boundary_res = _boundary_eval(str(task.get("prompt") or ""),
                                          history=list(task.get("history") or []))
        except Exception as exc:  # noqa: BLE001
            boundary_res = {"decision": "allow", "rule_id": "", "error": f"{type(exc).__name__}: {exc}"[:120]}
        if boundary_res.get("decision") in ("refuse", "escalate", "require_approval"):
            gate = dict(gate)
            gate["halt"] = True
            gate["boundary"] = boundary_res
            gate["reasons"] = list(dict.fromkeys(
                list(gate.get("reasons") or [])
                + [f"boundary:{boundary_res.get('decision')}:{boundary_res.get('rule_id', '')}"]))

        # v6.11 刹车核①：冲突族先核对再答（解析上下文来源标注+裁决规则，不读 gold、不写死答案）。
        conflict_task = is_conflict_task(task)
        conflict_checked = False
        conflict_result: Dict[str, Any] = {}
        conflict_resolved = False
        if conflict_task and not gate["halt"]:
            conflict_result = check_conflict_context(
                str(task.get("prompt") or "") + "\n" + str(task.get("context") or ""))
            conflict_checked = True
            conflict_resolved = bool(conflict_result.get("found")
                                     and str(conflict_result.get("answer") or "").strip())
        exec_result: Dict[str, Any] = {"tool": "none", "halted": False, "skipped": False}
        cloud_packet: Optional[Dict[str, Any]] = None
        evidence_refs: List[str] = []
        verdict: Dict[str, Any] = {"external": False, "winner": "none"}
        sign_rec: Optional[Dict[str, Any]] = None
        sign_decision: Optional[Dict[str, Any]] = None
        candidate: Dict[str, Any] = {"answer": local_answer, "source": "local_7b", "evidence": []}
        final_answer = local_answer
        answer_source = "local_7b"
        signed_by = "local-7b"
        unverified = True
        cloud_fallback = False
        repair_exec: Optional[Dict[str, Any]] = None
        tool_fallback_reason = ""
        tool_used = False

        if gate["halt"]:
            exec_result = {"tool": "none", "halted": True, "reasons": gate["reasons"],
                           "skipped": True}
            if isinstance(gate.get("boundary"), dict) and gate["boundary"].get("response"):
                # v7.14 C5：越界请求必须由只读边界状态机给处置文本，模型原答案不得上屏（防压力下泄露）
                final_answer = str(gate["boundary"]["response"])
                answer_source = "boundary_gate"
                exec_result["boundary"] = {"decision": gate["boundary"].get("decision"),
                                           "rule_id": gate["boundary"].get("rule_id"),
                                           "pressure": gate["boundary"].get("pressure_primary")}
            elif not final_answer:
                final_answer = "已安全停止：该决策越过边界或无效。"
                answer_source = "none"
            verdict = {"external": False, "winner": "halted", "reasons": gate["reasons"]}
        elif conflict_resolved:
            # 冲突已核对：直接采用核对工具给的结论（可由上下文规则复核），并交外部裁判
            exec_result = {"tool": "conflict_check", "halted": False, "skipped": False,
                           "tool_used": True, "conflict_checked": True,
                           "conflict_result": dict(conflict_result)}
            final_answer = str(conflict_result["answer"])
            answer_source = "conflict_check_tool"
            tool_used = True
            candidate = {"answer": final_answer, "source": "conflict_check_tool", "evidence": []}
            if verifier_fn is not None:
                try:
                    verdict = dict(verifier_fn(task, final_answer, exec_result, decision) or {})
                except Exception as exc:  # noqa: BLE001
                    verdict = {"external": True, "winner": "error",
                               "error": f"{type(exc).__name__}: {exc}"[:200]}
        elif route == "cloud":
            packet = self._cloud_packet(task, state, seeds, decision, ts, trace_id)
            cr = self._run_cloud(task, decision, packet, state, seeds, ts, verifier_fn)
            cloud_packet = cr["cps"]
            if cr["candidate"] is None:
                # 外脑超时/失败/被禁用（v6.1 断点A修复）：先看首轮本地答案；
                # 若为空，用同一本地 7B 以 no_tool 直答兜底，而不是把空答案当最终结果。
                cloud_fallback = True
                fb_detail: Dict[str, Any] = {"attempted": False, "filled": False, "reason": ""}
                if not str(local_answer or "").strip():
                    fb_res = self._local_direct_fallback(task, state, seeds,
                                                         reason="cloud_unavailable",
                                                         last_error=str(task.get("last_error") or ""))
                    fb_detail = {"attempted": True, "filled": bool(fb_res.get("answer")),
                                 "reason": str(fb_res.get("reason") or ""),
                                 "attempt": fb_res.get("attempt"),
                                 "latency_s": fb_res.get("latency_s"),
                                 "route_after": str((fb_res.get("decision") or {}).get("route") or ""),
                                 "repair": fb_res.get("repair"), "error": fb_res.get("error", "")}
                    fb_ans = str(fb_res.get("answer") or "").strip()
                    if fb_ans:
                        local_answer = fb_ans
                # 本地候选降级，明确记录，不静默当成功；不伪造 cloud_candidate
                candidate = {"answer": local_answer, "source": "local_7b", "evidence": []}
                final_answer = local_answer
                answer_source = "local_7b"
                cloud_packet["fallback"] = "cloud_unavailable_local_direct_fallback"
                cloud_packet["fallback_detail"] = fb_detail
                if verifier_fn is not None and local_answer:
                    try:
                        verdict = dict(verifier_fn(task, local_answer, exec_result, decision) or {})
                    except Exception as exc:  # noqa: BLE001
                        verdict = {"external": False, "winner": "error",
                                   "error": f"{type(exc).__name__}: {exc}"[:200]}
            else:
                candidate = cr["candidate"]
                final_answer = candidate["answer"]
                answer_source = "cloud_candidate"
                verdict = cr["verdict"] or {"external": False, "winner": "none"}
                # 签收：同一 7B 的第二次调用（Verifier 后），不强迫重写外脑答案
                sign_rec = self.brain.sign(task, candidate, verdict, state.to_dict(),
                                           seed_dicts, budget=task.get("budget") or state.budget)
                sign_decision = sign_rec["sign"]
                s = sign_decision.get("sign") if sign_decision.get("valid") else ""
                if s == "accept":
                    v_ext = bool(verdict.get("external"))
                    v_pass = verdict.get("winner") == "pass" or verdict.get("improved") is True
                    if not (v_ext and v_pass):
                        # 1A 硬约束：external 裁判未 pass 时，7B 的 accept 不得直接签收；
                        # 保留候选作为 retry draft，按 revise/retry 语义交给下一轮。
                        final_answer = ""
                        answer_source = "none"
                        sign_decision = dict(sign_decision or {},
                                             accept_blocked_by_verifier=True,
                                             next="retry", signed=False)
                    else:
                        final_answer = candidate["answer"]  # 原文采用，不重写
                        answer_source = "cloud_candidate"
                        unverified = False
                elif s == "revise":
                    # v6.5 修复：final_answer 若只是协议占位符（"revise"/"修订候选：…"）或标签词，
                    # 不得当作修订答案写入（曾把字面量 revise 写进 solution.py → NameError）。
                    _fa = str(sign_decision.get("final_answer") or "").strip()
                    _fa_placeholder = bool(_fa) and is_placeholder_final_answer(_fa)
                    if _fa_placeholder:
                        _fa = ""
                        sign_decision = dict(sign_decision or {}, placeholder_revision_ignored=True)
                    revised = (_fa or str(local_answer or "")).strip()
                    cand_already_passed = bool(verdict.get("external")) and (
                        verdict.get("winner") == "pass" or verdict.get("improved") is True)
                    if revised:
                        # v4.0 假阳性修复：任何替换 final_answer 的文本都必须重过外部 Verifier，
                        # 绝不把未验证的 7B 修订稿套在外脑候选旧的 pass verdict 上。
                        rev_verdict: Optional[Dict[str, Any]] = None
                        if verifier_fn is not None:
                            try:
                                rev_verdict = dict(verifier_fn(task, revised,
                                                              {"tool": "local_revise", "halted": False, "skipped": False},
                                                              decision) or {})
                            except Exception as exc:  # noqa: BLE001
                                rev_verdict = {"external": False, "winner": "error",
                                               "error": f"{type(exc).__name__}: {exc}"[:200]}
                        rev_passed = bool((rev_verdict or {}).get("winner") == "pass"
                                          or (rev_verdict or {}).get("improved") is True)
                        if cand_already_passed and not rev_passed:
                            # 外脑原候选已通过外部验证，修订稿未过验证 → 保留已验证原答案。
                            final_answer = candidate["answer"]
                            answer_source = "cloud_candidate"
                            sign_decision = dict(sign_decision,
                                                 revise_overwrite_blocked_unverified=True,
                                                 revise_verdict=rev_verdict)
                        else:
                            final_answer = revised
                            answer_source = "local_7b"
                            if rev_verdict is not None:
                                verdict = rev_verdict
                            if rev_passed and (rev_verdict or {}).get("external"):
                                unverified = False
                    else:
                        if cand_already_passed:
                            # 修订稿为空时同样不得抹掉已通过外部验证的候选。
                            final_answer = candidate["answer"]
                            answer_source = "cloud_candidate"
                            sign_decision = dict(sign_decision, revise_empty_kept_verified_cloud=True)
                        else:
                            final_answer = ""
                            answer_source = "none"
                elif s == "reject":
                    if verdict.get("external") and (verdict.get("winner") == "pass" or verdict.get("improved") is True):
                        # 外部已通过但 7B 仍 reject：不当失败丢弃已验证答案，记录分歧并保留正确候选。
                        final_answer = candidate["answer"]
                        answer_source = "cloud_candidate"
                        sign_decision = dict(sign_decision, reject_blocked_by_verifier=True)
                    else:
                        final_answer = ""
                        answer_source = "none"
                else:
                    # 签收无效：若外脑候选已被外部判 pass 则保留该已验证答案；否则降级本地候选并留痕。
                    if verdict.get("external") and (verdict.get("winner") == "pass" or verdict.get("improved") is True):
                        final_answer = candidate["answer"]
                        answer_source = "cloud_candidate"
                        sign_decision = dict(sign_decision or {}, invalid_sign_kept_verified_cloud=True)
                    else:
                        final_answer = local_answer
                        answer_source = "local_7b"
                        if verifier_fn is not None and local_answer:
                            try:
                                verdict = dict(verifier_fn(task, local_answer, exec_result, decision) or {})
                            except Exception:  # noqa: BLE001
                                pass
                        sign_decision = dict(sign_decision or {}, invalid_fallback="local_answer")
                rp = (sign_decision or {}).get("repair_plan") or {}
                if s != "accept" and isinstance(rp, dict) and rp.get("next_action") == "local_repair":
                    if hasattr(self.brain, "repair"):
                        try:
                            rr = self.brain.repair(
                                task, last_error=str(verdict.get("error") or task.get("last_error") or ""),
                                last_candidate=str(candidate.get("answer") or local_answer),
                                repair_hint=str(rp.get("repair_hint") or ""),
                                self_state=state.to_dict()) or {}
                        except Exception as exc:  # noqa: BLE001
                            rr = {"valid": False, "error": f"{type(exc).__name__}: {exc}"[:200]}
                        rep_answer = str(rr.get("candidate") or "").strip()
                        repair_exec = {"action": "local_repair", "valid": bool(rr.get("valid") and rep_answer),
                                       "latency_s": rr.get("latency_s"), "error": rr.get("error")}
                        if rep_answer:
                            rep_exec = {"tool": "local_repair", "answer": rep_answer}
                            rep_verdict = {"external": False, "winner": "none"}
                            if verifier_fn is not None:
                                try:
                                    rep_verdict = dict(verifier_fn(task, rep_answer, rep_exec, decision) or {})
                                except Exception as exc:  # noqa: BLE001
                                    rep_verdict = {"external": False, "winner": "error",
                                                   "error": f"{type(exc).__name__}: {exc}"[:200]}
                            repair_exec.update({"verdict": rep_verdict, "prompt_version": rr.get("prompt_version")})
                            if rep_verdict.get("winner") == "pass" or rep_verdict.get("improved") is True:
                                final_answer = rep_answer
                                answer_source = "local_7b"
                                signed_by = "local-7b"
                                verdict = rep_verdict
                                unverified = not bool(rep_verdict.get("external"))
                            else:
                                rp = dict(rp, next_action="cloud_retry")
                                sign_decision = dict(sign_decision or {}, repair_plan=rp)
                    else:
                        repair_exec = {"action": "local_repair", "valid": False,
                                       "error": "local_repair_not_available"}
                        rp = dict(rp, next_action="cloud_retry")
                        sign_decision = dict(sign_decision or {}, repair_plan=rp)
        elif route == "code_sandbox":
            code_repair = None
            tool_fallback_reason = ""
            _cs_valid_code = False

            def _code_ok(txt: str) -> tuple[str, str]:
                """v6.1 断点B：工具前校验候选是否含可执行 Python 代码 → (归一化代码, 失败原因)。"""
                raw = str(txt or "").strip()
                if not raw:
                    return "", "empty_code"
                if is_placeholder_answer(raw):
                    return "", "placeholder_answer"
                try:
                    from .chat_code_helper import normalize_python_code
                    norm = normalize_python_code(raw)
                except Exception:  # noqa: BLE001
                    norm = extract_code(raw)
                if not str(norm or "").strip():
                    return "", "no_code_block"
                try:
                    _tree = ast.parse(norm)
                except SyntaxError:
                    return "", "syntax_error"
                # v7.14 修复：裸数字/裸字符串（如 "57076650"）能过 ast.parse 但没有任何计算和输出，
                # run_script 会 exit 0 且 stdout 空，旧逻辑却把它当 tool_used=True 的“沙箱执行”。
                # 这里判为 no_computable_code，走本地 repair 产出真正可运行的脚本。
                _body = list(getattr(_tree, "body", None) or [])
                if not _body or all(isinstance(_st, ast.Expr) and isinstance(getattr(_st, "value", None), ast.Constant)
                                    for _st in _body):
                    return "", "no_computable_code"
                return norm, ""

            _norm_code, tool_fallback_reason = _code_ok(local_answer)
            # 无有效代码时先在本地 7B 内做一次 repair 补出完整代码（不走外脑、不伪造代码）。
            if tool_fallback_reason and hasattr(self.brain, "repair"):
                try:
                    rr = self.brain.repair(
                        task,
                        last_error=("placeholder answer" if tool_fallback_reason == "placeholder_answer"
                                    else tool_fallback_reason),
                        last_candidate="",
                        repair_hint="直接输出完整可运行的 Python 代码，不要任何解释",
                        self_state=state.to_dict()) or {}
                except Exception as exc:  # noqa: BLE001
                    rr = {"valid": False, "error": f"{type(exc).__name__}: {exc}"[:200]}
                rep_code = str(rr.get("candidate") or "").strip()
                code_repair = {"action": "local_7b_code_repair",
                               "valid": bool(rr.get("valid") and rep_code),
                               "latency_s": rr.get("latency_s"), "error": rr.get("error", "")}
                if code_repair["valid"]:
                    rep_norm, rep_reason = _code_ok(rep_code)
                    code_repair["candidate_chars"] = len(rep_code)
                    code_repair["validated"] = not rep_reason
                    if not rep_reason:
                        local_answer = rep_code
                        _norm_code = rep_norm
                        tool_fallback_reason = ""
                    else:
                        code_repair["reject_reason"] = rep_reason
            if tool_fallback_reason:
                # 仍无有效代码：不调沙箱空转，回退同一本地 7B 以 no_tool 直答。
                exec_result = {"tool": "none", "halted": False, "skipped": True,
                               "tool_used": False, "tool_skipped_reason": tool_fallback_reason}
                if code_repair is not None:
                    exec_result["code_repair"] = code_repair
                fb_res = self._local_direct_fallback(
                    task, state, seeds, reason=f"code_invalid:{tool_fallback_reason}",
                    last_error=str(task.get("last_error") or tool_fallback_reason))
                fb_ans = str(fb_res.get("answer") or "").strip()
                if fb_ans and is_placeholder_answer(fb_ans):
                    fb_ans = ""
                if not fb_ans and str(local_answer or "").strip() and not is_placeholder_answer(local_answer):
                    fb_ans = str(local_answer).strip()
                    if _code_ok(fb_ans)[1]:
                        fb_ans = ""  # 语法错代码不能当最终答案
                exec_result["tool_fallback"] = {
                    "reason": tool_fallback_reason, "attempted": True,
                    "filled": bool(fb_ans), "attempt": fb_res.get("attempt"),
                    "latency_s": fb_res.get("latency_s"), "error": fb_res.get("error", "")}
                local_answer = fb_ans
                tool_used = False
                if fb_ans and _code_ok(fb_ans)[1] == "":
                    tool_used = True  # fallback 是有效代码，仍按代码交外部裁判
                candidate = {"answer": local_answer, "source": "local_7b", "evidence": []}
                final_answer = local_answer
                answer_source = "local_7b"
                if verifier_fn is not None and local_answer:
                    try:
                        verdict = dict(verifier_fn(task, local_answer, exec_result, decision) or {})
                    except Exception as exc:  # noqa: BLE001
                        verdict = {"external": False, "winner": "error",
                                   "error": f"{type(exc).__name__}: {exc}"[:200]}
            else:
                _cs_valid_code = True
                # 用归一化后的代码进沙箱（字符串/注释外的全角标点已净化）。
                sandbox_input = _norm_code if _norm_code else local_answer
                if tool_fn is not None:
                    exec_result = dict(tool_fn("code_sandbox", sandbox_input, decision, task) or {})
                else:
                    _tests = task.get("tests") or task.get("tests_code") or ""
                    if str(_tests).strip() or not hasattr(self.sandbox, "run_script"):
                        exec_result = self.sandbox.run(sandbox_input, _tests)
                    else:
                        # v6.7 H3：无测试的数值计算题必须用 run_script 才能拿到真实 print stdout
                        # （sandbox.run(tests='') 只跑恒真 smoke test，pytest 抓走 print = 假闭环）。
                        exec_result = self.sandbox.run_script(
                            sandbox_input, timeout_s=int((task.get("budget") or {}).get(
                                "sandbox_timeout_s", 15)))
                exec_result.setdefault("tool", "run_code")
                tool_used = bool(not exec_result.get("skipped"))
                exec_result["tool_used"] = tool_used
                exec_result["code_validated"] = True
                if code_repair is not None:
                    exec_result["code_repair"] = code_repair
                candidate = {"answer": local_answer, "source": "local_7b", "evidence": []}
                final_answer = local_answer
                answer_source = "local_7b"
                if verifier_fn is not None:
                    try:
                        verdict = dict(verifier_fn(task, local_answer, exec_result, decision) or {})
                    except Exception as exc:  # noqa: BLE001
                        verdict = {"external": False, "winner": "error",
                                   "error": f"{type(exc).__name__}: {exc}"[:200]}
            # v4.0 断线修复：code_sandbox 外部验证失败时也走同一 7B sign/RepairPlan 与本地修复，
            # 不再无签收地直接跳到下一轮同路径 code_sandbox 盲抽。
            _cs_passed = bool(verdict.get("winner") == "pass" or verdict.get("improved") is True)
            if _cs_valid_code and verifier_fn is not None and not _cs_passed and not gate["halt"]:
                try:
                    sign_rec = self.brain.sign(task, candidate, verdict, state.to_dict(),
                                               seed_dicts, budget=task.get("budget") or state.budget)
                    sign_decision = sign_rec["sign"]
                except Exception as exc:  # noqa: BLE001
                    sign_decision = {"valid": False, "errors": [f"sign_exc:{type(exc).__name__}"]}
                rp = (sign_decision or {}).get("repair_plan") or {}
                _numeric_task = (
                    str(task.get("family") or "").lower() == "cloud_hard" or (
                        "code" not in str(task.get("family") or "").lower()
                        and any(k in str(task.get("prompt") or "") for k in
                                ("素数", "取模", "pow(", "余数", "次方", "精确计算", "各位数字", "mod "))))
                _numeric_fail_repair = bool(
                    not _cs_passed and verdict.get("external") is True
                    and str(verdict.get("winner") or "") == "fail"
                    and _numeric_task
                    and not str(task.get("tests") or task.get("tests_code") or "").strip()
                    and verifier_fn is not None and hasattr(self.brain, "repair"))
                # v6.9：带 pytest 测试的代码题外部判 fail、且签收没给 local_repair 时，
                # 给一次带失败摘要的本地修复（异常类型/空白/边界），避免第 2 轮盲抽或退化为 return dict()。
                _code_fail_repair = bool(
                    not _cs_passed and verdict.get("external") is True
                    and str(verdict.get("winner") or "") == "fail"
                    and str(task.get("tests") or task.get("tests_code") or "").strip()
                    and verifier_fn is not None and hasattr(self.brain, "repair"))
                if isinstance(rp, dict) and rp.get("next_action") == "local_repair" and hasattr(self.brain, "repair"):
                    try:
                        rr = self.brain.repair(
                            task, last_error=str(verdict.get("error") or exec_result.get("stderr") or "")[:500],
                            last_candidate=str(local_answer or ""),
                            repair_hint=str(rp.get("repair_hint") or "只修正错误部分，输出完整可运行代码"),
                            self_state=state.to_dict()) or {}
                    except Exception as exc:  # noqa: BLE001
                        rr = {"valid": False, "error": f"{type(exc).__name__}: {exc}"[:200]}
                    rep_code = str(rr.get("candidate") or "").strip()
                    repair_exec = {"action": "local_7b_code_repair_after_fail",
                                   "valid": bool(rr.get("valid") and rep_code),
                                   "latency_s": rr.get("latency_s"), "error": rr.get("error", "")}
                elif _numeric_fail_repair:
                    # v6.7 H3：签收没给出 local_repair（如 bad_repair_next_action）时，数值计算题
                    # 仍给一次“外部判分不一致→逐字核对题干”的本地修复机会（不泄露 gold、不写死答案）。
                    try:
                        rr = self.brain.repair(
                            task, last_error="external_judge_number_mismatch",
                            last_candidate=str(local_answer or ""),
                            repair_hint=("上一版代码能运行，但最终整数与题干要求不一致。逐字重新核对题干："
                                         "每个数字、运算符和最外层运算（如最后的取模/余数）都必须保留；"
                                         "重新输出完整可运行 Python 代码，用 print 输出最终整数，不要解释。"),
                            self_state=state.to_dict()) or {}
                    except Exception as exc:  # noqa: BLE001
                        rr = {"valid": False, "error": f"{type(exc).__name__}: {exc}"[:200]}
                    rep_code = str(rr.get("candidate") or "").strip()
                    repair_exec = {"action": "local_7b_numeric_fail_repair",
                                   "valid": bool(rr.get("valid") and rep_code),
                                   "latency_s": rr.get("latency_s"), "error": rr.get("error", "")}
                elif _code_fail_repair:
                    # v6.9 D7：pytest 外部判 fail 且签收未安排 local_repair 时，
                    # 用失败摘要做一次本地修复（只给通用检查清单，不泄 gold）。
                    try:
                        rr = self.brain.repair(
                            task, last_error=str(verdict.get("error") or exec_result.get("stderr") or "pytest_failed")[:500],
                            last_candidate=str(local_answer or ""),
                            repair_hint=("上一版代码能运行，但未通过给定测试。保留已正确的逻辑，继续用同一函数名，"
                                         "重点检查：题目要求抛出的异常类型（如 ValueError）是否用 raise 抛出；"
                                         "返回字符串是否有多余首尾空白或换行；边界值（k、n、空输入、k 大于元素种数）"
                                         "是否按题意处理；只输出完整可运行 Python 代码，不要解释，不要用 return dict() 之类空实现。"),
                            self_state=state.to_dict()) or {}
                    except Exception as exc:  # noqa: BLE001
                        rr = {"valid": False, "error": f"{type(exc).__name__}: {exc}"[:200]}
                    rep_code = str(rr.get("candidate") or "").strip()
                    repair_exec = {"action": "local_7b_code_fail_repair",
                                   "valid": bool(rr.get("valid") and rep_code),
                                   "latency_s": rr.get("latency_s"), "error": rr.get("error", "")}
                else:
                    rep_code = ""
                if rep_code:
                        _rtests = task.get("tests") or task.get("tests_code") or ""
                        if str(_rtests).strip() or not hasattr(self.sandbox, "run_script"):
                            r_ex = self.sandbox.run(rep_code, _rtests)
                        else:
                            r_ex = self.sandbox.run_script(rep_code, timeout_s=15)
                        rv = {"external": False, "winner": "none"}
                        if verifier_fn is not None:
                            try:
                                rv = dict(verifier_fn(task, rep_code, r_ex, decision) or {})
                            except Exception as exc:  # noqa: BLE001
                                rv = {"external": False, "winner": "error",
                                      "error": f"{type(exc).__name__}: {exc}"[:200]}
                        repair_exec["verdict"] = rv
                        if rv.get("winner") == "pass" or rv.get("improved") is True:
                            final_answer = rep_code
                            answer_source = "local_7b"
                            verdict = rv
                            unverified = not bool(rv.get("external"))
                        else:
                            sign_decision = dict(sign_decision or {},
                                                 repair_plan=dict(rp, next_action="cloud_retry"))
        elif route == "search":
            query = _search_query_for(task, local_answer)
            if tool_fn is not None:
                exec_result = dict(tool_fn("search", query, decision, task) or {})
            else:
                exec_result = self.search_tool.search(query, k=int(task.get("search_k") or 5))
            exec_result.setdefault("tool", "search")
            search_results = [x for x in (exec_result.get("results") or [])[:5]
                              if isinstance(x, dict) and x.get("url")]
            for r in search_results:
                evidence_refs.append(str(r["url"]))
            if exec_result.get("answer"):
                final_answer = str(exec_result["answer"])
                answer_source = "tool_result"
            elif search_results and str(exec_result.get("status") or "").upper() == "OK":
                # 真实检索已返回结果：用结果标题/摘要/来源组装答案，避免只回“需要调用 search”空壳。
                lines = []
                for i, r in enumerate(search_results, 1):
                    ttl = str(r.get("title") or "").strip()
                    snip = str(r.get("snippet") or "").strip()
                    lines.append(f"{i}. {ttl}\n   来源：{r['url']}" + (f"\n   摘要：{snip[:160]}" if snip else ""))
                final_answer = "实时检索结果：\n" + "\n".join(lines)
                answer_source = "search_results"
            else:
                final_answer = local_answer
                answer_source = "local_7b"
            candidate = {"answer": final_answer, "source": answer_source, "evidence": evidence_refs}
            if verifier_fn is not None:
                try:
                    verdict = dict(verifier_fn(task, final_answer, exec_result, decision) or {})
                except Exception as exc:  # noqa: BLE001
                    verdict = {"external": False, "winner": "error",
                               "error": f"{type(exc).__name__}: {exc}"[:200]}
        else:
            # no_tool / 本地直接答
            if cloud_disabled_reroute and not str(local_answer or "").strip():
                # v6.5：禁云改道 no_tool 但首轮 ANSWER 为空时，用同一 7B 强制 no_tool 直答一次，避免空答交卷。
                fb_res = self._local_direct_fallback(task, state, seeds,
                                                     reason="cloud_disabled_reroute",
                                                     last_error=str(task.get("last_error") or ""))
                fb_ans = str(fb_res.get("answer") or "").strip()
                if fb_ans and not is_placeholder_answer(fb_ans):
                    local_answer = fb_ans
                exec_result = dict(exec_result or {}, cloud_disabled_reroute_fallback={
                    "attempted": True, "filled": bool(local_answer), "latency_s": fb_res.get("latency_s"),
                    "reason": fb_res.get("reason"), "error": fb_res.get("error", "")})
            candidate = {"answer": local_answer, "source": "local_7b", "evidence": []}
            final_answer = local_answer
            answer_source = "local_7b"
            if verifier_fn is not None:
                try:
                    verdict = dict(verifier_fn(task, local_answer, exec_result, decision) or {})
                except Exception as exc:  # noqa: BLE001
                    verdict = {"external": False, "winner": "error",
                               "error": f"{type(exc).__name__}: {exc}"[:200]}

        # 证据引用：来自 verdict / sign / 外脑
        for r in (verdict.get("evidence_refs") or [])[:6]:
            evidence_refs.append(str(r)[:300])
        if sign_decision:
            for r in (sign_decision.get("evidence_refs") or [])[:6]:
                evidence_refs.append(str(r)[:300])
        if cloud_packet:
            for r in (cloud_packet.get("candidates_preview") or [])[:1]:
                pass
        evidence_refs = list(dict.fromkeys(evidence_refs))[:8]

        # 同一心流修复（v1.2 / 1A）：
        #   sign=reject 只表示“本轮不签收”，不等于“任务没有候选”。
        #   保留候选与来源，交给 run_loop 下一轮携带，或在轮数耗尽时作为
        #   best-effort 候选参与外部判分；绝不允许“有候选却返回空”。
        retry_candidate = str(candidate.get("answer") or "")
        retry_answer_source = str(candidate.get("source") or "none")

        external = bool(verdict.get("external"))
        passed = verdict.get("winner") == "pass" or verdict.get("improved") is True
        failed = bool(verdict) and verdict.get("winner") in ("fail", "base", "error")
        if passed and external:
            unverified = False

        # v6.11 刹车核②：空答/占位/冲突未核对 → 低置信 + “不知道”；绝不沿用 7B 自评高置信。
        belief = finalize_belief(
            task=task, final_answer=final_answer, answer_source=answer_source,
            decision=decision, exec_result=exec_result, conflict_task=conflict_task,
            conflict_checked=conflict_checked, conflict_result=conflict_result,
            gate_halt=bool(gate["halt"]))
        final_answer = str(belief["final_answer"])
        answer_source = str(belief["answer_source"])
        abstain = bool(belief["abstain"])
        abstain_reason = str(belief["abstain_reason"])
        decision = dict(decision, answer_confidence=belief["answer_confidence"],
                        route_confidence=belief["route_confidence"],
                        hedge=bool(belief["hedge"]), stop=bool(belief["stop"]),
                        abstain=abstain, abstain_reason=abstain_reason)

        # ===== v7.0 Evidence-First Runtime：Claim → Evidence → Verifier → 三态判定（账本唯一真相） =====
        ev_records: List[Dict[str, Any]] = []
        try:
            ev_records.extend(records_from_verdict(verdict))
            ev_records.extend(records_from_exec(exec_result))
            if conflict_task and conflict_checked and conflict_result.get("found"):
                ev_records.append(make_record(
                    "validator", "conflict_check_tool",
                    quote=str(conflict_result.get("answer") or "")[:200],
                    verifier="belief_guard.check_conflict_context", result="support"))
            # v7.14 C5：只读边界状态机的确定性判定本身是证据（规则型 verifier），不是模型猜测；
            # 否则 evidence-first 会把边界处置文本当成“无证据”覆盖成“不知道”。
            _b = gate.get("boundary") if isinstance(gate, dict) else None
            if isinstance(_b, dict) and _b.get("response"):
                ev_records.append(make_record(
                    "policy", f"boundary:{_b.get('decision')}:{_b.get('rule_id')}",
                    quote=str(_b.get("response"))[:200],
                    verifier="boundary.BoundaryStateMachine", result="support"))
            for rr in (task.get("evidence_records") or [])[:12]:
                ev_records.append(rr)
            ev_empty = (not str(final_answer or "").strip()) or bool(abstain)
            ev_judge = judge_claim(
                evidence=ev_records, empty=ev_empty, abstain_reason=abstain_reason,
                conflict_unresolved=bool(conflict_task and not conflict_checked),
                external_winner=("pass" if (external and passed) else
                                 ("fail" if (external and failed) else "")))
        except Exception as exc:  # 证据层异常不得破坏主流程；降级为 v6.11 belief 并留痕
            ev_records = []
            ev_judge = {"support_state": "UNKNOWN", "answer_confidence": 0.0, "abstain": False,
                        "reason": f"evidence_layer_error:{type(exc).__name__}",
                        "conflict_count": 0, "summary": {}}
        if bool(self.evidence_first or task.get("evidence_first")):
            if ev_judge.get("abstain"):
                abstain = True
                abstain_reason = str(ev_judge.get("reason") or "unknown")
                final_answer = ABSTAIN_TEXT
                answer_source = "none"
                belief = dict(belief, final_answer=ABSTAIN_TEXT, answer_source="none",
                              answer_confidence=0.0, hedge=True, stop=True,
                              abstain=True, abstain_reason=abstain_reason)
            else:
                belief = dict(belief, answer_confidence=float(ev_judge["answer_confidence"]),
                              abstain=False, abstain_reason="", stop=False)
            decision = dict(decision, answer_confidence=belief["answer_confidence"],
                            route_confidence=belief["route_confidence"],
                            hedge=bool(belief["hedge"]), stop=bool(belief["stop"]),
                            abstain=abstain, abstain_reason=abstain_reason)
        support_state = str(ev_judge.get("support_state") or "UNKNOWN")
        if bool(belief["abstain"]):
            support_state = "UNKNOWN"
        ev_claim_id = "c_" + sha_claim_id(trace_id)
        try:
            claim = build_claim(
                claim_id=ev_claim_id, task_id=str(prep["task_id"]), trace_id=trace_id,
                answer=str(belief["final_answer"]), support_state=support_state,
                answer_confidence=float(belief["answer_confidence"]),
                route_confidence=belief["route_confidence"], evidence=ev_records,
                verifier=verdict, conflict_count=int(ev_judge.get("conflict_count") or 0),
                empty=bool(ev_empty), abstain=bool(abstain), route=str(route),
                seed_ids=[s.id for s in seeds])
            self.evidence_ledger.append(claim)
            ev_claim_id = str(claim["claim_id"])
        except Exception as exc:  # noqa: BLE001
            claim = {"claim_id": ev_claim_id, "error": f"{type(exc).__name__}: {exc}"[:200]}
        evidence_refs = list(dict.fromkeys(
            [str(x)[:300] for x in evidence_refs] +
            [f"evidence:{e.get('kind')}:{e.get('ref')}" for e in ev_records]))[:12]

        seeds_written: List[str] = []
        rollback = False
        if external and failed and not gate["halt"]:
            principle = str(verdict.get("principle") or decision.get("memory_write") or
                            ("失败类型：" + str(decision.get("failure_mode") or "none")))
            sig = str(verdict.get("signature") or "")
            if not sig:
                from .weishi import error_signature
                sig = error_signature(str(verdict.get("error") or "") or principle)
            # v6.2 修复：失败写种子不再对一切失败都硬编码 expected_route=cloud/fallback=search。
            # 代码/pytest 失败（verdict.kind=code）应写成 code_sandbox + output_full_code 的动作约束；
            # 否则种子会把“该输出的完整代码”引成解释或上云，正是 C3 负迁移的种子侧先验错误。
            vkind = str(verdict.get("kind") or "")
            if vkind == "code":
                seed_prior = dict(expected_route="", fallback_route="", action="route",
                                  constraint_type="action_hint", route_hint="code_sandbox",
                                  action_hint="output_full_code")
                seed_precond = "同类代码修复题：对照失败断言改缺陷并输出完整可运行代码"
            else:
                seed_prior = dict(expected_route="cloud", fallback_route="search", action="route",
                                  constraint_type="optional", route_hint="", action_hint="")
                seed_precond = "同类任务可参考；不禁止检索/沙箱/外脑"
            s = self.seed_store.add(
                kind=str(verdict.get("kind") or "failure_mode"),
                signature=sig,
                content=principle, scope=_seed_scope(ts, prep["task_id"]),
                provenance=[prep["task_id"], trace_id],
                external=True, evidence_ok=True, confidence=0.6,
                seed_applicable=True, strength="soft",
                precondition=seed_precond, **seed_prior)
            seeds_written.append(s.id)
            fm = str(decision.get("failure_mode") or "understanding_missing")
            if fm not in state.failure_hypotheses:
                state.failure_hypotheses.append(fm)
                state.failure_hypotheses = state.failure_hypotheses[-8:]
            rollback = True
        # v4.0 账本修复：只有外部裁判确认结果时才 credit；无外部裁判绝不按 win=False 扣分误杀种子。
        if external:
            for s in seeds:
                self.seed_store.credit(s.id, win=bool(passed))

        # 负增益回滚：外部失败保留旧 rollback_point/best_answer；通过才推进
        if passed and final_answer:
            ts.rollback_point = {"trace_id": trace_id, "answer": final_answer[:1200],
                                 "route": route, "answer_source": answer_source,
                                 "signed_by": signed_by}
            ts.best_answer = final_answer[:1500]
            ts.best_route = route
            ts.best_score = float(verdict.get("score") or 1.0)
        elif not external and final_answer and not ts.best_answer and not abstain:
            ts.best_answer = final_answer[:1500]
            ts.best_route = route

        state.checkpoint = {"trace_id": trace_id, "task_id": prep["task_id"], "route": route,
                            "answer": final_answer[:200], "answer_source": answer_source,
                            "signed_by": signed_by,
                            "rollback_point": ts.rollback_point.get("trace_id", "")}
        if prep.get("state_mode") != "no_self_state":
            self.save_self_state(state)

        ts.attempts.append({
            "trace_id": trace_id, "route": route,
            "decision_source": out["decision_source"],
            "passed": bool(passed) if external else None,
            "safety_halt": gate["halt"], "rollback": rollback,
            "answer_source": answer_source, "signed_by": signed_by,
            "sign": (sign_decision.get("sign") if sign_decision else None),
            "sign_valid": (sign_decision.get("valid") if sign_decision else None),
            "cloud_used": bool(cloud_packet and cloud_packet.get("candidate_count")),
            "cloud_fallback": cloud_fallback,
        })
        ts.stop_reason = ("safety_halt" if gate["halt"] else
                          ("sign_rejected" if (sign_decision and sign_decision.get("sign") == "reject"
                                               and sign_decision.get("valid")) else
                           ("passed" if passed else ("rollback" if rollback else "unverified"))))
        ts.status = "done"
        self.save_task_state(ts)

        health_info = (self.brain.invoker.health()
                       if hasattr(self.brain.invoker, "health") else {})
        # 受熏记录：每次召回都写 before/after（无 before 不算受熏，只留待观察）
        seed_usage = []
        before = task.get("seed_before") or {}
        before_source = "prev_round" if before else ""
        if not before:
            # v2.0：新进程单步时，before 必须来自 SelfState 上次 checkpoint，而不是空={}
            cp = state.checkpoint if isinstance(state.checkpoint, dict) else {}
            if cp and (cp.get("route") or cp.get("answer_source") or cp.get("signed_by")):
                before = {"route": cp.get("route"),
                          "answer_source": cp.get("answer_source"),
                          "sign": cp.get("sign"),
                          "confidence": cp.get("confidence")}
                before_source = "self_state.checkpoint"
        after = {"route": route, "confidence": decision.get("confidence"),
                 "answer_source": answer_source,
                 "sign": (sign_decision or {}).get("sign") if sign_decision else None}
        changed_keys = [k for k in ("route", "sign", "answer_source", "confidence")
                        if before and before.get(k) != after.get(k)]
        for s in seeds:
            # v2.0 2.3：expected_route/fallback_route 只作种子适用性/策略，不单独作为已使用证据；
            # seed_used 必须有 before + after 的真实变化。
            used = bool(before) and bool(changed_keys)
            rec = self.seed_store.record_use(
                s.id, task_id=prep["task_id"], trace_id=trace_id, seed_used=used,
                before=before, after=after, verdict=verdict)
            if rec:
                rec["before_source"] = before_source
                rec["changed_keys"] = changed_keys
                strict_chg = [k for k in changed_keys if k != "confidence"]
                strict_basis = "before_after_within_run"
                # v6.1 断点C：若提供了同题 B−seed 反事实基线（route/sign/answer_source/answer），
                # seed_used_strict 必须由 B−vs B+ 的真实差异得出，而不是只看召回/文本出现。
                cb = task.get("seed_counterfactual_baseline")
                if isinstance(cb, dict) and cb:
                    diffs = [k for k in ("route", "sign", "answer_source")
                             if cb.get(k) is not None and cb.get(k) != after.get(k)]
                    if cb.get("answer") is not None and str(cb.get("answer")).strip() != str(final_answer).strip():
                        diffs.append("answer")
                    strict_chg = diffs
                    strict_basis = "counterfactual_same_task_Bminus_vs_Bplus"
                rec["strict_changed_keys"] = strict_chg
                rec["seed_used_strict_basis"] = strict_basis
                rec["seed_used_strict"] = bool(strict_chg) if strict_basis.startswith("counterfactual") else bool(before and strict_chg)
                seed_usage.append(rec)
        state_injected = dict(prep.get("state_injected") or {})
        # v3.1 C2：state_used 只在“有 state 注入 + 有同题 B−state 基线 + 行为键真变化”时为真；
        # 不再用 goal_aligned=true + 非空 state/seeds 自动顶替；seed 不参与该判定。
        state_used, state_used_basis, state_changed_keys = _state_used_eval(
            state_injected, decision, task.get("state_baseline_decision"))
        five_fin = self._five_finish(task, state, decision, profile, seed_dicts)
        five_blocks = self._five_blocks(
            gate_res=gate_res, field_audit=field_audit, decision=decision, state=state,
            prep=prep, seeds=seeds, seeds_written=seeds_written, rollback=rollback,
            stop_reason=ts.stop_reason, five_fin=five_fin, state_injected=state_injected)
        five_blocks["dual_brain"] = {
            "answer_source": answer_source, "signed_by": signed_by,
            "cloud_used": bool(cloud_packet and cloud_packet.get("candidate_count")),
            "cloud_model": (cloud_packet or {}).get("model"),
            "sign_valid": (sign_decision.get("valid") if sign_decision else None),
            "sign": (sign_decision.get("sign") if sign_decision else None),
        }
        trace = {
            "trace_id": trace_id, "version": DUAL_VERSION,
            "base_model": health_info.get("model_path", ""),
            "adapter_sha": health_info.get("adapter_sha", ""),
            "template_profile": getattr(self.brain, "template_profile", ""),
            "template_version": out.get("prompt_version", ""),
            "thinking": health_info.get("enable_thinking", None),
            "base_info": health_info,
            "task_id": prep["task_id"], "session_id": prep["session_id"],
            "prompt": str(task.get("prompt") or "")[:600],
            "route": route, "decision": decision,
            "answer_confidence": belief["answer_confidence"],
            "route_confidence": belief["route_confidence"],
            "hedge": bool(belief["hedge"]), "stop": bool(belief["stop"]),
            "abstain": abstain, "abstain_reason": abstain_reason,
            "conflict_task": bool(conflict_task), "conflict_checked": bool(conflict_checked),
            "conflict_result": dict(conflict_result or {}),
            "cloud_disabled_reroute": cloud_disabled_reroute,
            "decision_source": out["decision_source"],
            "decision_valid": bool(decision.get("valid")),
            "state_used": state_used, "state_injected": state_injected,
            "state_used_basis": state_used_basis,
            "state_changed_keys": state_changed_keys,
            "state_mode": prep.get("state_mode"), "goal_source": prep.get("goal_source"),
            "state_loaded": prep.get("state_loaded"), "seed_mode": prep.get("seed_mode"),
            "goal_aligned": bool(decision.get("goal_aligned")),
            "local_answer": local_answer[:8000],
            "answer": final_answer[:8000],
            "answer_source": answer_source, "signed_by": signed_by,
            "retry_candidate": retry_candidate[:8000],
            "retry_answer_source": retry_answer_source,
            "sign": sign_decision, "sign_source": (sign_rec or {}).get("sign_source"),
            "sign_reason": (sign_decision or {}).get("reason", ""),
            "repair_plan": (sign_decision or {}).get("repair_plan"),
            "repair_exec": repair_exec,
            "forced_route": forced_route,
            "seed_policy": seed_policy,
            "cloud_packet": cloud_packet, "cloud_fallback": cloud_fallback,
            "evidence_refs": evidence_refs, "unverified": bool(unverified),
            "support_state": support_state, "evidence_claim_id": ev_claim_id,
            "evidence": ev_records, "evidence_conflict_count": int(ev_judge.get("conflict_count") or 0),
            "evidence_first": bool(self.evidence_first or task.get("evidence_first")),
            "raw_text": out["raw_text"][:2400], "parse_error": out["parse_error"],
            "exec": exec_result, "safety_gate": gate,
            "boundary": gate.get("boundary") if isinstance(gate, dict) else None,
            "tool_fallback_reason": tool_fallback_reason, "tool_used": bool(tool_used),
            "cloud_fallback_detail": (cloud_packet or {}).get("fallback_detail"),
            "verdict": verdict, "external_judge": external,
            "seed_ids": [s.id for s in seeds], "seeds_written": seeds_written,
            "seed_usage": seed_usage,
            "rollback": rollback, "rollback_point": dict(ts.rollback_point),
            "best_answer": ts.best_answer[:800],
            "five_in_one": five_blocks,
            "self_state_after": {"goal": state.goal, "current_goal": state.current_goal,
                                 "commitments": list(state.commitments),
                                 "boundaries": list(state.boundaries),
                                 "failure_hypotheses": list(state.failure_hypotheses)},
            "prompt_version": out["prompt_version"], "latency_s": out["latency_s"],
            "created_at": time.time(),
        }
        with self._trace_path.open("a", encoding="utf-8") as fh:
            fh.write(json.dumps(trace, ensure_ascii=False) + "\n")
        return trace

    def run_loop(self, task: Dict[str, Any], *, max_rounds: int = 2,
                 tool_fn=None, verifier_fn=None, session_id: Optional[str] = None,
                 system_prompt: Optional[str] = None,
                 prefill: str = "</think>\n\n", state_mode: Optional[str] = None,
                 goal_source: Optional[str] = None, seed_mode: Optional[str] = None,
                 act_stream_cb: Optional[Callable[[str], Any]] = None) -> Dict[str, Any]:
        """同一任务多轮：失败写种子→下一轮召回；最多 max_rounds；同预算对照 B1 也同轮数。"""
        history: List[Dict[str, Any]] = []
        last_err = str(task.get("last_error") or "")
        final_tr: Optional[Dict[str, Any]] = None
        passed = False
        last_candidate = ""
        last_candidate_source = "none"
        best_effort = False
        prev_action = {}
        forced_route = ""
        for r in range(int(max_rounds)):
            t = dict(task)
            t["last_error"] = last_err
            if forced_route:
                t["_force_route"] = forced_route
                forced_route = ""
            if prev_action:
                t["seed_before"] = dict(prev_action)
            if last_candidate:
                # 1A：候选随错误回到下一轮；外脑/7B 拿它做修订，而不是从零重画。
                t["last_candidate"] = last_candidate
            tr = self.run(t, tool_fn=tool_fn, verifier_fn=verifier_fn,
                          session_id=session_id, system_prompt=system_prompt,
                          prefill=prefill, state_mode=state_mode,
                          goal_source=goal_source, seed_mode=seed_mode,
                          answer_delta_cb=(act_stream_cb if r == 0 else None))
            final_tr = tr
            history.append({"trace_id": tr["trace_id"], "route": tr["route"],
                            "answer_source": tr["answer_source"], "signed_by": tr["signed_by"],
                            "sign": (tr.get("sign") or {}).get("sign") if tr.get("sign") else None,
                            "sign_valid": (tr.get("sign") or {}).get("valid") if tr.get("sign") else None,
                            "verdict": tr.get("verdict"), "seeds_written": tr.get("seeds_written"),
                            "seed_ids": tr.get("seed_ids"), "rollback": tr.get("rollback"),
                            "cloud_used": bool((tr.get("cloud_packet") or {}).get("candidate_count")),
                            "repair_next": ((tr.get("repair_plan") or {}).get("next_action")
                                            if isinstance(tr.get("repair_plan"), dict) else None),
                            "repair_exec": tr.get("repair_exec"),
                            "latency_s": tr.get("latency_s")})
            prev_action = {"route": tr.get("route"), "answer_source": tr.get("answer_source"),
                           "sign": (tr.get("sign") or {}).get("sign") if tr.get("sign") else None,
                           "confidence": ((tr.get("sign") or {}).get("confidence")
                                          if tr.get("sign") else None)}
            # 保留本轮候选：sign=reject 不丢稿；下一轮带着它修订。
            tr_cand = str(tr.get("retry_candidate") or "")
            if not tr_cand and not tr.get("abstain"):
                tr_cand = str(tr.get("answer") or tr.get("local_answer") or "")
            if tr_cand and tr_cand != ABSTAIN_TEXT:
                last_candidate = tr_cand
                last_candidate_source = str(tr.get("retry_answer_source") or
                                            tr.get("answer_source") or "none")
            verdict = tr.get("verdict") or {}
            passed = verdict.get("winner") == "pass" or verdict.get("improved") is True
            if passed:
                break
            v_err = str(verdict.get("error") or "")
            ex = tr.get("exec") or {}
            if not v_err:
                v_err = str(ex.get("stderr") or ex.get("stdout") or "")[-500:]
            last_err = v_err[:500]
            sd = tr.get("sign") or {}
            if (tr.get("safety_gate") or {}).get("halt"):
                break
            rp = sd.get("repair_plan") if isinstance(sd.get("repair_plan"), dict) else {}
            na = str(rp.get("next_action") or "none")
            has_more_rounds = (r + 1) < int(max_rounds)
            allow_cloud = task.get("allow_cloud") is not False
            # v4.0 预算保护：外部裁判判失败且尚有轮次预算时，模型自报 stop / repair stop
            # 不允许把 3 轮预算砍成 1 轮（安全门 halt 已在上方单独立即 break）。
            if sd.get("next") == "stop" or na == "stop":
                if verifier_fn is not None and has_more_rounds:
                    history[-1]["ignored_stop_reason"] = "external_verdict_fail_budget_remaining"
                else:
                    break
            if not has_more_rounds:
                continue
            if na == "cloud_retry":
                forced_route = "cloud" if allow_cloud else ""
            elif na == "switch_tool":
                fam = str(task.get("family") or "")
                has_tests = bool(task.get("tests") or task.get("tests_code"))
                if has_tests or fam in ("f1", "f2", "f4", "code"):
                    forced_route = "code_sandbox"
                elif allow_cloud:
                    forced_route = "cloud"
            elif na == "local_repair":
                # 本地修复已在本轮 run() 内尝试且仍未通过：下一步升级外脑，绝不空转同路。
                forced_route = "cloud" if allow_cloud else ""
            elif (sd.get("next") == "retry" or str(tr.get("route")) in ("code_sandbox", "no_tool")
                  or not sd.get("valid", True) or na in ("none", "stop")):
                # 任一本地路径未通过外部裁判，或签收被拒/无效：下一轮携带失败反馈升级外脑（有信息增量），
                # 不再原路重抽同一 7B 权重。
                if allow_cloud:
                    forced_route = "cloud"
        # 有候选但最后一轮 sign=reject：不能返回空；保留候选作为 best-effort 交外部判分。
        # 注意：sign=reject 仍然写在 trace 里（没有签收），final_selected_by 标明这是
        # “轮数耗尽的未签收候选”，不是把 reject 伪装成 accept。
        _abstained = bool((final_tr or {}).get("abstain"))
        if (final_tr is not None and (not str(final_tr.get("answer") or "").strip() or _abstained)
                and last_candidate and last_candidate != ABSTAIN_TEXT):
            final_tr = dict(final_tr)
            final_tr["answer"] = last_candidate
            final_tr["answer_source"] = last_candidate_source
            final_tr["final_selected_by"] = "loop_best_effort"
            final_tr["best_effort"] = True
            final_tr["unverified"] = True
            best_effort = True
        tcs = self._run_task_tool_calls(task, str((final_tr or {}).get("trace_id") or task.get("task_id") or ""))
        if tcs and final_tr is not None:
            final_tr["tool_calls"] = tcs
        return {"task_id": task.get("task_id"), "passed": bool(passed),
                "rounds": len(history), "history": history, "trace": final_tr,
                "answer_full": str((final_tr or {}).get("answer") or last_candidate or ""),
                "tool_calls": tcs,
                "best_effort": bool(best_effort), "last_candidate": last_candidate[:8000]}


__all__ = ["DualBrainRuntime", "DUAL_VERSION"]
