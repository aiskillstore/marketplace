# -*- coding: utf-8 -*-
"""v7.55 外脑主算单测：openbook_outer_primary=true 时内脑7B不计算，外脑直接作答。"""
from __future__ import annotations

import json
from pathlib import Path

from xiaoyuan_brain.flex_runtime import FlexRuntime

ROOT = Path(__file__).resolve().parents[1]
DEV = ROOT / "data" / "local_brain" / "v744_real_openbook_240" / "dev_open.jsonl"


class _NoCallBrain:
    def __init__(self):
        self.calls = 0

    def act(self, task, self_state=None, seeds=None, system_prompt=None):
        self.calls += 1
        return {"answer": "A", "decision": {"valid": True, "confidence": 0.8}}


class _OkCloud:
    def __init__(self, ans="C"):
        self.ans = ans
        self.calls = 0

    def propose_text(self, question, max_tokens=120):
        self.calls += 1
        return {"ok": True, "answer": self.ans, "latency_s": 0.01, "model": "fake", "cached": False}


class _ErrCloud(_OkCloud):
    def propose_text(self, question, max_tokens=120):
        self.calls += 1
        return {"ok": False, "answer": "", "error": "fake_error", "latency_s": 0.01, "model": "fake"}


def _row():
    return dict(json.loads(DEV.read_text(encoding="utf-8").splitlines()[0]))


def test_outer_primary_skips_inner_7b_and_uses_outer(tmp_path):
    row = _row()
    row["gold_answer"] = "C"
    brain, cloud = _NoCallBrain(), _OkCloud("C")
    rt = FlexRuntime(brain, tmp_path / "rt_outer_primary", cloud_tool=cloud)
    k = {"openbook_outer_primary": True, "outer_strict_prompt": True,
         "openbook_retrieval": "tfidf", "openbook_topk": 2, "openbook_style": "v742"}
    r = rt.solve(row, knobs=k)
    assert brain.calls == 0
    assert cloud.calls == 1
    assert r["source"] == "outer_primary"
    assert r["outer_called"] is True and r["outer_ok"] is True
    assert r["inner_7b_called"] is False
    assert r["success"] is True and r["answer"] == "C"


def test_outer_primary_falls_back_to_local_on_outer_error(tmp_path):
    row = _row()
    row["gold_answer"] = "A"
    brain, cloud = _NoCallBrain(), _ErrCloud()
    rt = FlexRuntime(brain, tmp_path / "rt_outer_primary_fb", cloud_tool=cloud)
    k = {"openbook_outer_primary": True, "outer_strict_prompt": True,
         "openbook_retrieval": "tfidf", "openbook_topk": 2, "openbook_style": "v742",
         "openbook_two_view_debate": False, "openbook_choice_retry": False}
    r = rt.solve(row, knobs=k)
    assert cloud.calls == 1 and brain.calls >= 1
    assert r.get("outer_primary_fallback_local") is True
    assert r["source"] == "local_7b"
    assert r["success"] is True and r["answer"] == "A"
