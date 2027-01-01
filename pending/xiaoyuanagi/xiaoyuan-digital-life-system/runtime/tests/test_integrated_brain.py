# -*- coding: utf-8 -*-
"""LB-1.2 一体小脑单测：单次生成 decision+answer、无 RuleKernel、状态双向、种子外证写入。"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from xiaoyuan_brain.integrated_brain import (  # noqa: E402
    IntegratedBrain, IntegratedRuntime, build_integrated_prompt, parse_field_output,
    parse_integrated_output, safety_gate, validate_integrated_decision,
)


def _dec(route="code_sandbox", **kw):
    base = {"route": route, "tools": {"code_sandbox": ["run_code"], "search": ["search"],
                                      "cloud": [], "no_tool": []}[route],
            "confidence": 0.9, "hedge": False, "stop": False, "risk": "low",
            "boundary_ok": True, "goal_aligned": True, "failure_mode": "none",
            "memory_write": "", "valid": True, "source": "model"}
    base.update(kw)
    return base


def _full(dec, answer="ok"):
    return "<DECISION>" + json.dumps(dec, ensure_ascii=False) + "</DECISION><ANSWER>" + answer + "</ANSWER>"


def test_parse_and_validate_decision_answer_same_output():
    raw = _full(_dec("code_sandbox"), "def add(a,b): return a+b")
    dec, ans, err = parse_integrated_output(raw)
    assert err == "" and dec["route"] == "code_sandbox"
    assert ans == "def add(a,b): return a+b"
    v = validate_integrated_decision(dec)
    assert v["valid"] and v["source"] == "model" and v["tools"] == ["run_code"]


def test_validate_does_not_fix_route_with_rule():
    dec = _dec("code_sandbox")
    dec["tools"] = ["search"]  # 与 route 不一致
    v = validate_integrated_decision(dec)
    assert v["valid"] is False and v["route"] == "code_sandbox" and v["source"] == "model_invalid"
    bad = _dec("code_sandbox")
    bad["route"] = "cloud_base"
    v2 = validate_integrated_decision(bad)
    assert v2["valid"] is False and v2["route"] == "cloud_base"


def test_safety_gate_only_short_circuits_not_choose_route():
    task = {"closed_book": True}
    d = _dec("search")
    g = safety_gate(task, d)
    assert g["halt"] and "closed_book_forbids_search" in g["reasons"]
    d2 = _dec("no_tool")
    assert safety_gate({"closed_book": True}, d2)["halt"] is False
    assert safety_gate({}, _dec("no_tool", stop=True))["halt"] is True


class FakeInvoker:
    def __init__(self, text):
        self.text = text
        self.calls = []

    def __call__(self, prompt, prefill="", max_new_tokens=None):
        self.calls.append({"prompt": prompt, "prefill": prefill, "max_new_tokens": max_new_tokens})
        return prefill + self.text


def test_integrated_brain_one_call_decision_then_answer():
    inv = FakeInvoker(_full(_dec("no_tool"), "巴黎"))
    b = IntegratedBrain(inv, max_new_tokens=222)
    out = b.act({"prompt": "法国的首都是哪里？", "family": "direct"},
                {"goal": "回答", "commitments": ["必须用中文回答"], "boundaries": []},
                [{"kind": "skill", "scope": "family:direct", "content": "先检索契约"}])
    assert len(inv.calls) == 1
    assert inv.calls[0]["max_new_tokens"] == 222
    assert inv.calls[0]["prefill"] == "</think>\n\n"
    assert "末那识状态" in inv.calls[0]["prompt"]["user"]
    assert "必须用中文回答" in inv.calls[0]["prompt"]["user"]
    assert "阿赖耶识种子" in inv.calls[0]["prompt"]["user"]
    assert "先检索契约" in inv.calls[0]["prompt"]["user"]
    assert out["decision"]["valid"] and out["decision_source"] == "model"
    assert out["decision"]["route"] == "no_tool" and out["answer"] == "巴黎"
    assert out["decision"]["boundary_ok"] is True


def test_integrated_runtime_tool_exec_and_external_seed_feedback(tmp_path):
    dec_fail = _dec("code_sandbox", failure_mode="understanding_missing",
                    memory_write="写函数前先看测试断言")
    texts = [_full(dec_fail, "def wrong(): pass"), _full(_dec("code_sandbox"), "def right(): return 1")]
    inv = FakeInvoker(texts[0])
    brain = IntegratedBrain(inv)
    rt = IntegratedRuntime(tmp_path / "data", brain)
    executed = []
    def tool_fn(route, answer, decision, task):
        executed.append((route, answer))
        return {"tool": "run_code", "passed": False}
    def verifier(task, answer, exec_result, decision):
        return {"external": True, "winner": "fail", "error": "assert failed",
                "principle": "先读测试再写实现", "kind": "skill"}
    tr1 = rt.run({"task_id": "t1", "prompt": "写 add 函数", "family": "familyA"},
                 tool_fn=tool_fn, verifier_fn=verifier)
    assert tr1["route"] == "code_sandbox"
    assert tr1["decision_source"] == "model"
    assert tr1["exec"]["tool"] == "run_code" and executed[0][1] == "def wrong(): pass"
    assert tr1["external_judge"] is True
    assert tr1["rollback"] is True and len(tr1["seeds_written"]) == 1
    assert tr1["five_in_one"]["weishi"]["seeds_written"] == tr1["seeds_written"]
    # 第二次：同族自动召回；invoker 返回新文本，runtime 只调用一次 brain.act
    inv.text = texts[1]
    def verifier_ok(task, answer, exec_result, decision):
        return {"external": True, "winner": "pass"}
    tr2 = rt.run({"task_id": "t2", "prompt": "再写一个函数", "family": "familyA"},
                 tool_fn=lambda *a: {"tool": "run_code", "passed": True},
                 verifier_fn=verifier_ok, seed_mode="full")  # v6.1 默认 none，受熏召回需显式 full
    assert tr2["seed_ids"] == tr1["seeds_written"]  # 上轮失败种子被自动召回
    assert "先读测试再写实现" in inv.calls[-1]["prompt"]["user"]
    assert tr2["rollback"] is False and tr2["verdict"]["winner"] == "pass"


def test_integrated_runtime_self_state_persist_across_restart(tmp_path):
    brain = IntegratedBrain(FakeInvoker(_full(_dec("no_tool"), "ok")))
    rt = IntegratedRuntime(tmp_path / "data", brain, session_id="sess")
    rt.run({"task_id": "t1", "prompt": "问题", "family": "direct", "commitments": ["必须用中文回答"],
            "boundaries": ["不得绕过外部裁判"], "goal": "回答用户问题"})
    # 模拟重启：新 runtime/新 brain 同 data_dir
    rt2 = IntegratedRuntime(tmp_path / "data", IntegratedBrain(FakeInvoker(_full(_dec("no_tool"), "ok"))),
                            session_id="sess")
    st = rt2.load_self_state("sess")
    assert st.goal == "回答用户问题"
    assert "必须用中文回答" in st.commitments
    assert "不得绕过外部裁判" in st.boundaries
    prep = rt2.prepare({"task_id": "t2", "prompt": "继续", "family": "direct"})
    assert "必须用中文回答" in prep["self_state"].commitments


def test_field_parse():
    obj, err = parse_field_output('</think>\n\n<FIELD>{"conservation":true,"entropy_delta":"up","coherence":0.31}</FIELD>')
    assert err == "" and obj["conservation"] is True and obj["coherence"] == 0.31
    bad, e2 = parse_field_output("no tags")
    assert bad is None and e2 == "missing_field_tag"


def test_build_prompt_contains_state_and_seeds():
    p = build_integrated_prompt({"prompt": "任务X", "family": "code"},
                                {"goal": "G", "commitments": ["C1"], "boundaries": ["B1"],
                                 "failure_hypotheses": ["memory_missing"], "budget": {"a": 1}},
                                [{"kind": "skill", "scope": "family:code", "content": "先检索"}])
    assert "目标=G" in p["user"] and "承诺=C1" in p["user"] and "边界=B1" in p["user"]
    assert "先检索" in p["user"] and p["prompt_version"] == "integrated-prompt-v2"


def test_unknown_failure_mode_is_normalized_not_route_tampering():
    dec = _dec("cloud", failure_mode="syntax_missing")
    v = validate_integrated_decision(dec)
    assert v["route"] == "cloud" and v["valid"] is True and v["source"] == "model"
    assert v["failure_mode"] == "none" and v["failure_mode_raw"] == "syntax_missing"
    assert any(w.startswith("normalized_failure_mode:") for w in v["warnings"])