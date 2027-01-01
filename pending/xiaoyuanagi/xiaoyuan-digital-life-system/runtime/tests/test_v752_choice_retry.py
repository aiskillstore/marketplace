# -*- coding: utf-8 -*-
"""v7.52 开卷空答轻量单选题通道单测。"""
from __future__ import annotations

import json
from pathlib import Path

from xiaoyuan_brain import local_openbook_tool as ob
from xiaoyuan_brain.flex_runtime import FlexRuntime

ROOT = Path(__file__).resolve().parents[1]
DEV = ROOT / "data" / "local_brain" / "v744_real_openbook_240" / "dev_open.jsonl"


class _EmptyThenChoiceBrain:
    def __init__(self):
        self.tasks = []

    def act(self, task, self_state=None, seeds=None, system_prompt=None):
        self.tasks.append((dict(task), system_prompt))
        if task.get("mode") == "choice_only":
            return {"answer": "", "raw_text": "ANSWER: B", "decision": {"valid": False, "confidence": 0.0}}
        return {"answer": "", "decision": {"valid": False, "confidence": 0.5}}


def _row():
    return dict(json.loads(DEV.read_text(encoding="utf-8").splitlines()[0]))


def test_extract_choice_letter_ignores_words_and_accepts_standalone():
    assert ob.extract_choice_letter("B") == "B"
    assert ob.extract_choice_letter("C. extracting coal") == "C"
    assert ob.extract_choice_letter("The answer is B") == "B"
    assert ob.extract_choice_letter("ANSWER: B") == "B"
    assert ob.extract_choice_letter("<ANSWER>D</ANSWER>") == "D"
    assert ob.extract_choice_letter('{"route":"no_tool","confidence":0.8,,,,,') == ""


def test_choice_retry_recovers_empty_with_light_system_prompt(tmp_path):
    row = _row()
    row["gold_answer"] = "B"
    brain = _EmptyThenChoiceBrain()
    rt = FlexRuntime(brain, tmp_path / "rt_choice_retry")
    k = {"outer_fallback": False, "strict_format": False, "knowledge_solver": False,
         "openbook_retrieval": "tfidf", "openbook_topk": 2, "openbook_style": "v742",
         "openbook_two_view_debate": False, "openbook_choice_retry": True}
    r = rt.solve(row, knobs=k)
    assert r["openbook_choice_retry_called"] is True
    assert r["openbook_choice_retry_letter"] == "B"
    assert r["source"] == "local_7b_openbook_choice_retry"
    assert r["success"] is True and r["answer"] == "B"
    second = brain.tasks[1]
    assert second[0].get("mode") == "choice_only"
    assert second[1] == ob.CHOICE_ONLY_SYSTEM


def test_choice_retry_does_not_trigger_when_first_answer_nonempty(tmp_path):
    class _OkBrain:
        def act(self, task, self_state=None, seeds=None, **kw):
            return {"answer": "A", "decision": {"valid": True, "confidence": 0.8}}

    row = _row()
    row["gold_answer"] = "A"
    rt = FlexRuntime(_OkBrain(), tmp_path / "rt_no_retry")
    k = {"outer_fallback": False, "strict_format": False, "knowledge_solver": False,
         "openbook_retrieval": "tfidf", "openbook_topk": 2, "openbook_style": "v742",
         "openbook_two_view_debate": False, "openbook_choice_retry": True}
    r = rt.solve(row, knobs=k)
    assert not r.get("openbook_choice_retry_called")
    assert r["success"] is True and r["answer"] == "A"