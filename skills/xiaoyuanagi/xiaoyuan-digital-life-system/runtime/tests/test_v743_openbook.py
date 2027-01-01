# -*- coding: utf-8 -*-
"""v7.43 local_openbook_tool + FlexRuntime open-book knobs 单测。"""
from __future__ import annotations

import json
from pathlib import Path

from xiaoyuan_brain import local_openbook_tool as ob
from xiaoyuan_brain.flex_runtime import FlexRuntime


ROOT = Path(__file__).resolve().parents[1]
DEV = ROOT / "data" / "local_brain" / "v743_real_openbook_240" / "dev_open.jsonl"


class _FakeBrain:
    """闭卷 prompt 返回 B；开卷 prompt（含参考资料）返回空，用来测空答闭卷兜底。"""

    def __init__(self):
        self.calls = []

    def act(self, task, self_state=None, seeds=None):
        p = str(task.get("prompt") or "")
        self.calls.append(p)
        if p.startswith("参考资料"):
            return {"answer": "", "decision": {"valid": False, "confidence": 0.0}}
        return {"answer": "B", "decision": {"valid": True, "confidence": 0.9}}


def _row():
    return json.loads(DEV.read_text(encoding="utf-8").splitlines()[0])


def test_retrieval_and_baseline_prompt_reproducible():
    row = _row()
    facts = ob.retrieve_facts(row, mode="tfidf", k=3)
    assert facts == row["openbook_facts"]
    assert ob.build_open_prompt(row, facts, style="v742") == row["prompt"]
    b = ob.BM25Index(ob.load_facts(ob.default_facts_path()))
    assert len(b) == 1326
    r1 = b.search(str(row["question"]) + " " + " ".join(row["choices"].values()), k=3)
    r2 = b.search(str(row["question"]) + " " + " ".join(row["choices"].values()), k=3)
    assert len(r1) == 3 and [x[0] for x in r1] == [x[0] for x in r2]


def test_extract_letter_and_rotation_roundtrip():
    assert ob.extract_letter(" B ") == "B"
    assert ob.extract_letter("") == ""
    row = _row()
    for sh in (1, 2, 3):
        rt = ob.rotate_task(row, sh)
        # 原 gold 选项文本在旋转题里的新标签
        moved = {v: k for k, v in rt["choices"].items()}[row["choices"][row["gold_answer"]]]
        assert ob.unrotate_letter(moved, sh) == row["gold_answer"]
    assert ob.unrotate_letter("", 1) == ""


def test_lexical_choice_uses_fact_overlap():
    task = {"question": "q", "choices": {"A": "red apple", "B": "blue ocean",
                                         "C": "green leaf", "D": "black coal"}}
    assert ob.lexical_choice(task, ["the ocean is blue and deep"]) == "B"
    assert ob.lexical_choice(task, ["nothing matches here"]) == ""


def test_runtime_empty_fallback_closed(tmp_path):
    row = _row()
    row = dict(row)
    row["gold_answer"] = "B"
    fb = _FakeBrain()
    rt = FlexRuntime(fb, tmp_path / "rt")
    base_k = {"outer_fallback": False, "strict_format": False, "knowledge_solver": False,
              "openbook_retrieval": "tfidf", "openbook_topk": 3, "openbook_style": "v742",
              "openbook_empty_fallback_closed": False}
    r0 = rt.solve(row, knobs=base_k)
    assert r0["success"] is False
    assert not r0.get("openbook_fallback_closed_called")
    cand_k = dict(base_k, openbook_empty_fallback_closed=True)
    r1 = rt.solve(row, knobs=cand_k)
    assert r1["success"] is True
    assert r1["openbook_fallback_closed_called"] is True
    assert r1["answer"] == "B"
    assert r1["source"] == "local_7b_openbook_closed_fallback"


def test_runtime_force_style_builds_prompt(tmp_path):
    row = dict(_row())
    row["gold_answer"] = "B"
    fb = _FakeBrain()
    rt = FlexRuntime(fb, tmp_path / "rt2")
    k = {"outer_fallback": False, "strict_format": False, "knowledge_solver": False,
         "openbook_retrieval": "tfidf", "openbook_topk": 3, "openbook_style": "force",
         "openbook_empty_fallback_closed": False}
    r = rt.solve(row, knobs=k)
    assert r["openbook_style"] == "force"
    assert any("即使不确定也不要留空" in c for c in fb.calls)
    assert r["success"] is False  # fake brain still returns empty on open prompt