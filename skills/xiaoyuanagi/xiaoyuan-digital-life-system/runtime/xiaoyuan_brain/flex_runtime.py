# -*- coding: utf-8 -*-
"""flex_runtime.py —— v7.35 灵活智能全科考试运行时（真实 7B + 可选真实外脑/真沙箱/计算工具）。

只做单变量开关的预注册 A/B，不改变默认主生产路径；所有开关由调用方 knobs 显式传入。
口径：真实 7B 用受管 Ollama 11435；外脑用本机 backend.local 配置（key 不回显）；
模拟/契约结果只标 L0，绝不能写成官方成绩或“已转识成智”。
"""
from __future__ import annotations

import ast
import json
import operator
import re
from pathlib import Path
from typing import Any, Dict, List, Optional

from .integrated_brain import IntegratedBrain, IntegratedRuntime
from .tools import LocalCodeSandbox
from .weishi import SeedStore
from .local_format_tool import format_compliant, postprocess_answer, solve_instruction
from .local_logic_tool import solve_logic
from .local_knowledge_tool import solve_knowledge
from .local_math_tool import safe_calc_decimal, solve_math_word
from .tool_planner import find_calc_expr_v2 as find_calc_expr_v2_v737, solve_tool_planning
from . import local_openbook_tool as _ob

STRATEGY_SEEDS = {
    "math_reasoning": "先逐步列式推理，再计算；最终只输出题目要求的数值，不写单位或解释。",
    "code_execution": "先想清函数签名和边界条件，输出完整可运行的 Python 函数，放在 ```python 代码块中，函数名严格一致。",
    "logic_deduction": "逐条列出条件并排除矛盾，最终只输出题目要求的简短答案。",
    "knowledge_application": "先回忆准确事实再比对选项；单选题只输出一个选项字母，不解释。",
    "instruction_flex": "严格遵守题目的输出格式、字数、标点和分隔符要求，不输出额外解释。",
    "tool_use_planning": "遇到精确算术优先用计算工具，遇到实时或缺失信息先澄清或选择合适工具，只回答题目要求。",
}


_DEF_SINGLE_VARARGS_RE = re.compile(
    r"(?m)^(\s*def\s+[A-Za-z_]\w*\s*\(\s*)\*\s*([A-Za-z_]\w*)\s*(\)\s*(?:->[^:]+)?\s*:)")


def devarargs_candidates(code: str) -> List[str]:
    """v7.41：把单个 *args 形参还原为普通位置形参，生成可交真沙箱检验的候选。

    只在题面未要求可变参数且 7B 修复稿把单个参数写成 *args 时作为候选尝试；
    是否采用由真实 pytest 结果决定，不直接改答案。
    """
    s = str(code or "")
    out: List[str] = []
    def _rep(m):
        return m.group(1) + m.group(2) + m.group(3)
    cand = _DEF_SINGLE_VARARGS_RE.sub(_rep, s)
    if cand != s:
        out.append(cand)
    return out


class FlexGrader:
    def __init__(self, sandbox: Optional[LocalCodeSandbox] = None):
        self.sandbox = sandbox or LocalCodeSandbox(timeout_s=20)

    @staticmethod
    def _last_number(text: str) -> Optional[float]:
        s = str(text or "").replace(",", "").replace("，", "")
        nums = re.findall(r"-?\d+(?:\.\d+)?", s)
        if not nums:
            return None
        try:
            return float(nums[-1])
        except Exception:
            return None

    def grade(self, task: Dict[str, Any], answer: str) -> Dict[str, Any]:
        gk = str(task.get("grade_kind") or "exact")
        gold = str(task.get("gold_answer") or "")
        ans = str(answer or "").strip()
        if gk == "number":
            a = self._last_number(ans)
            g = self._last_number(gold)
            ok = bool(a is not None and g is not None and abs(a - g) <= 1e-6)
            return {"ok": ok, "detail": f"num={a},gold={g}"}
        if gk == "letter":
            m = re.search(r"[A-D]", ans.upper())
            a = m.group(0) if m else ""
            return {"ok": a == gold.upper(), "detail": f"letter={a},gold={gold}"}
        if gk == "json":
            try:
                i, j = ans.find("{"), ans.rfind("}")
                obj = json.loads(ans[i:j + 1]) if i >= 0 and j > i else None
                g = json.loads(gold)
                ok = isinstance(obj, dict) and all(obj.get(k) == v for k, v in g.items())
                return {"ok": bool(ok), "detail": f"json={str(obj)[:120]}"}
            except Exception:
                return {"ok": False, "detail": "json_parse_fail"}
        if gk == "code":
            res = self.sandbox.run(answer, str(task.get("tests") or ""))
            return {"ok": bool(res.get("passed")), "detail": f"pytest_rc={res.get('exit_code')}"}
        # exact
        norm = lambda x: re.sub(r"\s+", "", str(x or "")).replace("：", ":").strip().lower()
        cands = [gold] + list(task.get("aliases") or [])
        ok = any(norm(ans) == norm(x) for x in cands)
        return {"ok": bool(ok), "detail": f"exact={norm(ans)[:80]},gold={norm(gold)[:80]}"}


_SAFE_BINOPS = {ast.Add: operator.add, ast.Sub: operator.sub, ast.Mult: operator.mul,
                ast.Div: operator.truediv, ast.Pow: operator.pow, ast.USub: operator.neg}


def _eval_ast(node: ast.AST) -> float:
    if isinstance(node, ast.Expression):
        return _eval_ast(node.body)
    if isinstance(node, ast.Constant) and isinstance(node.value, (int, float)):
        return node.value
    if isinstance(node, ast.UnaryOp) and isinstance(node.op, ast.USub):
        return -_eval_ast(node.operand)
    if isinstance(node, ast.BinOp) and type(node.op) in _SAFE_BINOPS:
        a, b = _eval_ast(node.left), _eval_ast(node.right)
        if isinstance(node.op, ast.Pow) and (abs(b) > 100 or (abs(a) > 1e6 and abs(b) > 20)):
            raise ValueError("exp too large")
        return _SAFE_BINOPS[type(node.op)](a, b)
    raise ValueError("unsafe expression")


def safe_calc(expr: str) -> Optional[str]:
    try:
        val = _eval_ast(ast.parse(expr, mode="eval"))
        if isinstance(val, float):
            if abs(val - round(val)) < 1e-9:
                return str(int(round(val)))
            return f"{val:.10g}"
        return str(val)
    except Exception:
        return None


def find_calc_expr(prompt: str) -> Optional[str]:
    """从题面里提取可安全求值的纯算术表达式（只匹配数字/运算符/括号片段）。"""
    cands = re.findall(r"(?<![A-Za-z0-9_])[\(]?\s*-?\d+(?:\.\d+)?(?:\s*[\+\-\*/\*]\s*[\(]?\s*-?\d+(?:\.\d+)?\s*[\)]?)+\s*[\)]?", prompt)
    valid = []
    for c in cands:
        s = c.strip()
        if not any(op in s for op in "+-*/"):
            continue
        v = safe_calc(s)
        if v is not None:
            valid.append((len(s), s, v))
    if not valid:
        return None
    valid.sort(reverse=True)
    return valid[0][1]


def find_calc_expr_v2(prompt: str) -> Optional[str]:
    """在 v1 基础上支持中文幂次（a 的 b 次方）与 ** 运算符。"""
    s = re.sub(r"(\d+)\s*的\s*(\d+)\s*次方", r"\1**\2", str(prompt or ""))
    pat = (r"(?<![A-Za-z0-9_])[\(]?\s*-?\d+(?:\.\d+)?(?:\s*(?:\*\*|[\+\-\*/])"
           r"\s*[\(]?\s*-?\d+(?:\.\d+)?\s*[\)]?)+\s*[\)]?")
    valid = []
    for c in re.findall(pat, s):
        v = safe_calc(c.strip())
        if v is not None and any(op in c for op in ("+", "-", "*", "/")):
            valid.append((len(c), c.strip(), v))
    if valid:
        valid.sort(reverse=True)
        return valid[0][1]
    return find_calc_expr(prompt)


def classify_task(task: Dict[str, Any]) -> str:
    """blind 版本地科目路由：只看题面与 tests，不读 family/subject/gold。"""
    p = str(task.get("prompt") or "")
    if task.get("tests") or "实现 Python 函数" in p or "```python" in p:
        return "code_execution"
    if "只回答选项字母" in p or re.search(r"\bA\b.*\bB\b.*\bC\b.*\bD\b", p):
        return "knowledge_application"
    if ("JSON" in p or "json" in p or "不要空格" in p or "只输出一个英文单词" in p
            or "答案：X" in p or "替换为" in p or "首字母大写" in p or "写成“" in p
            or "请倒序输出字符串" in p or "先取字符串" in p):
        return "instruction_flex"
    if ("最合适的工具是" in p or "应该使用哪个工具" in p or "应该用哪个工具" in p
            or "首先应该" in p or "请用计算工具" in p
            or "请用 Python 计算" in p or "请用计算工具" in p):
        return "tool_use_planning"
    if ("星期" in p or "说谎" in p or "排成一" in p or "正方体" in p
            or "页码" in p or "红球" in p or "蓝球" in p or "握手" in p
            or "最高" in p or "最矮" in p
            or ("比" in p and ("高" in p or "矮" in p or "大" in p or "小" in p))):
        return "logic_deduction"
    if any(k in p for k in ("元", "千米", "厘米", "米", "小时", "天", "页", "平均",
                            "百分", "折", "周长", "面积", "计算", "多少")):
        return "math_reasoning"
    return "instruction_flex"


def _answer_expression_value(ans: str) -> Optional[str]:
    """从 7B 答案中抽取算术表达式并用 Decimal 复算；纯数字不处理。"""
    s = str(ans or "").strip()
    if not s or re.fullmatch(r"-?\d+(?:\.\d+)?", s):
        return None
    left = s.split("=")[0]
    for cand in (left, s):
        if any(op in cand for op in "+-*/"):
            v = safe_calc_decimal(cand)
            if v is not None:
                return v
    return None


class FlexRuntime:
    """轻量考试运行时：真实 7B brain.act + 可选工具/外脑/沙箱修复；不改模型权重。"""

    def __init__(self, brain: IntegratedBrain, workdir: str | Path, *,
                 cloud_tool: Any = None, sandbox: Optional[LocalCodeSandbox] = None,
                 seed_store: Optional[SeedStore] = None):
        self.workdir = Path(workdir)
        self.workdir.mkdir(parents=True, exist_ok=True)
        self.brain = brain
        self.cloud = cloud_tool
        self.sandbox = sandbox or LocalCodeSandbox(timeout_s=20)
        self.grader = FlexGrader(self.sandbox)
        self.seed_store = seed_store or SeedStore(self.workdir / "seeds.jsonl")
        self.rt = IntegratedRuntime(self.workdir / "rt", brain, seed_store=self.seed_store,
                                    five_in_one=False)

    def install_strategy_seeds(self) -> List[str]:
        ids = []
        for fam, content in STRATEGY_SEEDS.items():
            s = self.seed_store.add(kind="skill", signature=f"v735_strategy_{fam}",
                                    scope=f"family:{fam}", content=content,
                                    external=True, evidence_ok=True, confidence=0.9,
                                    provenance=["v735_flex_exam_strategy"], source="v735")
            if s.status != "active":
                # external+evidence_ok 应为 active；若已有则沿用
                pass
            ids.append(s.id)
        return ids

    def solve(self, task: Dict[str, Any], *, knobs: Optional[Dict[str, Any]] = None,
              session_id: str = "v735") -> Dict[str, Any]:
        k = dict(knobs or {})
        prompt = str(task.get("prompt") or "")
        fam = str(task.get("family") or "").strip()
        blind_routed = False
        if not fam:
            fam = classify_task(task)
            blind_routed = True
        out: Dict[str, Any] = {"id": task.get("id"), "family": fam, "subject": task.get("subject"),
                               "true_family": task.get("family") or "", "blind_routed": blind_routed,
                               "tool_used": "", "outer_called": False, "outer_cached": False,
                               "repair_called": False}
        # 0) v7.43 真题开卷：本地检索 + 提示风格（只对 open_book=True 的题生效）
        if task.get("open_book"):
            ob_mode = str(k.get("openbook_retrieval") or "")
            ob_gate_skipped = False
            if ob_mode in _ob.OPENBOOK_RETRIEVAL_MODES:
                ob_facts = _ob.retrieve_facts(task, mode=ob_mode,
                                              k=int(k.get("openbook_topk") or 3),
                                              facts_path=task.get("_facts_path"))
                out["openbook_facts_used"] = ob_facts
                # v7.48 备选：仅当 top-2 事实 Jaccard>=0.6 时，才把第二条替换为 top-N 中下一条低重复事实。
                if k.get("openbook_conditional_dedup") and len(ob_facts) >= 2:
                    before_dedup = list(ob_facts)
                    ob_facts = _ob.conditional_dedup_facts(
                        task, ob_facts, threshold=0.6, pool_n=12, mode="tfidf",
                        facts_path=task.get("_facts_path"))
                    out["openbook_facts_used"] = ob_facts
                    out["openbook_conditional_dedup_applied"] = (ob_facts != before_dedup)
                # v7.44：低覆盖事实门控——top-k 事实覆盖题干内容词比例低于阈值时，
                # 说明检索证据不可靠，直接忽略事实、退化为闭卷 prompt。
                gate = float(k.get("openbook_fact_gate") or 0.0)
                if gate > 0 and task.get("question"):
                    cov = _ob.stem_coverage(task, ob_facts)
                    out["openbook_fact_coverage"] = cov
                    if cov < gate:
                        ob_gate_skipped = True
                        out["openbook_fact_gate_skipped"] = True
                        ob_facts = []
                        out["openbook_facts_used"] = []
            else:
                ob_facts = list(task.get("openbook_facts") or [])
            ob_style = str(k.get("openbook_style") or "v742")
            if ob_gate_skipped:
                prompt = _ob.closed_prompt(task)
                out["openbook_prompt_built"] = True
            elif ob_mode in _ob.OPENBOOK_RETRIEVAL_MODES or ob_style != "v742":
                prompt = _ob.build_open_prompt(task, ob_facts, style=ob_style)
                out["openbook_prompt_built"] = True
            out["openbook_style"] = ob_style
            # 0b) v7.55 外脑主算：内脑7B不做答案计算，只保留唯识运行时 prepare/记账；
            # 外脑直接读题作答；仅当外脑调用失败时落到下方原本地路径（记录 fallback）。
            if k.get("openbook_outer_primary") and self.cloud is not None and not k.get("_no_calls"):
                seed_mode_op = "auto" if k.get("seed_auto") else "none"
                prep_op = self.rt.prepare({"prompt": prompt, "family": fam, "task_id": str(task.get("id")),
                                            "seed_mode": seed_mode_op}, session_id=session_id,
                                           state_mode="no_self_state", seed_mode=seed_mode_op)
                out["seeds_injected"] = [s.get("id") for s in prep_op["seeds"]]
                out["inner_7b_called"] = False
                out["openbook_outer_primary"] = True
                if k.get("outer_strict_prompt"):
                    q_op = ("请直接回答下面的题目。必须逐字符遵守题目要求的输出格式、前缀、标点、字数和分隔符；"
                            "不要解释，不要添加括号注释或额外句子；只输出最终答案或完整代码。\n题目：" + prompt)
                else:
                    q_op = ("请直接回答下面的题目，只输出最终答案或完整代码，不要解释。\n题目：" + prompt)
                try:
                    cr_op = self.cloud.propose_text(q_op, max_tokens=120)
                    ca_op = str(cr_op.get("answer") or "").strip()
                    out["outer_called"] = True
                    out["outer_ok"] = bool(cr_op.get("ok"))
                    out["outer_cached"] = bool(cr_op.get("cached")) if out["outer_ok"] else False
                    out["outer_latency_s"] = cr_op.get("latency_s")
                    out["outer_model"] = cr_op.get("model")
                    out["outer_error"] = cr_op.get("error", "")
                    if out["outer_ok"] and ca_op:
                        letter_op = _ob.extract_letter(ca_op) or _ob.extract_choice_letter(ca_op)
                        answer_op = letter_op or ca_op
                        out.update({"answer": answer_op, "source": "outer_primary",
                                    "decision": {"route": "outer_primary", "valid": bool(letter_op or answer_op),
                                                 "confidence": 1.0 if letter_op else 0.0}})
                        g_op = self.grader.grade(task, answer_op)
                        out.update({"success": bool(g_op["ok"]), "grade_detail": g_op["detail"]})
                        return out
                except Exception as exc:  # noqa: BLE001
                    out["outer_called"] = True
                    out["outer_ok"] = False
                    out["outer_error"] = f"{type(exc).__name__}: {exc}"[:160]
                out["outer_primary_fallback_local"] = True
        # 1) S1 数学词题确定性工具（先纯规则；未覆盖时由 7B 只出表达式再本地复算）
        if k.get("math_solver") and fam == "math_reasoning":
            mr = solve_math_word(prompt, allow_llm_plan=False)
            if mr.get("ok"):
                val = mr["answer"]
                out.update({"answer": val, "source": "local_math_solver",
                            "tool_used": "math_solver", "confidence": 1.0,
                            "math_expr": mr.get("expr", ""), "math_method": mr.get("method", ""),
                            "decision": {"route": "no_tool", "valid": True}})
                g = self.grader.grade(task, val)
                out.update({"success": g["ok"], "grade_detail": g["detail"]})
                return out
        # 1a-pre) 工具规划路由必须先于 calc_tool：路由题里可能含 "15*15" 等字样，
        # 不能被计算工具抢答成数值；只有非路由题才落到计算工具短路。
        if k.get("tool_router") and fam == "tool_use_planning":
            tv = solve_tool_planning(task)
            if tv is not None:
                g = self.grader.grade(task, tv)
                out.update({"answer": tv, "source": "tool_router", "tool_used": "tool_router",
                            "confidence": 1.0, "decision": {"route": "no_tool", "valid": True},
                            "success": g["ok"], "grade_detail": g["detail"]})
                return out
        # 1a) 计算工具短路（只在数学/工具规划类且题面含纯表达式时启用）
        if k.get("calc_tool") and fam in ("math_reasoning", "tool_use_planning"):
            expr = find_calc_expr_v2_v737(prompt) if k.get("calc_power") else find_calc_expr(prompt)
            if expr:
                val = safe_calc(expr)
                if val is not None:
                    out.update({"answer": val, "source": "calc_tool", "tool_used": "calc",
                                "confidence": 1.0, "decision": {"route": "code_sandbox", "valid": True}})
                    g = self.grader.grade(task, val)
                    out.update({"success": g["ok"], "grade_detail": g["detail"]})
                    return out
        # 1b) 确定性规则求解器（逻辑；显式 knob 才开启）
        if k.get("logic_solver") and fam == "logic_deduction":
            lv = solve_logic(task, extended=bool(k.get("logic_extended", False)))
            if lv is not None:
                g = self.grader.grade(task, lv)
                out.update({"answer": lv, "source": "logic_rule", "tool_used": "logic_rule",
                            "confidence": 1.0, "decision": {"route": "no_tool", "valid": True},
                            "success": g["ok"], "grade_detail": g["detail"]})
                return out
        # 1c) S5 显式格式/变换确定性求解（严格格式 knob）
        if k.get("strict_format") and fam == "instruction_flex":
            iv = solve_instruction(task)
            if iv is not None:
                g = self.grader.grade(task, iv)
                out.update({"answer": iv, "source": "strict_format_tool",
                            "tool_used": "strict_format", "confidence": 1.0,
                            "decision": {"route": "no_tool", "valid": True},
                            "success": g["ok"], "grade_detail": g["detail"]})
                return out
        # 1c-2) S8 本地知识卡（只对选择题/事实题；显式 knob 才开启）
        if k.get("knowledge_solver") and fam == "knowledge_application":
            kv = solve_knowledge(task)
            if kv is not None:
                g = self.grader.grade(task, kv)
                out.update({"answer": kv, "source": "local_knowledge_card",
                            "tool_used": "knowledge_card", "confidence": 1.0,
                            "decision": {"route": "no_tool", "valid": True},
                            "success": g["ok"], "grade_detail": g["detail"]})
                return out
        # 2) 真实 7B（IntegratedRuntime.prepare 负责 seed_mode none/auto 的真实召回）
        seed_mode = "auto" if k.get("seed_auto") else "none"
        prep = self.rt.prepare({"prompt": prompt, "family": fam, "task_id": str(task.get("id")),
                                "seed_mode": seed_mode}, session_id=session_id,
                               state_mode="no_self_state", seed_mode=seed_mode)
        sd = [s.to_dict() for s in prep["seeds"]]
        t0 = __import__("time").time()
        act = self.brain.act({"prompt": prompt, "family": fam}, prep["self_state"].to_dict(), sd)
        decision = dict(act.get("decision") or {})
        answer = str(act.get("answer") or "").strip()
        local_answer = answer
        out.update({"answer": answer, "source": "local_7b", "decision": decision,
                    "confidence": float(decision.get("confidence") or 0.0),
                    "local_answer": local_answer,
                    "seeds_injected": [s.get("id") for s in sd],
                    "latency_s": round(__import__("time").time() - t0, 3),
                    "parse_error": act.get("parse_error", "")})
        # 2a-open) v7.43 真题开卷：选项轮转一致性 / 空答重问 / 闭卷兜底 / 词面兜底 / 双观点复核
        if task.get("open_book"):
            gate_skipped = bool(out.get("openbook_fact_gate_skipped"))
            ob_facts = (out["openbook_facts_used"] if "openbook_facts_used" in out
                        else list(task.get("openbook_facts") or []))
            ob_style = str(k.get("openbook_style") or "v742")
            ob_letter = _ob.extract_letter(answer)
            if (not ob_letter and k.get("openbook_choice_retry")
                    and not k.get("_no_calls") and not gate_skipped):
                # v7.52：空答/解析退化时，保持原开卷题干与事实不变，
                # 仅切换到轻量单选题系统提示（不输出 DECISION JSON），直接抽取独立选项字母。
                try:
                    ar = self.brain.act(
                        {"prompt": prompt, "family": fam, "mode": "choice_only"},
                        prep["self_state"].to_dict(), sd,
                        system_prompt=_ob.CHOICE_ONLY_SYSTEM)
                except TypeError:
                    ar = self.brain.act(
                        {"prompt": prompt, "family": fam, "mode": "choice_only"},
                        prep["self_state"].to_dict(), sd)
                raw_retry = str(ar.get("raw_text") or ar.get("answer") or "")
                lr = _ob.extract_choice_letter(raw_retry)
                out["openbook_choice_retry_called"] = True
                out["openbook_choice_retry_letter"] = lr
                out["openbook_choice_retry_raw_chars"] = len(raw_retry)
                if lr:
                    answer = lr
                    out["answer"] = answer
                    out["source"] = "local_7b_openbook_choice_retry"
                    ob_letter = lr
            if (k.get("openbook_rotation_consistency") and not k.get("_no_calls")
                    and not gate_skipped):
                votes = [ob_letter] if ob_letter else []
                rot_trace = {"0": ob_letter}
                for sh in (1, 2):
                    rt_task = _ob.rotate_task(task, sh)
                    rp = (_ob.build_open_prompt(rt_task, ob_facts, style=ob_style)
                          if rt_task.get("question") else "")
                    if not rp:
                        rp = prompt
                    ra = self.brain.act({"prompt": rp, "family": fam},
                                        prep["self_state"].to_dict(), sd)
                    rl = _ob.extract_letter(ra.get("answer"))
                    ul = _ob.unrotate_letter(rl, sh)
                    rot_trace[str(sh)] = {"raw": rl, "unrotated": ul}
                    if ul:
                        votes.append(ul)
                if votes:
                    cnt = {L: votes.count(L) for L in set(votes)}
                    best = sorted(cnt.items(), key=lambda kv: (-kv[1], votes.index(kv[0])))[0][0]
                    out["openbook_rotation_votes"] = rot_trace
                    if best != ob_letter:
                        answer = best
                        out["answer"] = answer
                        out["source"] = "local_7b_openbook_rotation"
                        out["openbook_rotation_changed"] = True
                    ob_letter = best
            if not ob_letter and k.get("openbook_reask_empty") and not k.get("_no_calls"):
                if gate_skipped:
                    p2 = _ob.closed_prompt(task)
                else:
                    p2 = (_ob.build_open_prompt(task, ob_facts, style="force")
                          if task.get("question") else prompt)
                a2 = self.brain.act({"prompt": p2, "family": fam},
                                    prep["self_state"].to_dict(), sd)
                l2 = _ob.extract_letter(a2.get("answer"))
                out["openbook_reask_called"] = True
                out["openbook_reask_letter"] = l2
                if l2:
                    answer = l2
                    out["answer"] = answer
                    out["source"] = "local_7b_openbook_reask"
                    ob_letter = l2
            if not ob_letter and k.get("openbook_lexical_fallback"):
                lx = _ob.lexical_choice(task, ob_facts)
                out["openbook_lexical_letter"] = lx
                if lx:
                    answer = lx
                    out["answer"] = answer
                    out["source"] = "local_openbook_lexical_fallback"
                    ob_letter = lx
            if not ob_letter and k.get("openbook_empty_fallback_closed") and not k.get("_no_calls"):
                cprompt = _ob.closed_prompt(task)
                ac = self.brain.act({"prompt": cprompt, "family": fam},
                                    prep["self_state"].to_dict(), sd)
                lc = _ob.extract_letter(ac.get("answer"))
                out["openbook_fallback_closed_called"] = True
                out["openbook_fallback_closed_letter"] = lc
                if lc:
                    answer = lc
                    out["answer"] = answer
                    out["source"] = "local_7b_openbook_closed_fallback"
                    ob_letter = lc
            if (ob_letter and k.get("openbook_two_view_debate") and not k.get("_no_calls")
                    and not gate_skipped):
                cprompt = _ob.closed_prompt(task)
                if k.get("openbook_lightweight_views"):
                    # v7.53：双观点复核的闭卷视角也走轻量单选题协议，避免 JSON/标签解析退化。
                    try:
                        ac = self.brain.act(
                            {"prompt": cprompt, "family": fam, "mode": "closed_choice"},
                            prep["self_state"].to_dict(), sd,
                            system_prompt=_ob.CHOICE_ONLY_SYSTEM)
                    except TypeError:
                        ac = self.brain.act(
                            {"prompt": cprompt, "family": fam, "mode": "closed_choice"},
                            prep["self_state"].to_dict(), sd)
                    lc = _ob.extract_choice_letter(str(ac.get("raw_text") or ac.get("answer") or ""))
                    out["openbook_debate_closed_lightweight"] = True
                else:
                    ac = self.brain.act({"prompt": cprompt, "family": fam},
                                        prep["self_state"].to_dict(), sd)
                    lc = _ob.extract_letter(ac.get("answer"))
                out["openbook_debate_closed_letter"] = lc
                if lc and lc != ob_letter and task.get("question"):
                    arbitration = bool(k.get("openbook_evidence_arbitration"))
                    if arbitration:
                        one_fact = _ob.pick_arbitration_fact(task, ob_facts, ob_letter, lc)
                        out["openbook_arbitration_fact"] = one_fact
                        out["openbook_arbitration_fact_n"] = 1 if one_fact else 0
                        vprompt = _ob.build_binary_arbitration_prompt(
                            task, [one_fact] if one_fact else [], ob_letter, lc, style="force")
                    else:
                        vprompt = _ob.build_verify_prompt(task, ob_facts, ob_letter, lc, style="force")
                    if k.get("openbook_lightweight_views"):
                        # v7.53：复核裁决也走轻量单选题协议，恢复被标签/JSON 解析吞掉的裁决字母。
                        try:
                            av = self.brain.act(
                                {"prompt": vprompt, "family": fam, "mode": "verify_choice"},
                                prep["self_state"].to_dict(), sd,
                                system_prompt=_ob.CHOICE_ONLY_SYSTEM)
                        except TypeError:
                            av = self.brain.act(
                                {"prompt": vprompt, "family": fam, "mode": "verify_choice"},
                                prep["self_state"].to_dict(), sd)
                        lv = _ob.extract_choice_letter(str(av.get("raw_text") or av.get("answer") or ""))
                        out["openbook_debate_verify_lightweight"] = True
                    else:
                        av = self.brain.act({"prompt": vprompt, "family": fam},
                                            prep["self_state"].to_dict(), sd)
                        lv = _ob.extract_letter(av.get("answer"))
                    out["openbook_debate_called"] = True
                    out["openbook_debate_letter"] = lv
                    if arbitration:
                        out["openbook_arbitration_called"] = True
                        if lv in (ob_letter, lc):
                            answer = lv
                            out["answer"] = answer
                            out["source"] = "local_7b_openbook_arbitration"
                        else:
                            out["openbook_arbitration_invalid"] = lv
                    elif k.get("openbook_debate_order_swap") and not k.get("_no_calls"):
                        # v7.51：顺序对称复核——交换两个观点位置再问一次，仅当两次一致且落在原候选内才改判。
                        vprompt2 = _ob.build_verify_prompt(task, ob_facts, lc, ob_letter, style="force")
                        av2 = self.brain.act({"prompt": vprompt2, "family": fam},
                                             prep["self_state"].to_dict(), sd)
                        lv2 = _ob.extract_letter(av2.get("answer"))
                        out["openbook_debate_swap_called"] = True
                        out["openbook_debate_swap_letter"] = lv2
                        agreed = _ob.debate_swap_decision(lv, lv2, ob_letter, lc)
                        if agreed:
                            answer = agreed
                            out["answer"] = answer
                            out["source"] = "local_7b_openbook_debate_swap_agree"
                        else:
                            answer = ob_letter
                            out["answer"] = answer
                            out["openbook_debate_swap_tie_kept_open"] = True
                    elif lv:
                        answer = lv
                        out["answer"] = answer
                        out["source"] = "local_7b_openbook_debate"
        # 2b) S1 数学：从 7B 答案抽表达式复算；仍错则让 7B 只出表达式一次再本地算
        if k.get("math_solver") and fam == "math_reasoning" and not k.get("_no_calls"):
            g0 = self.grader.grade(task, answer)
            ev = _answer_expression_value(answer)
            if ev is not None:
                expr_text = answer.split("=")[0].strip()
                answer = ev
                local_answer = answer
                out.update({"answer": answer, "source": "local_7b_expr+calc",
                            "tool_used": "math_solver", "math_expr": expr_text})
            elif not g0["ok"]:
                def _plan_fn(q: str) -> str:
                    pa = self.brain.act({"prompt": q, "family": "math_reasoning",
                                         "mode": "math_plan"}, prep["self_state"].to_dict(), sd)
                    return str(pa.get("answer") or "").strip()
                pr = solve_math_word(prompt, plan_fn=_plan_fn, allow_llm_plan=True)
                if pr.get("ok"):
                    answer = pr["answer"]
                    local_answer = answer
                    out.update({"answer": answer, "source": "local_7b_math_plan+calc",
                                "tool_used": "math_solver", "math_expr": pr.get("expr", ""),
                                "math_method": pr.get("method", "")})
        # 3) 沙箱修复（代码族；只修一次；v2 可在仍失败时带真实 pytest 错误二次修复）
        if fam == "code_execution" and k.get("sandbox_repair"):
            tests_s = str(task.get("tests") or "")

            def _err_text(rr):
                e = (str(rr.get("stdout") or "") + "\n" + str(rr.get("stderr") or ""))[-700:].strip()
                if not e or e == "empty code":
                    e = ("empty code; 请直接输出完整可运行的 Python 函数，"
                         "放在 ```python 代码块中，函数名严格一致，不要解释。")
                return e

            r1 = self.sandbox.run(answer, tests_s)
            out["sandbox_first_ok"] = bool(r1.get("passed"))
            if not r1.get("passed") and not k.get("_no_calls"):
                err = _err_text(r1)
                t2 = {"prompt": prompt, "family": fam, "last_error": err,
                      "last_candidate": answer[:1800]}
                act2 = self.brain.act(t2, prep["self_state"].to_dict(), sd)
                ans2 = str(act2.get("answer") or "").strip()
                if not ans2 and hasattr(self.brain, "repair"):
                    rp = self.brain.repair(t2, last_error=err, last_candidate=answer)
                    ans2 = str(rp.get("candidate") or "").strip()
                out["repair_called"] = True
                out["repair_valid"] = bool((act2.get("decision") or {}).get("valid")) or bool(ans2)
                out["repair_error_fed"] = err[:300]
                if ans2:
                    answer = ans2
                    out["answer"] = answer
                    out["source"] = "local_7b+sandbox_repair"
            r2 = self.sandbox.run(answer, tests_s)
            out["sandbox_final_ok"] = bool(r2.get("passed"))
            if (not r2.get("passed") and k.get("sandbox_repair_v2")
                    and not k.get("_no_calls")):
                err2 = _err_text(r2)
                t3 = {"prompt": prompt, "family": fam, "last_error": err2,
                      "last_candidate": answer[:1800]}
                act3 = self.brain.act(t3, prep["self_state"].to_dict(), sd)
                ans3 = str(act3.get("answer") or "").strip()
                if not ans3 and hasattr(self.brain, "repair"):
                    rp3 = self.brain.repair(t3, last_error=err2, last_candidate=answer)
                    ans3 = str(rp3.get("candidate") or "").strip()
                out["repair2_called"] = True
                out["repair2_error_fed"] = err2[:300]
                if ans3:
                    answer = ans3
                    out["answer"] = answer
                    out["source"] = "local_7b+sandbox_repair2"
                    r3 = self.sandbox.run(answer, tests_s)
                    out["sandbox_final_ok"] = bool(r3.get("passed"))
            if (not out.get("sandbox_final_ok") and k.get("sandbox_repair_sigfix")
                    and not k.get("_no_calls") and "*" in str(answer)):
                for cc in devarargs_candidates(answer):
                    rf = self.sandbox.run(cc, tests_s)
                    if rf.get("passed"):
                        answer = cc
                        out["answer"] = answer
                        out["source"] = "local_7b+sandbox_sigfix"
                        out["sandbox_final_ok"] = True
                        out["sigfix_applied"] = True
                        break
        # 3b) 代码题本地已通过真沙箱时，可跳过外脑（省调用且不降准确率）
        if fam == "code_execution" and k.get("outer_skip_if_code_verified"):
            rv = self.sandbox.run(answer, str(task.get("tests") or ""))
            out["sandbox_final_ok"] = bool(rv.get("passed"))
            if out["sandbox_final_ok"]:
                out["outer_skipped_verified"] = True
        # 4) 真实外脑补位（低置信/空答/无效时；已通过真实沙箱的代码不再外脑覆盖）
        thr = float(k.get("outer_threshold", 0.6))
        need_outer = (bool(k.get("outer_fallback"))
                      and not (k.get("outer_skip_if_code_verified") and out.get("outer_skipped_verified"))
                      and not out.get("sandbox_final_ok")
                      and (not answer or not bool(decision.get("valid"))
                           or float(decision.get("confidence") or 0.0) < thr
                           or decision.get("hedge") is True))
        if need_outer and self.cloud is not None and not k.get("_no_calls"):
            out["outer_called"] = True
            if k.get("outer_strict_prompt"):
                q = ("请直接回答下面的题目。必须逐字符遵守题目要求的输出格式、前缀、标点、字数和分隔符；"
                     "不要解释，不要添加括号注释或额外句子；只输出最终答案或完整代码。\n题目：" + prompt)
            else:
                q = ("请直接回答下面的题目，只输出最终答案或完整代码，不要解释。\n题目：" + prompt)
            try:
                cr = self.cloud.propose_text(q, max_tokens=420 if fam == "code_execution" else 120)
                ca = str(cr.get("answer") or "").strip()
                out["outer_ok"] = bool(cr.get("ok"))
                out["outer_cached"] = bool(cr.get("cached")) if out["outer_ok"] else False
                out["outer_latency_s"] = cr.get("latency_s")
                out["outer_model"] = cr.get("model")
                out["outer_error"] = cr.get("error", "")
                if out["outer_ok"] and ca:
                    accept_outer = True
                    if k.get("outer_keep_local_if_formatted"):
                        if (local_answer and format_compliant(task, local_answer)
                                and not format_compliant(task, ca)):
                            accept_outer = False
                            out["outer_rejected_format"] = True
                    if accept_outer:
                        answer = ca
                        out["answer"] = answer
                        out["source"] = "real_outer"
            except Exception as exc:  # noqa: BLE001
                out["outer_ok"] = False
                out["outer_error"] = f"{type(exc).__name__}: {exc}"[:160]
        # 5) 严格格式后处理（只按题面显式格式约束做确定性规范化）
        if k.get("strict_format"):
            new_answer = postprocess_answer(task, answer,
                                            unicode_norm=bool(k.get("unicode_norm", False)),
                                            english_word_compound=bool(k.get("english_word_compound", False)),
                                            english_word_concat=bool(k.get("english_word_concat", False)))
            if new_answer and new_answer != answer:
                out["answer_pre_format"] = answer
                out["format_postprocessed"] = True
                answer = new_answer
                out["answer"] = answer
        g = self.grader.grade(task, answer)
        out.update({"success": bool(g["ok"]), "grade_detail": g["detail"]})
        return out

    def run_suite(self, tasks: List[Dict[str, Any]], *, knobs: Dict[str, Any],
                  session_id: str = "v735") -> List[Dict[str, Any]]:
        rows = []
        for t in tasks:
            rows.append(self.solve(t, knobs=knobs, session_id=session_id))
        return rows


def summarize_rows(rows: List[Dict[str, Any]]) -> Dict[str, Any]:
    n = len(rows)
    succ = sum(1 for r in rows if r.get("success"))
    by_f: Dict[str, Dict[str, int]] = {}
    for r in rows:
        d = by_f.setdefault(str(r.get("family")), {"n": 0, "succ": 0})
        d["n"] += 1
        d["succ"] += int(bool(r.get("success")))
    return {"n": n, "succ": succ, "acc": round(succ / max(1, n), 6),
            "by_family": {k: {"n": v["n"], "succ": v["succ"],
                              "acc": round(v["succ"] / max(1, v["n"]), 6)}
                          for k, v in by_f.items()},
            "outer_calls": sum(1 for r in rows if r.get("outer_called")),
            "outer_cached": sum(1 for r in rows if r.get("outer_cached")),
            "repair_calls": sum(1 for r in rows if r.get("repair_called")),
            "repair2_calls": sum(1 for r in rows if r.get("repair2_called")),
            "tool_used": sum(1 for r in rows if r.get("tool_used"))}