# -*- coding: utf-8 -*-
"""v7.5：本地证据检索（LocalFactIndex）合同测试。"""
from __future__ import annotations

from xiaoyuan_brain.local_retrieval import LocalFactIndex, load_facts, tokenize


def test_tokenize_filters_stopwords_and_short():
    toks = tokenize("What is the source of energy for physical cycles on Earth?")
    assert "source" in toks and "energy" in toks and "physical" in toks
    assert "the" not in toks and "is" not in toks and "a" not in toks
    assert tokenize("") == []


def test_load_facts_strips_quotes(tmp_path):
    p = tmp_path / "facts.txt"
    p.write_text('"A bee is a pollinating animal"\n\n""\n"x"\n"Water boils at 100 C"\n', encoding="utf-8")
    facts = load_facts(p)
    assert facts == ["A bee is a pollinating animal", "Water boils at 100 C"]


def test_search_returns_most_relevant_fact():
    idx = LocalFactIndex([
        "A bee is a pollinating animal",
        "An electrical conductor is a vehicle for the flow of electricity",
        "Water freezes at zero degrees Celsius",
    ])
    hits = idx.search("which animal helps pollinate flowers bee", k=1)
    assert hits and hits[0][0] == 0 and hits[0][2] > 0


def test_search_empty_or_zero_k_is_safe():
    idx = LocalFactIndex(["fact one about sound waves", "fact two about magnets"])
    assert idx.search("", k=3) == []
    assert idx.search("sound waves", k=0) == []
    assert len(idx) == 2
    assert LocalFactIndex([]).search("anything", k=3) == []


def test_search_deterministic_and_bounded():
    idx = LocalFactIndex([f"sound wave fact number {i} about energy" for i in range(10)])
    a = idx.search("sound wave energy", k=3)
    b = idx.search("sound wave energy", k=3)
    assert a == b and len(a) <= 3


def test_openbook_fact_file_if_present():
    from pathlib import Path
    p = Path(__file__).resolve().parents[1] / "data/local_brain/calibration/obqa_openbook_facts.txt"
    if not p.exists():
        return
    idx = LocalFactIndex.from_file(p)
    assert len(idx) > 1000
    hits = idx.search("which instrument measures temperature thermometer heat", k=3)
    assert len(hits) == 3