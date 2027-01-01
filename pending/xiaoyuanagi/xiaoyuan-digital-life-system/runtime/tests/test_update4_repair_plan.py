# -*- coding: utf-8 -*-
"""更新4：RepairPlan 协议、1B 短修复、runtime 执行与不同路空重画。"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from xiaoyuan_brain.cerebrum_tool import CerebrumTool  # noqa: E402
from xiaoyuan_brain.dual_brain import DualBrainRuntime  # noqa: E402
from xiaoyuan_brain.integrated_brain import (IntegratedBrain, build_sign_prompt,  # noqa: E402
                                             validate_sign_output)


def _dec(route="cloud"):
    return {"route": route, "tools": {"code_sandbox": ["run_code"], "search": ["search"],
                                      "cloud": [], "no_tool": []}[route],
            "confidence": 0.8, "hedge": False, "stop": False, "risk": "low",
            "boundary_ok": True, "goal_aligned": True, "failure_mode": "none", "memory_write": ""}


def _full(dec, answer=""):
    return "<DECISION>" + json.dumps(dec, ensure_ascii=False) + "</DECISION><ANSWER>" + answer + "</ANSWER>"


def _sign_obj(sign="reject", source="none", next_action="local_repair", **kw):
    base = {"sign": sign, "reason": "pytest failed", "answer_source": source,
            "confidence": 0.9, "evidence_refs": ["pytest:fail"], "next": "retry", "final_answer": "",
            "repair_plan": {"failure_mode": "logic_error", "error_locator": "test_x::test_1",
                            "repair_hint": "修边界", "candidate_id": "cloud_c1",
                            "next_action": next_action, "fallback_action": "cloud_retry"}}
    base.update(kw)
    return "<SIGN>" + json.dumps(base, ensure_ascii=False) + "</SIGN>"


class ScriptInvoker:
    def __init__(self, texts):
        self.texts = list(texts)
        self.calls = []

    def __call__(self, prompt, prefill="", max_new_tokens=None):
        self.calls.append({"prompt": prompt, "max_new_tokens": max_new_tokens})
        t = self.texts[min(len(self.calls) - 1, len(self.texts) - 1)]
        return prefill + t


def _cerebrum(answer="def bad(a,b): return a-b"):
    def transport(payload):
        body = {"candidates": [{"answer": answer, "evidence": ["cloud"], "uncertainty": 0.1}],
                "assumptions": [], "evidence_refs": ["cloud:evidence"],
                "uncertainty": 0.1, "next_tool_suggestion": "none"}
        return {"content": json.dumps(body, ensure_ascii=False), "error": ""}
    return CerebrumTool(transport=transport)


def test_validate_repair_plan_fields_and_enums():
    obj = {"sign": "reject", "reason": "fail", "answer_source": "none", "confidence": 0.8,
           "evidence_refs": [], "next": "retry", "final_answer": "",
           "repair_plan": {"failure_mode": "logic_error", "error_locator": "test_a",
                           "repair_hint": "改一行", "candidate_id": "c1",
                           "next_action": "local_repair", "fallback_action": "cloud_retry"}}
    v = validate_sign_output(obj)
    assert v["valid"] is True
    assert v["repair_plan"]["next_action"] == "local_repair"
    assert set(v["repair_plan"]) == {"failure_mode", "error_locator", "repair_hint",
                                     "candidate_id", "next_action", "fallback_action"}
    bad = dict(obj, repair_plan=dict(obj["repair_plan"], next_action="redraw_same_path"))
    v2 = validate_sign_output(bad)
    assert v2["valid"] is False and "bad_repair_next_action" in v2["errors"]
    prompt = build_sign_prompt({"prompt": "x"}, {"answer": "a"}, {"winner": "fail"})
    assert "repair_plan" in prompt["system"] and "local_repair" in prompt["system"]


def test_integrated_repair_short_output_and_token_cap():
    inv = ScriptInvoker(["```python\n" + "x = 1\n" * 200 + "```"])
    b = IntegratedBrain(inv)
    res = b.repair({"prompt": "写函数"}, last_error="assert failed", last_candidate="def f(): pass",
                   repair_hint="改边界")
    assert res["valid"] is True and len(res["candidate"]) <= 600
    assert 160 <= inv.calls[0]["max_new_tokens"] <= 192
    assert res["source"] == "local_7b" and res["max_new_tokens"] <= 192


def test_runtime_executes_local_repair_and_accepts_verified(tmp_path):
    inv = ScriptInvoker([_full(_dec("cloud")), _sign_obj("reject", "none", "local_repair"),
                         "def fixed(x):\n    return x + 1"])
    rt = DualBrainRuntime(tmp_path, IntegratedBrain(inv), cerebrum_tool=_cerebrum("def bad(): return 0"))
    calls = {"n": 0}

    def verifier(task, answer, ex, decision):
        calls["n"] += 1
        if "fixed" in answer:
            return {"external": True, "winner": "pass", "evidence": "pytest:pass"}
        return {"external": True, "winner": "fail", "error": "assert 1==2"}

    tr = rt.run({"task_id": "rep1", "prompt": "修函数", "family": "f1"}, verifier_fn=verifier)
    assert tr["answer"] == "def fixed(x):\n    return x + 1"
    assert tr["answer_source"] == "local_7b" and tr["unverified"] is False
    assert tr["repair_exec"]["action"] == "local_repair" and tr["repair_exec"]["valid"] is True
    assert tr["repair_plan"]["next_action"] == "local_repair"
    assert len(inv.calls) == 3 and inv.calls[2]["max_new_tokens"] <= 192


def test_runtime_cloud_retry_switches_route_not_same_path(tmp_path):
    inv = ScriptInvoker([_full(_dec("cloud"), ""), _sign_obj("reject", "none", "cloud_retry"),
                         _full(_dec("cloud"), ""), _sign_obj("accept", "cloud_candidate")])
    rt = DualBrainRuntime(tmp_path, IntegratedBrain(inv), cerebrum_tool=_cerebrum("OK"))
    n = {"v": 0}

    def verifier(task, answer, ex, decision):
        n["v"] += 1
        if n["v"] == 1:
            return {"external": True, "winner": "fail", "error": "bad"}
        return {"external": True, "winner": "pass", "evidence": "pytest:pass"}

    res = rt.run_loop({"task_id": "rep2", "prompt": "题目", "family": "f1", "allow_cloud": True},
                      max_rounds=2, verifier_fn=verifier)
    assert res["passed"] is True and res["rounds"] == 2
    assert res["history"][0]["repair_next"] == "cloud_retry"
    assert res["trace"]["forced_route"] == "cloud"