# -*- coding: utf-8 -*-
"""v7.44 open-book 低覆盖事实门控与组合臂单测。"""
from __future__ import annotations

import json
from pathlib import Path

from xiaoyuan_brain import local_openbook_tool as ob
from xiaoyuan_brain.flex_runtime import FlexRuntime

ROOT = Path(__file__).resolve().parents[1]
DEV = ROOT / "data" / "local_brain" / "v744_real_openbook_240" / "dev_open.jsonl"


class _FakeBrain:
    """开卷 prompt 返回空；闭卷/门控后的 prompt 返回 B。"""

    def __init__(self):
        self.calls = []

    def act(self, task, self_state=None, seeds=None):
        p = str(task.get("prompt") or "")
        self.calls.append(p)
        if p.startswith("参考资料"):
            return {"answer": "", "decision": {"valid": False, "confidence": 0.0}}
        return {"answer": "B", "decision": {"valid": True, "confidence": 0.9}}


def _row():
    return dict(json.loads(DEV.read_text(encoding="utf-8").splitlines()[0]))


def test_stem_coverage_basic():
    t = {"question": "which gas do plants absorb"}
    assert ob.stem_coverage(t, []) == 0.0
    assert ob.stem_coverage(t, ["plants absorb carbon dioxide gas"]) > 0.5
    assert ob.stem_coverage(t, ["the sun sets once per day"]) == 0.0


def test_fact_gate_skips_low_coverage_facts(tmp_path):
    row = _row()
    row["gold_answer"] = "B"
    fb = _FakeBrain()
    rt = FlexRuntime(fb, tmp_path / "rt_gate")
    k = {"outer_fallback": False, "strict_format": False, "knowledge_solver": False,
         "openbook_retrieval": "tfidf", "openbook_topk": 3, "openbook_style": "v742",
         "openbook_fact_gate": 0.99}
    r = rt.solve(row, knobs=k)
    assert r["openbook_fact_gate_skipped"] is True
    assert r["success"] is True and r["answer"] == "B"
    assert len(fb.calls) == 1 and fb.calls[0].startswith("下面是一道单选题")


def test_force_plus_empty_closed_fallback_combo(tmp_path):
    row = _row()
    row["gold_answer"] = "B"
    fb = _FakeBrain()
    rt = FlexRuntime(fb, tmp_path / "rt_combo")
    k = {"outer_fallback": False, "strict_format": False, "knowledge_solver": False,
         "openbook_retrieval": "tfidf", "openbook_topk": 3, "openbook_style": "force",
         "openbook_empty_fallback_closed": True, "openbook_two_view_debate": False}
    r = rt.solve(row, knobs=k)
    assert any("即使不确定也不要留空" in c for c in fb.calls)
    assert r["openbook_fallback_closed_called"] is True
    assert r["success"] is True and r["answer"] == "B"