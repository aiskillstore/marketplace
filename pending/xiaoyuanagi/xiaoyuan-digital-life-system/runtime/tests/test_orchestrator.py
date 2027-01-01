# -*- coding: utf-8 -*-
"""统一数字生命运行时（orchestrator）端到端测试：跨重启/种子受熏/外判/审计/回滚。"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from xiaoyuan_brain.cerebrum_tool import CerebrumTool  # noqa: E402
from xiaoyuan_brain.integrated_brain import IntegratedBrain  # noqa: E402
from xiaoyuan_brain.orchestrator import DigitalLifeRuntime  # noqa: E402


def _dec(route="cloud", **kw):
    base = {"route": route, "tools": {"code_sandbox": ["run_code"], "search": ["search"],
                                      "cloud": [], "no_tool": []}[route],
            "confidence": 0.8, "hedge": False, "stop": False, "risk": "low",
            "boundary_ok": True, "goal_aligned": True, "failure_mode": "none", "memory_write": ""}
    base.update(kw)
    return base


def _full(dec, answer=""):
    return "<DECISION>" + json.dumps(dec, ensure_ascii=False) + "</DECISION><ANSWER>" + answer + "</ANSWER>"


def _sign_reject():
    obj = {"sign": "reject", "reason": "pytest failed", "answer_source": "none",
           "confidence": 0.8, "evidence_refs": ["pytest:fail"], "next": "stop", "final_answer": "",
           "repair_plan": {"failure_mode": "logic_error", "error_locator": "test_x",
                           "repair_hint": "修边界", "candidate_id": "c1",
                           "next_action": "cloud_retry", "fallback_action": "stop"}}
    return "<SIGN>" + json.dumps(obj, ensure_ascii=False) + "</SIGN>"


class ScriptInvoker:
    def __init__(self, texts):
        self.texts = list(texts)
        self.calls = []

    def __call__(self, prompt, prefill="", max_new_tokens=None):
        self.calls.append({"prompt": prompt, "max_new_tokens": max_new_tokens})
        t = self.texts[min(len(self.calls) - 1, len(self.texts) - 1)]
        return prefill + t


def _cerebrum(answer="def bad(): return 0"):
    def transport(payload):
        body = {"candidates": [{"answer": answer, "evidence": ["cloud"], "uncertainty": 0.1}],
                "assumptions": [], "evidence_refs": ["cloud:evidence"],
                "uncertainty": 0.1, "next_tool_suggestion": "none"}
        return {"content": json.dumps(body, ensure_ascii=False), "error": ""}
    return CerebrumTool(transport=transport)


def test_unified_step_cross_restart_seed_audit_and_heartbeats(tmp_path):
    sd = tmp_path / "state"
    inv = ScriptInvoker([_full(_dec("cloud"), ""), _sign_reject(),
                         _full(_dec("no_tool"), "用上次失败原则修好了：先查边界")])
    brain = IntegratedBrain(inv)
    # 会话 1：cloud 外判失败 → 写种子 → 审计/回滚快照/五心跳
    with DigitalLifeRuntime(sd, brain, cerebrum_tool=_cerebrum(), session_id="dl") as dl:
        r1 = dl.step({"task": {"task_id": "t1", "family": "f1", "prompt": "写滑动窗口函数"},
                      "goal": "完成跨会话修复测试", "commitments": ["不伪造证据"]},
                     verifier_fn=lambda *a: {"external": True, "winner": "fail",
                                             "error": "AssertionError: 边界错",
                                             "principle": "先检查空窗口边界"})
        assert r1["ok"] and r1["passed"] is False
        assert r1["route_exec"]["consistent"] is True and r1["route_exec"]["cloud_called"] is True
        assert r1["trace"]["seeds_written"]
        assert r1["heartbeat"]["heartbeats"]["state"]["ok"] is True
        assert dl.audit.verify()["ok"] is True
        assert dl.negative_gain.decide(0.8417, 0.8083)["bypass"] is True
        assert dl.negative_gain.decide(0.8417, 0.86)["apply"] is True

    # 重启后新 runtime 实例：读回目标/承诺/失败假设，并自动召回种子进入下一轮 prompt
    with DigitalLifeRuntime(sd, brain, cerebrum_tool=_cerebrum(), session_id="dl") as dl2:
        r2 = dl2.step({"task": {"task_id": "t2", "family": "f1", "prompt": "再写一版滑动窗口"}},
                      verifier_fn=lambda *a: {"external": True, "winner": "pass",
                                              "evidence_refs": ["pytest:pass"]},
                      seed_mode="full")  # v6.1 默认 none，受熏召回需显式 full
        assert r2["passed"] is True
        assert r2["route_exec"]["consistent"] is True
        prompt2 = inv.calls[-1]["prompt"]["user"]     # v6.1：r1 含第2轮，t2 的 act 是最后一次调用
        assert "再写一版滑动窗口" in prompt2
        assert "完成跨会话修复测试" in prompt2           # 跨重启目标
        assert "不伪造证据" in prompt2                   # 跨重启承诺
        assert "先检查空窗口边界" in prompt2              # 种子受熏进入下一次 7B 输入
        assert r2["trace"]["seed_ids"]
        assert dl2.audit.verify()["ok"] is True
        h = dl2.health()
        assert h["heartbeats"]["audit"]["ok"] is True
        assert (sd / "audit.jsonl").exists() and (sd / "checkpoints").exists()
        assert (sd / "traces.jsonl").exists() and (sd / "seed_usage.jsonl").exists()


def test_route_exec_consistency_matrix():
    f = DigitalLifeRuntime.route_exec_consistent
    assert f({"route": "cloud", "cloud_packet": {"cloud_calls": 1}})["consistent"] is True
    assert f({"route": "cloud", "cloud_packet": {}})["consistent"] is False
    assert f({"route": "code_sandbox", "exec": {"tool": "run_code"}})["consistent"] is True
    assert f({"route": "search", "exec": {"tool": "search"}})["consistent"] is True
    assert f({"route": "search", "exec": {"tool": "none"}})["consistent"] is False
    assert f({"route": "no_tool", "exec": {"tool": "none"}, "cloud_packet": {}})["consistent"] is True
    assert f({"route": "no_tool", "exec": {"tool": "none"},
              "cloud_packet": {"cloud_calls": 1}})["consistent"] is False
    assert f({"route": "cloud", "safety_gate": {"halt": True}})["consistent"] is True