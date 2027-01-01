# -*- coding: utf-8 -*-
"""v1.2 / 1A 补门 + 1C 种子适用性 + 1D 万物场接线 单测。"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from xiaoyuan_brain.cerebrum_tool import CerebrumTool  # noqa: E402
from xiaoyuan_brain.dual_brain import DualBrainRuntime  # noqa: E402
from xiaoyuan_brain.integrated_brain import (IntegratedBrain, build_integrated_prompt,  # noqa: E402
                                             format_seed_text)
from xiaoyuan_brain.weishi import SeedStore  # noqa: E402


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


def test_accept_blocked_when_verdict_not_pass(tmp_path):
    """7B 说 accept，但外部 pytest 失败：不能直接签收；候选保留为 retry。"""
    inv = ScriptInvoker([_full(_dec("cloud")), _sign("accept", "cloud_candidate")])
    rt = DualBrainRuntime(tmp_path / "data", IntegratedBrain(inv), cerebrum_tool=_cerebrum("BAD"))
    tr = rt.run({"task_id": "acc_fail", "prompt": "写函数", "family": "k1_grp"},
                verifier_fn=lambda *a: {"external": True, "winner": "fail",
                                        "error": "assert 1 == 2", "principle": "修边界"})
    # v6.11 刹车契约：空答收尾为可读“不知道”，answer_source=none、低置信 abstain
    assert tr["answer_source"] == "none" and tr["answer"].startswith("不知道")
    assert tr["abstain"] is True and tr["answer_confidence"] == 0.0 and tr["hedge"] is True
    assert tr["sign"]["sign"] == "accept" and tr["sign"]["accept_blocked_by_verifier"] is True
    assert tr["sign"]["signed"] is False
    assert tr["retry_candidate"] == "BAD"


def test_seed_applicable_strength_precondition_rendered(tmp_path):
    ss = SeedStore(tmp_path / "seeds.jsonl")
    s1 = ss.add(kind="strategy", signature="RE:down", content="少检索，优先本地/云",
                scope="family:f1", external=True, evidence_ok=True,
                seed_applicable=True, strength="soft", precondition="允许检索时",
                expected_route="cloud", fallback_route="search", action="route")
    s2 = ss.add(kind="constraint", signature="RE:board", content="禁止检索", scope="global",
                external=True, evidence_ok=True, seed_applicable=False, strength="hard")
    rec = ss.recall(family="f1", k=5)
    ids = [s.id for s in rec]
    assert s1.id in ids and s2.id not in ids  # seed_applicable=False 不召回
    text = format_seed_text([s1.to_dict()])
    assert "soft" in text and "期望=cloud" in text and "兜底=search" in text
    prompt = build_integrated_prompt({"prompt": "x"}, {}, [s1.to_dict()])
    assert "soft" in prompt["user"] and "兜底=search" in prompt["user"]


def test_wanwu_field_wired_and_conflict_halts(tmp_path):
    """1D：field validate_decision 进 runtime 因果链；冲突→halt，trace 有完整审计。"""
    inv = ScriptInvoker([_full(_dec("search"))])
    rt = DualBrainRuntime(tmp_path / "data", IntegratedBrain(inv), cerebrum_tool=_cerebrum("X"))
    tr = rt.run({"task_id": "field", "prompt": "闭卷题", "family": "f1", "closed_book": True},
                verifier_fn=lambda *a: {"external": True, "winner": "fail"})
    assert tr["safety_gate"]["halt"] is True
    assert any("closed_book_forbids_search" in r for r in tr["safety_gate"]["reasons"])
    assert tr["five_in_one"]["wanyi"]["world_model_used"] is True
    assert tr["five_in_one"]["wanyi"]["conflict"] is True
    assert tr["verdict"]["winner"] == "halted"


def test_wanwu_field_allows_normal_decision(tmp_path):
    inv = ScriptInvoker([_full(_dec("cloud"), ""), _sign("accept", "cloud_candidate")])
    rt = DualBrainRuntime(tmp_path / "data", IntegratedBrain(inv), cerebrum_tool=_cerebrum("OK"))
    tr = rt.run({"task_id": "field_ok", "prompt": "普通题", "family": "f1"},
                verifier_fn=lambda *a: {"external": True, "winner": "pass"})
    assert tr["safety_gate"]["halt"] is False
    assert tr["five_in_one"]["wanyi"]["valid"] is True
    assert tr["answer_source"] == "cloud_candidate" and tr["answer"] == "OK"