# -*- coding: utf-8 -*-
"""v6.7 修复单测：禁云数值题改道 code_sandbox + run_script 真 stdout + 外部判分失败本地修复。"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from xiaoyuan_brain.dual_brain import DualBrainRuntime  # noqa: E402
from xiaoyuan_brain.integrated_brain import IntegratedBrain  # noqa: E402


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


def _sign(sign="reject", source="none", **kw):
    base = {"sign": sign, "reason": "数值不一致", "answer_source": source,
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


class FakeScriptSandbox:
    def __init__(self, stdouts):
        self.stdouts = list(stdouts)
        self.run_script_calls = []
        self.run_calls = []

    def run(self, code, tests=""):
        self.run_calls.append({"code": code, "tests": tests})
        return {"tool": "run_code", "passed": True, "exit_code": 0, "stdout": "1 passed", "stderr": ""}

    def run_script(self, code, timeout_s=None):
        self.run_script_calls.append({"code": code, "timeout_s": timeout_s})
        out = self.stdouts[min(len(self.run_script_calls) - 1, len(self.stdouts) - 1)]
        return {"tool": "run_script", "passed": True, "exit_code": 0, "stdout": out, "stderr": ""}


def _num_verifier(gold="962"):
    def v(task, answer, ex, dec):
        import re
        txt = str(answer or "")
        out = str((ex or {}).get("stdout") or "").strip()
        if out:
            txt += "\n[实际输出] " + out.splitlines()[-1]
        nums = re.findall(r"-?\d+", txt)
        ok = bool(nums) and nums[-1] == gold
        return {"external": True, "winner": "pass" if ok else "fail", "score": 1.0 if ok else 0.0,
                "kind": "number"}
    return v


def test_cloud_disabled_numeric_reroutes_code_sandbox_and_uses_run_script(tmp_path):
    inv = ScriptInvoker([_full(_dec("cloud"), "print((pow(300, 86, 1009) + 740*740) % 1009)")])
    sb = FakeScriptSandbox(["962\n"])
    rt = DualBrainRuntime(tmp_path / "d", IntegratedBrain(inv), code_sandbox=sb, max_cloud_tokens=0)
    tr = rt.run({"task_id": "n1", "family": "cloud_hard", "allow_cloud": False,
                 "prompt": "请精确计算 (pow(300, 86, 1009) + 740*740) mod 1009 的值"},
                verifier_fn=_num_verifier("962"))
    assert tr["route"] == "code_sandbox" and tr["cloud_disabled_reroute"] == "code_sandbox"
    assert len(sb.run_script_calls) == 1 and len(sb.run_calls) == 0
    assert tr["exec"]["tool"] == "run_script" and tr["exec"]["stdout"].strip() == "962"
    assert tr["verdict"]["winner"] == "pass"


def test_numeric_fail_triggers_one_local_repair_without_gold_leak(tmp_path):
    inv = ScriptInvoker([
        _full(_dec("code_sandbox"), "print(1)"),
        _sign("reject", "none", repair_plan={"failure_mode": "unknown", "error_locator": "external",
                                             "repair_hint": "重试", "next_action": "cloud_retry"}),
        "```python\nprint(962)\n```",
    ])
    sb = FakeScriptSandbox(["1\n", "962\n"])
    rt = DualBrainRuntime(tmp_path / "d", IntegratedBrain(inv), code_sandbox=sb, max_cloud_tokens=0)
    tr = rt.run({"task_id": "n2", "family": "cloud_hard", "allow_cloud": False,
                 "prompt": "请精确计算 (pow(300, 86, 1009) + 740*740) mod 1009 的值"},
                verifier_fn=_num_verifier("962"))
    assert (tr.get("repair_exec") or {}).get("action") == "local_7b_numeric_fail_repair"
    assert len(sb.run_script_calls) == 2
    assert tr["verdict"]["winner"] == "pass"
    # 修复 prompt 不得出现 gold 数字 962（防泄题）
    assert "962" not in inv.calls[2]["prompt"]


def test_numeric_task_does_not_use_pytest_run_without_tests(tmp_path):
    inv = ScriptInvoker([_full(_dec("code_sandbox"), "print(2)")])
    sb = FakeScriptSandbox(["2\n"])
    rt = DualBrainRuntime(tmp_path / "d", IntegratedBrain(inv), code_sandbox=sb)
    tr = rt.run({"task_id": "n3", "family": "cloud_hard",
                 "prompt": "在闭区间 [1, 10] 中共有多少个素数？"})
    assert len(sb.run_script_calls) == 1 and len(sb.run_calls) == 0
    assert tr["exec"]["tool"] == "run_script"