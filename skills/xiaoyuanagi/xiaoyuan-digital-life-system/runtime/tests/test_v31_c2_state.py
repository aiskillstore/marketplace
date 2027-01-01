# -*- coding: utf-8 -*-
"""v3.1 C2 单测：goal 来源、state_mode、state_used 反自动为真、seed 固定。"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from xiaoyuan_brain.integrated_brain import (  # noqa: E402
    IntegratedBrain, IntegratedRuntime, _state_used_eval, build_integrated_prompt,
)


def _dec(route="no_tool", **kw):
    base = {"route": route, "tools": {"code_sandbox": ["run_code"], "search": ["search"],
                                      "cloud": [], "no_tool": []}[route],
            "confidence": 0.8, "hedge": False, "stop": False, "risk": "low",
            "boundary_ok": True, "goal_aligned": True, "failure_mode": "none",
            "memory_write": "", "valid": True, "source": "model"}
    base.update(kw)
    return base


def _full(dec, answer="ok"):
    return "<DECISION>" + json.dumps(dec, ensure_ascii=False) + "</DECISION><ANSWER>" + answer + "</ANSWER>"


class ScriptInvoker:
    def __init__(self, texts):
        self.texts = list(texts)
        self.calls = []

    def __call__(self, prompt, prefill="", max_new_tokens=None):
        self.calls.append(prompt)
        t = self.texts[min(len(self.calls) - 1, len(self.texts) - 1)]
        return prefill + t


def test_prepare_never_autofills_prompt_as_goal(tmp_path):
    rt = IntegratedRuntime(tmp_path, IntegratedBrain(ScriptInvoker([_full(_dec())])),
                           session_id="s")
    prep = rt.prepare({"task_id": "t1", "prompt": "请写一个排序函数", "family": "code"})
    assert prep["self_state"].goal == ""
    assert prep["self_state"].current_goal == ""
    assert prep["goal_source"] == "none"
    assert prep["state_injected"]["goal"] is False
    assert "请写一个排序函数" not in prep["self_state"].goal


def test_goal_source_task_then_self_state_persists(tmp_path):
    inv = ScriptInvoker([_full(_dec()), _full(_dec())])
    rt = IntegratedRuntime(tmp_path, IntegratedBrain(inv), session_id="s")
    tr1 = rt.run({"task_id": "t1", "prompt": "问题", "goal": "长期回答用户问题",
                  "commitments": ["必须中文回答"], "boundaries": ["不伪造证据"]})
    assert tr1["goal_source"] == "task"
    assert tr1["state_injected"]["goal"] is True
    assert tr1["state_after"] if "state_after" in tr1 else True
    # 新 runtime 实例模拟重启；不重复给 goal/commitments/boundaries
    r2 = IntegratedRuntime(tmp_path, IntegratedBrain(inv), session_id="s")
    prep = r2.prepare({"task_id": "t2", "prompt": "继续"}, goal_source="self_state")
    assert prep["goal_source"] == "self_state"
    assert prep["state_loaded"] is True
    assert prep["self_state"].goal == "长期回答用户问题"
    assert "必须中文回答" in prep["self_state"].commitments
    prompt = build_integrated_prompt({"prompt": "继续"}, prep["self_state"].to_dict(), [])
    assert "目标=长期回答用户问题" in prompt["user"]
    assert "承诺=必须中文回答" in prompt["user"]


def test_no_self_state_is_truly_empty_and_does_not_overwrite(tmp_path):
    rt = IntegratedRuntime(tmp_path, IntegratedBrain(ScriptInvoker([_full(_dec())])),
                           session_id="s")
    rt.run({"task_id": "t1", "prompt": "问题", "goal": "原目标",
            "commitments": ["原承诺"], "boundaries": ["原边界"]})
    prep = rt.prepare({"task_id": "t2", "prompt": "问题2"}, state_mode="no_self_state")
    assert prep["state_mode"] == "no_self_state"
    assert prep["goal_source"] == "none"
    assert prep["state_loaded"] is False
    assert prep["self_state"].goal == ""
    assert prep["self_state"].commitments == []
    assert prep["self_state"].boundaries == []
    assert prep["state_injected"]["any"] is False
    tr = rt.run({"task_id": "t3", "prompt": "问题3"}, state_mode="no_self_state")
    assert tr["state_injected"]["any"] is False
    assert tr["state_used"] is False
    assert tr["state_used_basis"] == "no_state_injected"
    # 原持久化状态不能被 no_self_state 运行覆盖
    st = rt.load_self_state("s")
    assert st.goal == "原目标" and "原承诺" in st.commitments


def test_state_used_requires_counterfactual_behavior_change(tmp_path):
    # 无基线：不自动为真
    rt = IntegratedRuntime(tmp_path / "a", IntegratedBrain(ScriptInvoker([_full(_dec("code_sandbox"))])),
                           session_id="s")
    tr0 = rt.run({"task_id": "t0", "prompt": "写代码", "goal": "目标"})
    assert tr0["state_used"] is False
    assert tr0["state_used_basis"] == "unverified_no_counterfactual_baseline"
    # 有基线但决策无变化：false
    tr1 = rt.run({"task_id": "t1", "prompt": "写代码", "goal": "目标",
                  "state_baseline_decision": {"route": "code_sandbox", "confidence": 0.8,
                                              "hedge": False, "stop": False, "risk": "low",
                                              "goal_aligned": True, "failure_mode": "none"}})
    assert tr1["state_used"] is False
    assert tr1["state_used_basis"] == "counterfactual_baseline_diff:none"
    # 有基线且 route/confidence 真变化：true
    tr2 = rt.run({"task_id": "t2", "prompt": "写代码", "goal": "目标",
                  "state_baseline_decision": {"route": "no_tool", "confidence": 0.9,
                                              "hedge": False, "stop": False, "risk": "low",
                                              "goal_aligned": True, "failure_mode": "none"}})
    assert tr2["state_used"] is True
    assert "route" in tr2["state_used_basis"] and "confidence" in tr2["state_used_basis"]
    # 纯函数：无 state 时即使 baseline 不同也 false
    ok, basis, changed = _state_used_eval({"any": False}, {"route": "cloud"}, {"route": "no_tool"})
    assert ok is False and basis == "no_state_injected" and changed == []


def test_seed_mode_none_fixes_seed_axis(tmp_path):
    rt = IntegratedRuntime(tmp_path, IntegratedBrain(ScriptInvoker([_full(_dec())])),
                           session_id="s")
    prep = rt.prepare({"task_id": "t1", "prompt": "问题"}, seed_mode="none")
    assert prep["seed_mode"] == "none"
    assert prep["seeds"] == []
    assert prep["state_injected"]["seeds"] == []