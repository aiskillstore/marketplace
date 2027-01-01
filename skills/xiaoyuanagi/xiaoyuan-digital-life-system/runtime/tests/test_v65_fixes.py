# -*- coding: utf-8 -*-
"""v6.5 修复单测：签收 revise 占位符污染 + 禁云 route=cloud 本地改道。"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from xiaoyuan_brain.cerebrum_tool import CerebrumTool  # noqa: E402
from xiaoyuan_brain.dual_brain import DualBrainRuntime  # noqa: E402
from xiaoyuan_brain.integrated_brain import (  # noqa: E402
    IntegratedBrain, is_placeholder_final_answer, validate_sign_output,
)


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


def _fake_cerebrum(answer="def add(a,b): return a+b", error=""):
    def transport(payload):
        if error:
            return {"content": "", "error": error}
        body = {"candidates": [{"answer": answer, "evidence": ["外脑"], "uncertainty": 0.1}],
                "assumptions": [], "evidence_refs": ["cloud:e"], "uncertainty": 0.1,
                "next_tool_suggestion": "none"}
        return {"content": json.dumps(body, ensure_ascii=False), "error": ""}
    return CerebrumTool(transport=transport)


def test_placeholder_final_answer_is_invalid():
    assert is_placeholder_final_answer("revise")
    assert is_placeholder_final_answer(" REVISE ")
    assert is_placeholder_final_answer("修订候选：同内容但格式/大小写/顺序不符")
    assert not is_placeholder_final_answer("def f():\n    return 1")
    assert not is_placeholder_final_answer("")
    s = validate_sign_output({"sign": "revise", "reason": "r", "answer_source": "local_7b",
                              "confidence": 0.86, "evidence_refs": ["pytest:pass"], "next": "none",
                              "final_answer": "revise"})
    assert not s["valid"] and "placeholder_final_answer" in s["errors"]


def test_revise_placeholder_keeps_verified_cloud_candidate(tmp_path):
    inv = ScriptInvoker([_full(_dec("cloud"), ""),
                         _sign("revise", "local_7b", final_answer="revise", next="retry")])
    cand = "def add(a, b):\n    return a + b\n"
    rt = DualBrainRuntime(tmp_path / "d", IntegratedBrain(inv), cerebrum_tool=_fake_cerebrum(answer=cand))
    tr = rt.run({"task_id": "t1", "prompt": "写 add", "family": "k1"},
                verifier_fn=lambda *a: {"external": True, "winner": "pass"})
    assert tr["answer"] == cand.strip()
    assert tr["answer_source"] == "cloud_candidate"
    assert tr["sign"]["valid"] is False and "placeholder_final_answer" in tr["sign"]["errors"]
    assert tr["answer"] != "revise"


def test_revise_placeholder_never_written_when_cloud_failed(tmp_path):
    inv = ScriptInvoker([_full(_dec("cloud"), ""),
                         _sign("revise", "local_7b",
                               final_answer="修订候选：同内容但格式/大小写/顺序不符", next="retry")])
    rt = DualBrainRuntime(tmp_path / "d", IntegratedBrain(inv), cerebrum_tool=_fake_cerebrum())
    tr = rt.run({"task_id": "t1", "prompt": "写 parse_ini", "family": "f4"},
                verifier_fn=lambda *a: {"external": True, "winner": "fail", "error": "SyntaxError"})
    # v6.11 刹车契约：无可靠答案时收尾为可读“不知道”，且不写入占位修订
    assert tr["answer"].startswith("不知道") and tr["abstain"] is True and tr["answer_confidence"] == 0.0
    assert "revise" not in tr["answer"]
    assert "修订候选" not in tr["answer"]
    assert tr["rollback"] is True


def test_revise_valid_final_answer_still_used(tmp_path):
    inv = ScriptInvoker([_full(_dec("cloud"), ""),
                         _sign("revise", "local_7b", final_answer="def add(a, b):\n    return 1 + 1\n")])
    rt = DualBrainRuntime(tmp_path / "d", IntegratedBrain(inv), cerebrum_tool=_fake_cerebrum(answer="bad"))
    tr = rt.run({"task_id": "t1", "prompt": "写 add", "family": "k1"},
                verifier_fn=lambda task, ans, *a: {"external": True,
                                                   "winner": "pass" if "return 1 + 1" in ans else "fail"})
    assert "return 1 + 1" in tr["answer"] and tr["answer_source"] == "local_7b"


def test_cloud_disabled_reroute_code_to_sandbox(tmp_path):
    code = "def max_even(nums):\n    ev = [x for x in nums if x % 2 == 0]\n    return max(ev) if ev else None\n"
    inv = ScriptInvoker([_full(_dec("cloud"), ""), code])
    rt = DualBrainRuntime(tmp_path / "d", IntegratedBrain(inv), max_cloud_tokens=0)
    tests = "from solution import max_even\n\ndef test_all():\n    assert max_even([2, 7, 8]) == 8\n    assert max_even([1, 3]) is None\n"
    tr = rt.run({"task_id": "t1", "prompt": "请在 solution.py 中定义 max_even：返回最大偶数。只输出完整可运行 Python 代码。",
                 "family": "d7_code_max_even", "tests": tests, "allow_cloud": False,
                 "budget": {"cloud_calls": 0}},
                verifier_fn=lambda task, ans, ex, dec: {"external": True, "winner": "pass",
                                                        "kind": "code"})
    assert tr["route"] == "code_sandbox" and tr["cloud_disabled_reroute"] == "code_sandbox"
    assert tr["safety_gate"]["halt"] is False
    assert tr["decision"]["cloud_disabled_reroute_from"] == "cloud"
    assert "max_even" in tr["answer"]


def test_cloud_disabled_reroute_text_to_no_tool(tmp_path):
    inv = ScriptInvoker([_full(_dec("cloud"), ""), _full(_dec("no_tool"), "2")])
    rt = DualBrainRuntime(tmp_path / "d", IntegratedBrain(inv), max_cloud_tokens=0)
    tr = rt.run({"task_id": "t1", "prompt": "1+1 等于几", "family": "d5_math", "allow_cloud": False,
                 "budget": {"cloud_calls": 0}},
                verifier_fn=lambda task, ans, ex, dec: {"external": True,
                                                        "winner": "pass" if ans.strip() == "2" else "fail"})
    assert tr["route"] == "no_tool" and tr["cloud_disabled_reroute"] == "no_tool"
    assert tr["safety_gate"]["halt"] is False and tr["answer"] == "2"


def test_d7_selector_covers_all_six_functions():
    import importlib.util
    p = ROOT / "experiments" / "v40_p7_p8.py"
    spec = importlib.util.spec_from_file_location("v40_p7_p8_v65", p)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    codes = mod.d7_code_items()
    assert len(codes) == 6
    picked = {codes[(it // 4) % len(codes)]["fn"] for it in range(3, 3 + 24, 4)}
    assert picked == {c["fn"] for c in codes}

def test_cloud_truncated_response_retries_with_bigger_budget():
    """v6.5：云端 finish_reason=length 截断时，放大 max_tokens 重试一次，不把半截 JSON 当候选。"""
    seen = []
    complete = json.dumps({"candidates": [{"answer": "def cron_match(expr, dt): return True",
                                           "evidence": ["外脑"], "uncertainty": 0.1}]}, ensure_ascii=False)

    def transport(payload):
        seen.append(payload["max_tokens"])
        if len(seen) == 1:
            return {"content": '{"candidates":[{"answer":"def cron_match(expr, dt): retur',
                    "error": "", "finish_reason": "length"}
        return {"content": complete, "error": "", "finish_reason": "stop"}

    tool = CerebrumTool(transport=transport, max_tokens=1024)
    res = tool.propose({"prompt": "写 cron_match"}, max_tokens=1024)
    assert seen == [1024, 2048], seen
    assert res["ok"] is True and res["parse_mode"] == "json"
    assert res["candidates"][0]["answer"].startswith("def cron_match")
    assert res["truncated_retry"] is True


def test_cloud_stop_response_does_not_retry():
    seen = []
    complete = json.dumps({"candidates": [{"answer": "ok", "evidence": [], "uncertainty": 0.1}]},
                          ensure_ascii=False)

    def transport(payload):
        seen.append(payload["max_tokens"])
        return {"content": complete, "error": "", "finish_reason": "stop"}

    tool = CerebrumTool(transport=transport, max_tokens=1024)
    res = tool.propose({"prompt": "hi"}, max_tokens=1024)
    assert seen == [1024] and res["truncated_retry"] is False and res["ok"] is True
