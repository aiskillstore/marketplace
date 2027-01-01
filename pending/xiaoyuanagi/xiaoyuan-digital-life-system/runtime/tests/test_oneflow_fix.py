# -*- coding: utf-8 -*-
"""v1.2 / 1A 同一心流修复：reject 不丢候选、next=retry 带候选/错误、末尾不返回空。"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from xiaoyuan_brain.cerebrum_tool import CerebrumTool  # noqa: E402
from xiaoyuan_brain.dual_brain import DualBrainRuntime  # noqa: E402
from xiaoyuan_brain.integrated_brain import (IntegratedBrain, validate_sign_output)  # noqa: E402


def _dec(route="cloud", **kw):
    base = {"route": route, "tools": {"code_sandbox": ["run_code"], "search": ["search"],
                                      "cloud": [], "no_tool": []}[route],
            "confidence": 0.8, "hedge": False, "stop": False, "risk": "low",
            "boundary_ok": True, "goal_aligned": True, "failure_mode": "none",
            "memory_write": ""}
    base.update(kw)
    return base


def _full(dec, answer=""):
    return "<DECISION>" + json.dumps(dec, ensure_ascii=False) + "</DECISION><ANSWER>" + answer + "</ANSWER>"


def _sign(sign="accept", source="cloud_candidate", **kw):
    base = {"sign": sign, "reason": "pytest failed", "answer_source": source,
            "confidence": 0.88, "evidence_refs": ["pytest:fail"], "next": "retry",
            "final_answer": ""}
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


def test_reject_keeps_retry_candidate_not_final(tmp_path):
    inv = ScriptInvoker([_full(_dec("cloud")), _sign("reject", "none")])
    rt = DualBrainRuntime(tmp_path / "data", IntegratedBrain(inv), cerebrum_tool=_cerebrum("BAD"))
    tr = rt.run({"task_id": "one", "prompt": "写函数", "family": "k1_grp"},
                verifier_fn=lambda *a: {"external": True, "winner": "fail",
                                        "error": "pytest failed", "principle": "修边界"})
    # 单轮语义保留：reject 不签收、answer_source=none；但候选不丢。
    assert tr["sign"]["sign"] == "reject" and tr["answer_source"] == "none"
    # v6.11 刹车契约：空答收尾为可读“不知道”，answer_source=none、低置信 abstain
    assert tr["answer_source"] == "none" and tr["answer"].startswith("不知道")
    assert tr["abstain"] is True and tr["answer_confidence"] == 0.0
    assert tr["retry_candidate"] == "BAD"
    assert tr["retry_answer_source"] == "cloud_candidate"


def test_run_loop_never_returns_empty_after_reject(tmp_path):
    inv = ScriptInvoker([_full(_dec("cloud")), _sign("reject", "none"),
                         _full(_dec("cloud")), _sign("reject", "none")])
    rt = DualBrainRuntime(tmp_path / "data", IntegratedBrain(inv), cerebrum_tool=_cerebrum("STILL_BAD"))
    res = rt.run_loop({"task_id": "loop", "prompt": "写函数", "family": "k1_grp"},
                      max_rounds=2,
                      verifier_fn=lambda *a: {"external": True, "winner": "fail",
                                              "error": "pytest failed", "principle": "修边界"})
    assert res["passed"] is False and res["best_effort"] is True
    assert res["trace"]["answer"] == "STILL_BAD"  # 不再是空
    assert res["trace"]["final_selected_by"] == "loop_best_effort"
    assert res["trace"]["best_effort"] is True and res["trace"]["unverified"] is True
    assert res["trace"]["sign"]["sign"] == "reject"  # 没有冒充 accept


def test_retry_round_carries_candidate_and_error(tmp_path):
    inv = ScriptInvoker([_full(_dec("cloud")), _sign("reject", "none"),
                         _full(_dec("cloud")), _sign("accept", "cloud_candidate", next="none")])
    rt = DualBrainRuntime(tmp_path / "data", IntegratedBrain(inv), cerebrum_tool=_cerebrum("BADCODE"))
    calls = {"n": 0}

    def ver(*a):
        calls["n"] += 1
        return ({"external": True, "winner": "fail", "error": "assert 1 == 2",
                 "principle": "修断言"} if calls["n"] == 1 else
                {"external": True, "winner": "pass"})

    res = rt.run_loop({"task_id": "retry", "prompt": "写函数", "family": "k1_grp"},
                      max_rounds=2, verifier_fn=ver)
    assert res["passed"] is True and res["rounds"] == 2
    prompt2 = inv.calls[2]["prompt"]["user"]
    assert "上一轮候选" in prompt2 and "BADCODE" in prompt2
    assert "assert 1 == 2" in prompt2  # last_error 也带回


def test_sign_revise_with_cloud_candidate_is_valid():
    s = validate_sign_output({"sign": "revise", "reason": "格式可修", "answer_source": "cloud_candidate",
                              "confidence": 0.7, "evidence_refs": ["pytest:fail"],
                              "next": "retry", "final_answer": ""})
    assert s["valid"] is True and s["sign"] == "revise"
    bad = validate_sign_output({"sign": "reject", "reason": "r", "answer_source": "cloud_candidate",
                                "confidence": 0.9, "evidence_refs": [], "next": "retry",
                                "final_answer": ""})
    assert not bad["valid"]
