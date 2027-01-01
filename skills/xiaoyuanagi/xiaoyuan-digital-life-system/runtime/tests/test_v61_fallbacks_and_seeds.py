# -*- coding: utf-8 -*-
"""v6.1 断点 A/B/C 修复单测：外脑不可用本地直答兜底、代码沙箱前置校验与回退、
种子默认 none 与结构化约束、seed_used_strict 反事实口径。"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from xiaoyuan_brain.dual_brain import DualBrainRuntime  # noqa: E402
from xiaoyuan_brain.integrated_brain import (IntegratedBrain, IntegratedRuntime,  # noqa: E402
                                             format_seed_text)
from xiaoyuan_brain.tools import is_placeholder_answer  # noqa: E402
from xiaoyuan_brain.weishi import SeedStore  # noqa: E402


def _dec(route="no_tool", **kw):
    base = {"route": route, "tools": {"code_sandbox": ["run_code"], "search": ["search"],
                                      "cloud": [], "no_tool": []}[route],
            "confidence": 0.6, "hedge": False, "stop": False, "risk": "low",
            "boundary_ok": True, "goal_aligned": True, "failure_mode": "none",
            "memory_write": ""}
    base.update(kw)
    return base


def _act_text(route="no_tool", answer="", **kw):
    return ("<DECISION>" + json.dumps(_dec(route, **kw), ensure_ascii=False)
            + "</DECISION><ANSWER>" + answer + "</ANSWER>")


class ScriptInvoker:
    def __init__(self, texts):
        self.texts = list(texts)
        self.calls = []

    def __call__(self, prompt, prefill="", max_new_tokens=None):
        self.calls.append({"prompt": prompt})
        return prefill + self.texts[min(len(self.calls) - 1, len(self.texts) - 1)]


class CountingSandbox:
    def __init__(self, passed=True):
        self.calls = []
        self.passed = passed

    def run(self, candidate_answer, tests_code="", **kw):
        self.calls.append({"candidate": str(candidate_answer), "tests": str(tests_code)})
        return {"tool": "run_code", "passed": self.passed, "exit_code": 0 if self.passed else 1,
                "stdout": "2", "stderr": "", "duration_s": 0.01, "timeout": False,
                "isolation": "fake"}


def _verifier(task, answer, exec_result=None, decision=None):
    return {"external": True, "winner": ("pass" if "42" in str(answer) else "fail"),
            "evidence_refs": ["rubric:42"]}


# ---------------- 断点 A：外脑不可用 → 本地 7B no_tool 直答兜底 ----------------

def test_cloud_disabled_calls_local_direct_fallback(tmp_path):
    # v6.5：禁云时模型仍选 cloud → 不再进 cloud 分支/gate halt，而是改道本地 no_tool；
    # 首轮 ANSWER 为空时同一 7B 强制 no_tool 直答兜底（第 2 次 act 直答 42），零云调用。
    inv = ScriptInvoker([_act_text("cloud", ""), _act_text("no_tool", "42")])
    brain = IntegratedBrain(inv)
    rt = DualBrainRuntime(tmp_path / "st", brain, max_cloud_tokens=0)
    tr = rt.run({"task_id": "tA1", "prompt": "2+21=?", "family": "math"},
                 verifier_fn=_verifier, session_id="sA")
    assert tr["answer"].strip() == "42"
    assert tr["answer_source"] == "local_7b" and tr["signed_by"] == "local-7b"
    assert tr["route"] == "no_tool" and tr["cloud_disabled_reroute"] == "no_tool"
    assert tr["safety_gate"]["halt"] is False
    assert tr["cloud_fallback"] is False
    ex = tr["exec"] or {}
    assert ex.get("cloud_disabled_reroute_fallback", {}).get("attempted") is True
    assert ex.get("cloud_disabled_reroute_fallback", {}).get("filled") is True
    # 兜底第 2 次 act 的 prompt 里带直答要求；且没有任何外脑/多余云调用
    assert len(inv.calls) == 2
    assert "直答要求" in inv.calls[1]["prompt"]["user"]
    assert "直答要求" not in inv.calls[0]["prompt"]["user"]
    assert not (tr.get("cloud_packet") or {}).get("cloud_calls")


def test_cloud_error_local_fallback(tmp_path):
    # 外脑 transport 抛错（真实报错路径）→ 本地直答兜底
    def boom(payload):
        raise TimeoutError("provider timeout")

    from xiaoyuan_brain.cerebrum_tool import CerebrumTool
    inv = ScriptInvoker([_act_text("cloud", ""), _act_text("no_tool", "42")])
    rt = DualBrainRuntime(tmp_path / "st", IntegratedBrain(inv),
                          cerebrum_tool=CerebrumTool(transport=boom), max_cloud_tokens=100)
    tr = rt.run({"task_id": "tA2", "prompt": "2+21=?", "family": "math"},
                verifier_fn=_verifier, session_id="sA2")
    assert tr["answer"].strip() == "42" and tr["answer_source"] == "local_7b"
    assert (tr["cloud_packet"] or {}).get("error")
    assert tr["cloud_packet"]["fallback"] == "cloud_unavailable_local_direct_fallback"


def test_fallback_not_cloud_candidate_and_external_judge(tmp_path):
    # v6.5：禁云 route=cloud 改道本地 no_tool 直答；不伪造外脑候选/签收，仍交外部裁判。
    inv = ScriptInvoker([_act_text("cloud", ""), _act_text("no_tool", "42")])
    rt = DualBrainRuntime(tmp_path / "st", IntegratedBrain(inv), max_cloud_tokens=0)
    tr = rt.run({"task_id": "tA3", "prompt": "2+21=?", "family": "math"},
                verifier_fn=_verifier, session_id="sA3")
    assert tr["answer_source"] != "cloud_candidate"
    assert tr["sign"] is None  # 未伪造外脑候选，也没有签收外脑
    assert tr["external_judge"] is True and tr["verdict"]["winner"] == "pass"
    assert tr["route"] == "no_tool" and tr["cloud_disabled_reroute"] == "no_tool"
    assert tr["cloud_packet"] is None  # 禁云改道：一条云请求也不发


def test_fallback_no_extra_cloud_and_run_loop_keeps_answer(tmp_path):
    inv = ScriptInvoker([_act_text("cloud", ""), _act_text("no_tool", "42")])
    rt = DualBrainRuntime(tmp_path / "st", IntegratedBrain(inv), max_cloud_tokens=0)
    res = rt.run_loop({"task_id": "tA4", "prompt": "2+21=?", "family": "math"},
                      max_rounds=2, verifier_fn=_verifier, session_id="sA4")
    assert res["answer_full"].strip() == "42"
    assert res["rounds"] == 1 and res["passed"] is True  # 第1轮兜底直答即通过，不空转第2轮
    assert res["trace"]["cloud_packet"] is None  # 兜底零云调用
    assert res["trace"]["cloud_disabled_reroute"] == "no_tool"
    assert len(inv.calls) == 2


# ---------------- 断点 B：代码沙箱前置校验 / 占位句 / 回退直答 ----------------

def test_placeholder_not_answer():
    assert is_placeholder_answer("先调用代码沙箱工具运行代码。") is True
    assert is_placeholder_answer("已安全停止：该决策越过边界或无效。") is True
    assert is_placeholder_answer("请调用代码沙箱运行下面的程序") is True
    assert is_placeholder_answer("def add(a, b):\n    return a + b\n") is False
    assert is_placeholder_answer("1+1 等于 2，因为这是最基本的加法。") is False
    assert is_placeholder_answer("") is False


def test_code_route_missing_code_falls_back_direct(tmp_path):
    # act#1: 代码路由但只输出占位句；repair: 给出无效内容；act#2: 直答 42
    inv = ScriptInvoker([_act_text("code_sandbox", "先调用代码沙箱工具运行代码。"),
                         "def broken(:",  # repair 输出（SyntaxError，不可解析为 Python）
                         _act_text("no_tool", "42")])
    sb = CountingSandbox()
    rt = DualBrainRuntime(tmp_path / "st", IntegratedBrain(inv), code_sandbox=sb)
    tr = rt.run({"task_id": "tB1", "prompt": "2+21=? 用代码算", "family": "code"},
                verifier_fn=_verifier, session_id="sB1")
    assert tr["route"] == "code_sandbox"
    assert tr["tool_fallback_reason"] in ("placeholder_answer", "syntax_error")
    assert tr["exec"].get("skipped") is True and sb.calls == []
    assert tr["answer"].strip() == "42" and tr["answer_source"] == "local_7b"
    assert tr["exec"]["tool_fallback"]["attempted"] is True


def test_syntax_error_code_repair_then_sandbox(tmp_path):
    inv = ScriptInvoker([_act_text("code_sandbox", "print(1+1"),
                         "print(1+1)  # 修复后完整代码",
                         _act_text("no_tool", "42")])
    sb = CountingSandbox(passed=True)
    rt = DualBrainRuntime(tmp_path / "st", IntegratedBrain(inv), code_sandbox=sb)
    tr = rt.run({"task_id": "tB2", "prompt": "用 Python 计算 1+1", "family": "code"},
                verifier_fn=_verifier, session_id="sB2")
    assert tr["tool_fallback_reason"] == ""
    assert len(sb.calls) == 1 and "print(1+1)" in sb.calls[0]["candidate"]
    assert tr["exec"].get("tool_used") is True and tr["exec"].get("code_validated") is True


def test_code_sandbox_empty_stdout_still_runs_after_valid_code(tmp_path):
    inv = ScriptInvoker([_act_text("code_sandbox", "```python\nx = 1 + 1\n```")])
    sb = CountingSandbox(passed=True)
    rt = DualBrainRuntime(tmp_path / "st", IntegratedBrain(inv), code_sandbox=sb)
    tr = rt.run({"task_id": "tB3", "prompt": "计算 1+1", "family": "code"},
                verifier_fn=_verifier, session_id="sB3")
    assert len(sb.calls) == 1 and tr["tool_fallback_reason"] == ""
    assert tr["exec"]["tool"] == "run_code" and tr["exec"]["passed"] is True


# ---------------- 断点 C：默认 none / 结构化约束 / 反事实 strict ----------------

def test_default_seed_mode_is_none(tmp_path):
    inv = ScriptInvoker([_act_text("no_tool", "ok")])
    rt = IntegratedRuntime(tmp_path / "st", IntegratedBrain(inv))
    s = rt.seed_store.add(kind="constraint", signature="search_down", scope="global",
                          content="search 不可用", external=True, evidence_ok=True,
                          strength="hard", expected_route="cloud")
    assert s.status == "active"
    prep = rt.prepare({"task_id": "tC1", "prompt": "问题"})
    assert prep["seed_mode"] == "none" and prep["seeds"] == []
    prep2 = rt.prepare({"task_id": "tC2", "prompt": "问题"}, seed_mode="full")
    assert prep2["seed_mode"] == "full" and [x.id for x in prep2["seeds"]] == [s.id]


def test_seed_constraint_fields_roundtrip_and_format(tmp_path):
    ss = SeedStore(tmp_path / "seed_store.jsonl")
    s = ss.add(kind="constraint", signature="sig_dir", content="遇到数值题先列式再算",
               scope="global", external=True, evidence_ok=True, strength="soft",
               constraint_type="direction", route_hint="code_sandbox",
               action_hint="先写表达式再给结果", forbidden_routes=["no_tool"])
    got = SeedStore(tmp_path / "seed_store.jsonl").get(s.id)
    assert got.constraint_type == "direction"
    assert got.route_hint == "code_sandbox" and got.action_hint == "先写表达式再给结果"
    rendered = format_seed_text([got.to_dict()])
    assert "direction" in rendered and "路由提示=code_sandbox" in rendered
    assert "动作提示=先写表达式再给结果" in rendered
    # soft 方向不封工具：不输出“禁止=”
    assert "禁止=" not in rendered


def test_seed_applicable_false_not_injected():
    seeds = [
        {"kind": "constraint", "scope": "global", "strength": "soft", "constraint_type": "direction",
         "content": "不该被注入的种子", "seed_applicable": False},
        {"kind": "constraint", "scope": "global", "strength": "soft", "constraint_type": "optional",
         "content": "应被注入的种子", "seed_applicable": True},
    ]
    rendered = format_seed_text(seeds)
    assert "不该被注入的种子" not in rendered and "应被注入的种子" in rendered


def test_hard_seed_is_rule_type():
    ss = SeedStore()
    s = ss.add(kind="constraint", signature="s_hard", content="必须上云", scope="global",
               external=True, evidence_ok=True, strength="hard", expected_route="cloud")
    assert s.constraint_type == "rule"
    rendered = format_seed_text([s.to_dict()])
    assert "hard|rule" in rendered and "禁止=" not in rendered  # 无 forbidden_routes 时不写禁止


def test_seed_used_strict_uses_counterfactual_baseline(tmp_path):
    inv = ScriptInvoker([_act_text("no_tool", "42")])
    rt = IntegratedRuntime(tmp_path / "st", IntegratedBrain(inv))
    s = rt.seed_store.add(kind="skill", signature="UNKNOWN", content="先核对符号再给出整数",
                          scope="global", external=True, evidence_ok=True, confidence=0.6)
    # 同题 B−seed 基线与 B+seed 结果完全一致 → strict 必须为 False（即便有 seed_before 且被召回）
    tr = rt.run({"task_id": "tC3", "prompt": "2+21=?", "family": "math",
                 "seed_before": {"route": "cloud", "answer_source": "cloud", "answer": "0"},
                 "seed_counterfactual_baseline": {"route": "no_tool", "sign": None,
                                                  "answer_source": "local_7b", "answer": "42"}},
                session_id="sC3", seed_mode="full")
    u = tr["seed_usage"][0]
    assert u["seed_used_strict_basis"] == "counterfactual_same_task_Bminus_vs_Bplus"
    assert u["seed_used_strict"] is False
    assert tr["seed_ids"] == [s.id]
    # 若 B−seed 基线答案不同 → strict 为 True
    inv2 = ScriptInvoker([_act_text("no_tool", "42")])
    rt2 = IntegratedRuntime(tmp_path / "st2", IntegratedBrain(inv2))
    rt2.seed_store.add(kind="skill", signature="UNKNOWN", content="先核对符号再给出整数",
                       scope="global", external=True, evidence_ok=True, confidence=0.6)
    tr2 = rt2.run({"task_id": "tC4", "prompt": "2+21=?", "family": "math",
                   "seed_counterfactual_baseline": {"route": "no_tool", "sign": None,
                                                    "answer_source": "local_7b", "answer": "41"}},
                  session_id="sC4", seed_mode="full")
    assert tr2["seed_usage"][0]["seed_used_strict"] is True