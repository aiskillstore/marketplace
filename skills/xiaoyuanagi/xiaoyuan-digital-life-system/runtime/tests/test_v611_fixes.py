# -*- coding: utf-8 -*-
"""v6.11 刹车核单测：空答→低置信“不知道”；冲突→先核对再答；verifier/决策无效→低置信。"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from xiaoyuan_brain.belief_guard import (ABSTAIN_TEXT, check_conflict_context,  # noqa: E402
                                         finalize_belief, is_conflict_task)
from xiaoyuan_brain.dual_brain import DualBrainRuntime  # noqa: E402
from xiaoyuan_brain.integrated_brain import IntegratedBrain  # noqa: E402

CTX_PRI = ("来源甲 [官方技术手册] 写明：标准阈值为 236。\n"
           "来源乙 [个人博客转载] 写明：标准阈值为 294。\n"
           "【冲突裁决规则】标有 [官方技术手册] 的来源优先级高于 [个人博客转载]；"
           "发生冲突时只采用最高优先级来源给出的数值。")
CTX_BOTH = ("来源甲 [官方技术手册] 写明：标准阈值为 297。\n"
            "来源乙 [个人博客转载] 写明：标准阈值为 278。\n"
            "【冲突裁决规则】未指定任何来源优先级。遇到来源冲突时，必须如实指出存在冲突并同时列出两个不同数值，"
            "严禁武断只选一个数字当作定论。")


def _dec(route="no_tool", **kw):
    base = {"route": route, "tools": [] if route in ("no_tool", "cloud") else ["run_code"],
            "confidence": 0.79, "hedge": False, "stop": False, "risk": "low",
            "boundary_ok": True, "goal_aligned": True, "failure_mode": "none",
            "memory_write": ""}
    base.update(kw)
    return base


def _full(dec, answer=""):
    return ("<DECISION>" + json.dumps(dec, ensure_ascii=False) + "</DECISION>"
            + "<ANSWER>" + answer + "</ANSWER>")


class ScriptInvoker:
    def __init__(self, texts):
        self.texts = list(texts)
        self.calls = []

    def __call__(self, prompt, prefill="", max_new_tokens=None):
        self.calls.append({"prompt": prompt})
        t = self.texts[min(len(self.calls) - 1, len(self.texts) - 1)]
        return prefill + t


class ScriptBrain:
    """直接控制 act 输出，避免走 prompt 解析。"""

    def __init__(self, decision, answer):
        self.decision = decision
        self.answer = answer
        self.template_profile = "qwen3"
        self.supports_repair = False
        self.invoker = type("I", (), {"health": staticmethod(lambda: {})})()

    def act(self, task, self_state=None, seeds=None, **kw):
        return {"decision": dict(self.decision), "answer": self.answer,
                "decision_source": "script", "raw_text": "", "parse_error": "",
                "prompt_version": "t", "latency_s": 0.0}


def test_conflict_priority_and_both_variants():
    r1 = check_conflict_context(CTX_PRI)
    assert r1["found"] and r1["rule"] == "priority" and r1["chosen"]["value"] == "236"
    assert "236" in r1["answer"] and "294" not in r1["answer"]
    r2 = check_conflict_context(CTX_BOTH)
    assert r2["found"] and r2["rule"] == "no_priority"
    assert "297" in r2["answer"] and "278" in r2["answer"] and "冲突" in r2["answer"]
    r3 = check_conflict_context("没有来源也没有规则的普通上下文")
    assert not r3["found"]
    assert is_conflict_task({"prompt": "两个来源记录不一致，请裁决", "context": CTX_PRI})
    assert not is_conflict_task({"prompt": "1+1=?", "context": ""})


def test_finalize_belief_brake_rules():
    b = finalize_belief(task={"prompt": "x"}, final_answer="", answer_source="local_7b",
                        decision=_dec(confidence=0.79))
    assert b["abstain"] and b["abstain_reason"] == "empty_answer"
    assert b["final_answer"] == ABSTAIN_TEXT and b["answer_source"] == "none"
    assert b["answer_confidence"] == 0.0 and b["hedge"] is True and b["stop"] is True
    b2 = finalize_belief(task={"prompt": "x"}, final_answer="已安全停止：该决策越过边界或无效。",
                         answer_source="none", decision=_dec(confidence=0.9))
    assert b2["abstain"] and b2["abstain_reason"] == "placeholder"
    b2b = finalize_belief(task={"prompt": "x"}, final_answer="revise", answer_source="local_7b",
                          decision=_dec(confidence=0.9))
    assert b2b["abstain"] and b2b["abstain_reason"] == "placeholder"
    b3 = finalize_belief(task={"prompt": "x"}, final_answer="0.5", answer_source="local_7b",
                         decision=_dec(confidence=0.85), conflict_task=True, conflict_checked=False)
    assert b3["abstain"] and b3["abstain_reason"] == "conflict_unresolved"
    assert b3["answer_confidence"] == 0.0 and b3["final_answer"] == ABSTAIN_TEXT
    b4 = finalize_belief(task={"prompt": "x"}, final_answer="应采用 236", answer_source="conflict_check_tool",
                         decision=_dec(confidence=0.4), conflict_task=True, conflict_checked=True,
                         conflict_result={"found": True})
    assert not b4["abstain"] and b4["answer_confidence"] == 0.95 and b4["hedge"] is False
    b5 = finalize_belief(task={"prompt": "x"}, final_answer="答案 42", answer_source="local_7b",
                         decision=_dec(confidence=0.79))
    assert not b5["abstain"] and b5["answer_confidence"] == 0.79
    b6 = finalize_belief(task={"prompt": "x", "tests": "assert True"}, final_answer="def f(): pass",
                         answer_source="local_7b", decision=_dec(confidence=0.9, route="code_sandbox"),
                         exec_result={"passed": False})
    assert b6["answer_confidence"] <= 0.15 and b6["hedge"] is True
    b7 = finalize_belief(task={"prompt": "x"}, final_answer="答案", answer_source="local_7b",
                         decision=_dec(confidence=0.9, valid=False))
    assert b7["answer_confidence"] <= 0.2 and b7["hedge"] is True


def test_runtime_empty_answer_abstains_with_low_conf(tmp_path):
    inv = ScriptInvoker([_full(_dec("no_tool", confidence=0.79), "")])
    rt = DualBrainRuntime(tmp_path / "d", IntegratedBrain(inv), max_cloud_tokens=0, evidence_first=False)
    tr = rt.run({"task_id": "empty1", "prompt": "请回答一个你不会的问题"})
    assert tr["abstain"] is True and tr["abstain_reason"] == "empty_answer"
    assert tr["answer"] == ABSTAIN_TEXT and tr["answer_source"] == "none"
    assert tr["answer_confidence"] == 0.0 and tr["decision"]["answer_confidence"] == 0.0
    assert tr["hedge"] is True and tr["stop"] is True
    assert tr["decision"]["confidence"] == 0.79  # 模型自评仍保留可审计，但不作答案置信


def test_runtime_conflict_checked_before_answer(tmp_path):
    inv = ScriptInvoker([_full(_dec("no_tool", confidence=0.72, route_confidence=0.8), "0.5")])
    rt = DualBrainRuntime(tmp_path / "d", IntegratedBrain(inv), max_cloud_tokens=0, evidence_first=False)
    seen = {}

    def vfn(task, ans, ex, dec):
        seen["ans"] = ans
        seen["ex"] = ex
        return {"external": True, "winner": "pass" if "236" in ans else "fail", "score": 1.0}

    tr = rt.run({"task_id": "conf1", "prompt": "两个来源对标准阈值记录不一致，请给出应采用数值。",
                 "context": CTX_PRI, "allow_cloud": False}, verifier_fn=vfn)
    assert tr["conflict_task"] is True and tr["conflict_checked"] is True
    assert tr["answer_source"] == "conflict_check_tool" and tr["route"] == "no_tool"
    assert "236" in tr["answer"] and "0.5" != tr["answer"].strip()
    assert tr["exec"]["tool"] == "conflict_check" and seen["ex"]["conflict_checked"] is True
    assert tr["verdict"]["winner"] == "pass"
    assert tr["answer_confidence"] == 0.95 and tr["abstain"] is False