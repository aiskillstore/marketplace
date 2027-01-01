# -*- coding: utf-8 -*-
"""v7.53 开卷双观点复核轻量单选题协议单测。"""
from __future__ import annotations

import json
from pathlib import Path

from xiaoyuan_brain import local_openbook_tool as ob
from xiaoyuan_brain.flex_runtime import FlexRuntime

ROOT = Path(__file__).resolve().parents[1]
DEV = ROOT / "data" / "local_brain" / "v744_real_openbook_240" / "dev_open.jsonl"


class _ViewsBrain:
    def __init__(self):
        self.tasks = []

    def act(self, task, self_state=None, seeds=None, system_prompt=None):
        self.tasks.append((dict(task), system_prompt))
        mode = task.get("mode")
        if mode == "closed_choice":
            return {"answer": "", "raw_text": "B. extracting coal", "decision": {"valid": False, "confidence": 0.0}}
        if mode == "verify_choice":
            return {"answer": "", "raw_text": "**C**", "decision": {"valid": False, "confidence": 0.0}}
        return {"answer": "A", "raw_text": "A", "decision": {"valid": True, "confidence": 0.9}}


def _row():
    return dict(json.loads(DEV.read_text(encoding="utf-8").splitlines()[0]))


def test_lightweight_views_closed_and_verify(tmp_path):
    row = _row()
    row["gold_answer"] = "C"
    brain = _ViewsBrain()
    rt = FlexRuntime(brain, tmp_path / "rt_light_views")
    k = {"outer_fallback": False, "strict_format": False, "knowledge_solver": False,
         "openbook_retrieval": "tfidf", "openbook_topk": 2, "openbook_style": "v742",
         "openbook_two_view_debate": True, "openbook_choice_retry": True,
         "openbook_lightweight_views": True}
    r = rt.solve(row, knobs=k)
    assert r["openbook_debate_closed_lightweight"] is True
    assert r["openbook_debate_verify_lightweight"] is True
    assert r["openbook_debate_closed_letter"] == "B"
    assert r["openbook_debate_letter"] == "C"
    assert r["answer"] == "C" and r["success"] is True
    light_calls = [(t.get("mode"), sp) for t, sp in brain.tasks if t.get("mode") in ("closed_choice", "verify_choice")]
    assert [m for m, _ in light_calls] == ["closed_choice", "verify_choice"]
    assert all(sp == ob.CHOICE_ONLY_SYSTEM for _, sp in light_calls)


def test_lightweight_views_off_preserves_default_path(tmp_path):
    class _DefaultBrain:
        def __init__(self):
            self.tasks = []

        def act(self, task, self_state=None, seeds=None, **kw):
            self.tasks.append(dict(task))
            if task.get("prompt", "").startswith("下面是一道单选题"):
                return {"answer": "B", "decision": {"valid": True, "confidence": 0.8}}
            if task.get("prompt", "").startswith("参考资料"):
                return {"answer": "C", "decision": {"valid": True, "confidence": 0.8}}
            return {"answer": "A", "decision": {"valid": True, "confidence": 0.9}}

    row = _row()
    row["gold_answer"] = "C"
    brain = _DefaultBrain()
    rt = FlexRuntime(brain, tmp_path / "rt_default_views")
    k = {"outer_fallback": False, "strict_format": False, "knowledge_solver": False,
         "openbook_retrieval": "tfidf", "openbook_topk": 2, "openbook_style": "v742",
         "openbook_two_view_debate": True, "openbook_choice_retry": True,
         "openbook_lightweight_views": False}
    r = rt.solve(row, knobs=k)
    assert not r.get("openbook_debate_closed_lightweight")
    assert not r.get("openbook_debate_verify_lightweight")
    assert r["answer"] == "C" and r["success"] is True
