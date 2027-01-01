# -*- coding: utf-8 -*-
"""内外双脑 v2.0 单测：route=cloud、签收、外脑三不、云端降级、真实 pytest 沙箱。"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from xiaoyuan_brain.cerebrum_tool import CerebrumTool  # noqa: E402
from xiaoyuan_brain.dual_brain import DualBrainRuntime  # noqa: E402
from xiaoyuan_brain.integrated_brain import (  # noqa: E402
    IntegratedBrain, build_sign_prompt, parse_sign_output, validate_integrated_decision,
    validate_sign_output,
)
from xiaoyuan_brain.tools import LocalCodeSandbox, extract_code  # noqa: E402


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
    base = {"sign": sign, "reason": "证据检查通过", "answer_source": source,
            "confidence": 0.88, "evidence_refs": ["pytest:pass"], "next": "none",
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


def _fake_cerebrum(answer="def add(a,b): return a+b", error="", candidates=None):
    def transport(payload):
        if error:
            return {"content": "", "error": error}
        body = {"candidates": candidates if candidates is not None else
                [{"answer": answer, "evidence": ["外脑推理"], "uncertainty": 0.1}],
                "assumptions": [], "evidence_refs": ["cloud:evidence"], "uncertainty": 0.1,
                "next_tool_suggestion": "none", "final_answer": "SHOULD_NOT_LEAK",
                "memory_write": "SHOULD_NOT_LEAK"}
        return {"content": json.dumps(body, ensure_ascii=False), "error": ""}
    return CerebrumTool(transport=transport)


def test_cloud_route_valid_and_sign_schema():
    v = validate_integrated_decision(_dec("cloud"))
    assert v["valid"] and v["route"] == "cloud" and v["tools"] == []
    bad = _dec("cloud")
    bad["route"] = "cloud_base"
    assert "bad_route" in validate_integrated_decision(bad)["errors"]
    s = validate_sign_output(json.loads(json.dumps({
        "sign": "accept", "reason": "r", "answer_source": "cloud_candidate",
        "confidence": 0.9, "evidence_refs": ["e"], "next": "none", "final_answer": ""})))
    assert s["valid"] and s["source"] == "model"
    bad = validate_sign_output({"sign": "reject", "reason": "r", "answer_source": "cloud_candidate",
                                "confidence": 0.9, "evidence_refs": [], "next": "none",
                                "final_answer": ""})
    assert not bad["valid"] and "reject_must_source_none" in bad["errors"]


def test_cloud_accept_uses_candidate_verbatim_and_single_trace(tmp_path):
    inv = ScriptInvoker([_full(_dec("cloud"), ""), _sign("accept", "cloud_candidate")])
    brain = IntegratedBrain(inv)
    cand = "def add(a, b):\n    return a + b\n"
    rt = DualBrainRuntime(tmp_path / "data", brain, cerebrum_tool=_fake_cerebrum(answer=cand))
    tr = rt.run({"task_id": "t1", "prompt": "写 add(a,b) 返回两数之和", "family": "k1"},
                verifier_fn=lambda task, ans, ex, dec: {
                    "external": True, "winner": "pass", "evidence_refs": ["pytest:1 passed"]})
    assert tr["route"] == "cloud" and tr["decision_source"] == "model"
    assert tr["answer_source"] == "cloud_candidate" and tr["signed_by"] == "local-7b"
    assert tr["answer"] == cand.strip()  # 原文采用（仅去首尾空白），不强制 7B 重写
    assert tr["sign"]["sign"] == "accept" and tr["sign_source"] == "model"
    assert tr["cloud_packet"]["request_sha256"] and tr["cloud_packet"]["candidate_count"] == 1
    assert "api_key" not in json.dumps(tr)
    assert tr["unverified"] is False and tr["verdict"]["external"] is True
    assert len(inv.calls) == 2  # 一次 DECISION，一次签收
    assert "验证结果" in inv.calls[1]["prompt"]["user"]
    assert "候选答案" in inv.calls[1]["prompt"]["user"]
    assert rt.seed_store.summary()["n"] == 0  # 成功不写种子
    # 外脑不能自带 final_answer/memory_write 进入 trace
    assert "SHOULD_NOT_LEAK" not in json.dumps(tr)


def test_cloud_reject_writes_seed_on_external_fail(tmp_path):
    inv = ScriptInvoker([_full(_dec("cloud", failure_mode="understanding_missing"), ""),
                         _sign("reject", "none", reason="pytest failed", next="retry")])
    rt = DualBrainRuntime(tmp_path / "data", IntegratedBrain(inv), cerebrum_tool=_fake_cerebrum())
    tr = rt.run({"task_id": "t1", "prompt": "写代码", "family": "k1_grp"},
                verifier_fn=lambda *a: {"external": True, "winner": "fail",
                                        "error": "assert 3 == 4", "principle": "先看测试断言"})
    assert tr["sign"]["sign"] == "reject" and tr["answer_source"] == "none"
    assert tr["rollback"] is True and len(tr["seeds_written"]) == 1
    assert rt.seed_store.summary()["n"] == 1


def test_cloud_unavailable_falls_back_local(tmp_path):
    inv = ScriptInvoker([_full(_dec("cloud"), "本地降级答案")])
    rt = DualBrainRuntime(tmp_path / "data", IntegratedBrain(inv), evidence_first=False,
                          cerebrum_tool=_fake_cerebrum(error="timeout"))
    tr = rt.run({"task_id": "t1", "prompt": "问题", "family": "k1"})
    assert tr["cloud_fallback"] is True and tr["answer_source"] == "local_7b"
    assert tr["answer"] == "本地降级答案" and tr["cloud_packet"]["fallback"]
    assert tr["unverified"] is True


def test_cloud_next_round_recalls_seed(tmp_path):
    inv = ScriptInvoker([_full(_dec("cloud"), ""), _sign("reject", "none", next="retry"),
                         _full(_dec("cloud"), ""), _sign("accept", "cloud_candidate")])
    cere = _fake_cerebrum()
    rt = DualBrainRuntime(tmp_path / "data", IntegratedBrain(inv), cerebrum_tool=cere)
    calls = {"n": 0}

    def ver(task, ans, ex, dec):
        calls["n"] += 1
        if calls["n"] == 1:
            return {"external": True, "winner": "fail", "error": "assert failed",
                    "principle": "先核对边界条件"}
        return {"external": True, "winner": "pass"}

    res = rt.run_loop({"task_id": "loop1", "prompt": "写一个函数", "family": "k1_grp"},
                      max_rounds=2, verifier_fn=ver, seed_mode="full")  # v6.1 默认 none，受熏环需显式 full
    assert res["passed"] is True and res["rounds"] == 2
    assert res["history"][0]["seeds_written"]
    # 第二轮 DECISION 提示里召回了第一轮种子
    assert "先核对边界条件" in inv.calls[2]["prompt"]["user"]
    assert res["history"][1]["seed_ids"]


def test_extract_code_and_real_sandbox_pytest():
    assert extract_code("```python\ndef f(): return 1\n```") == "def f(): return 1"
    sb = LocalCodeSandbox(timeout_s=10)
    ok = sb.run("def add(a, b):\n    return a + b\n",
                "from solution import add\ndef test_add():\n    assert add(2, 3) == 5\n")
    bad = sb.run("def add(a, b):\n    return a - b\n",
                 "from solution import add\ndef test_add():\n    assert add(2, 3) == 5\n")
    assert ok["passed"] is True and ok["exit_code"] == 0
    assert bad["passed"] is False and bad["exit_code"] != 0
    assert "assert" in bad["stdout"] or "assert" in bad["stderr"]


def test_sign_prompt_and_parse():
    p = build_sign_prompt({"prompt": "P", "family": "k1"}, {"answer": "C"},
                          {"external": True, "winner": "pass"})
    assert p["prompt_version"] == "integrated-sign-prompt-v1" and "候选答案：C" in p["user"]
    obj, err = parse_sign_output("</think>\n\n" + _sign("revise", "local_7b", final_answer="修好的"))
    assert err == "" and obj["sign"] == "revise"
    assert validate_sign_output(obj)["valid"]