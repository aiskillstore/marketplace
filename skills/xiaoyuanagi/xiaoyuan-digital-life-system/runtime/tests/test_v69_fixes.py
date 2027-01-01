# -*- coding: utf-8 -*-
"""v6.9 修复单测：带 pytest 的代码题外部判 fail、签收未给 local_repair 时做一次带失败摘要的本地修复。"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from xiaoyuan_brain.dual_brain import DualBrainRuntime  # noqa: E402
from xiaoyuan_brain.integrated_brain import IntegratedBrain  # noqa: E402


def _dec(route="code_sandbox", **kw):
    base = {"route": route, "tools": ["run_code"], "confidence": 0.8, "hedge": False,
            "stop": False, "risk": "low", "boundary_ok": True, "goal_aligned": True,
            "failure_mode": "none", "memory_write": ""}
    base.update(kw)
    return base


def _full(dec, answer=""):
    return "<DECISION>" + json.dumps(dec, ensure_ascii=False) + "</DECISION><ANSWER>" + answer + "</ANSWER>"


def _sign(sign="reject", source="none", **kw):
    base = {"sign": sign, "reason": "测试失败", "answer_source": source,
            "confidence": 0.8, "evidence_refs": ["external:fail"], "next": "retry",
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


class FakeCodeSandbox:
    def __init__(self, pass_tokens):
        self.pass_tokens = list(pass_tokens)
        self.run_calls = []

    def run(self, code, tests=""):
        self.run_calls.append({"code": code, "tests": tests})
        tok = self.pass_tokens[min(len(self.run_calls) - 1, len(self.pass_tokens) - 1)]
        ok = tok in code
        return {"tool": "run_code", "passed": ok, "exit_code": 0 if ok else 1,
                "stdout": "1 passed" if ok else "FAILED test_solution.py::test_all - KeyError: 'B'",
                "stderr": ""}


def _pytest_verifier():
    def v(task, answer, ex, dec):
        ok = bool((ex or {}).get("passed"))
        return {"external": True, "winner": "pass" if ok else "fail", "score": 1.0 if ok else 0.0,
                "kind": "code", "error": "" if ok else str((ex or {}).get("stdout") or "")[-400:]}
    return v


def test_pytest_fail_without_local_repair_triggers_code_fail_repair(tmp_path):
    inv = ScriptInvoker([
        _full(_dec(), "def roman_to_int(s):\n    return {'I': 1}[s]"),
        _sign("reject", "none", repair_plan={"failure_mode": "unknown", "error_locator": "external",
                                             "repair_hint": "重试", "next_action": "cloud_retry"}),
        "```python\ndef roman_to_int(s):\n    raise ValueError('bad')\n```",
    ])
    sb = FakeCodeSandbox(["ValueError"])
    rt = DualBrainRuntime(tmp_path / "d", IntegratedBrain(inv), code_sandbox=sb, max_cloud_tokens=0)
    tr = rt.run({"task_id": "c1", "family": "d7_code_roman_to_int", "allow_cloud": False,
                 "prompt": "定义 roman_to_int(s)，非法字符抛 ValueError，只输出 Python 代码。",
                 "tests": "from solution import roman_to_int\n\ndef test_all():\n    assert roman_to_int('III') == 3\n"},
                verifier_fn=_pytest_verifier())
    assert (tr.get("repair_exec") or {}).get("action") == "local_7b_code_fail_repair"
    assert len(sb.run_calls) == 2
    assert tr["verdict"]["winner"] == "pass"
    # 修复 prompt 只含通用检查清单与失败摘要，不写死任何测试期望
    assert "ValueError" in json.dumps(inv.calls[2]["prompt"], ensure_ascii=False)


def test_pytest_pass_skips_code_fail_repair(tmp_path):
    inv = ScriptInvoker([_full(_dec(), "print('ok')")])
    sb = FakeCodeSandbox(["ok"])
    rt = DualBrainRuntime(tmp_path / "d", IntegratedBrain(inv), code_sandbox=sb, max_cloud_tokens=0)
    tr = rt.run({"task_id": "c2", "family": "d7_code_rle_encode", "allow_cloud": False,
                 "prompt": "定义 rle_encode(s)，只输出 Python 代码。",
                 "tests": "from solution import rle_encode\n\ndef test_all():\n    assert rle_encode('') == []\n"},
                verifier_fn=_pytest_verifier())
    assert tr.get("repair_exec") is None
    assert len(sb.run_calls) == 1
    assert tr["verdict"]["winner"] == "pass"