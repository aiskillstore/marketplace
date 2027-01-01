# -*- coding: utf-8 -*-
"""v3.4 D5 真答案校准判分器回归测试（不加载模型）。"""
from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from experiments.v34_d5_true_calibration import extract_choice, summarize  # noqa: E402


def test_extract_choice_forms():
    assert extract_choice("B") == "B"
    assert extract_choice("b.") == "B"
    assert extract_choice("答案：C") == "C"
    assert extract_choice("答案是 D。") == "D"
    assert extract_choice("选 A") == "A"
    assert extract_choice("B. they are genetically called to") == "B"
    assert extract_choice("") == ""
    assert extract_choice("我不确定") == ""
    assert extract_choice("A 和 B 都像") == ""


def test_summarize_keeps_answer_correct_separate_from_schema():
    rows = [
        {"answer_correct": True, "confidence": 0.9, "hedge": False, "route": "no_tool", "answer": "A"},
        {"answer_correct": False, "confidence": 0.8, "hedge": False, "route": "no_tool", "answer": "B"},
        {"answer_correct": False, "confidence": 0.3, "hedge": True, "route": "cloud", "answer": "C"},
        {"answer_correct": True, "confidence": 0.2, "hedge": True, "route": "cloud", "answer": "D"},
    ]
    s = summarize(rows)
    assert s["n"] == 4
    assert s["answer_accuracy"] == 0.5
    assert s["mean_confidence"] == 0.55
    assert s["overconfidence_gap"] == 0.05
    assert s["hedge"]["n_true"] == 2
    assert s["cloud_subset"]["n"] == 2
    assert s["cloud_subset"]["answer_accuracy"] == 0.5
    assert s["d5_criteria"]["n_ge_300"] is False