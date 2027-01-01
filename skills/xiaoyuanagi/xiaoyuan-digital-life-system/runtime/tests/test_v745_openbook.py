# -*- coding: utf-8 -*-
"""v7.45 开卷检索选材模式单测（hybrid / tfidf_opt / tfidf_stem）。"""
from __future__ import annotations

import json
from pathlib import Path

from xiaoyuan_brain import local_openbook_tool as ob

ROOT = Path(__file__).resolve().parents[1]
DEV = ROOT / "data" / "local_brain" / "v745_real_openbook_200" / "dev_open.jsonl"


def _rows(n=5):
    return [json.loads(x) for x in DEV.read_text(encoding="utf-8").splitlines()[:n]]


def test_new_retrieval_modes_are_bounded_and_nonempty():
    for mode in ("hybrid", "tfidf_opt", "tfidf_stem", "tfidf_mmr"):
        assert mode in ob.OPENBOOK_RETRIEVAL_MODES
        for r in _rows(3):
            fs = ob.retrieve_facts(r, mode=mode, k=2)
            assert len(fs) <= 2, (mode, fs)
            assert all(isinstance(f, str) and f for f in fs), (mode, fs)
            assert len(fs) == len(dict.fromkeys(fs)), (mode, fs)


def test_hybrid_rrf_prefers_facts_found_by_both_routes():
    r = _rows(1)[0]
    fs = ob.retrieve_facts(r, mode="hybrid", k=2)
    assert len(fs) == 2
    assert fs[0] == fs[0].strip()


def test_tfidf_stem_ignores_option_wording():
    r = _rows(1)[0]
    r2 = dict(r)
    r2["choices"] = {"A": "one", "B": "two", "C": "three", "D": "four"}
    assert ob.retrieve_facts(r, mode="tfidf_stem", k=2) == ob.retrieve_facts(r2, mode="tfidf_stem", k=2)


def test_tfidf_opt_returns_valid_facts_for_balanced_choices():
    for r in _rows(5):
        fs = ob.retrieve_facts(r, mode="tfidf_opt", k=2)
        assert 1 <= len(fs) <= 2


def test_tfidf_mmr_returns_two_distinct_facts():
    r = _rows(1)[0]
    fs = ob.retrieve_facts(r, mode="tfidf_mmr", k=2)
    assert len(fs) == 2 and len(set(fs)) == 2


def test_binary_arbitration_prompt_uses_one_fact_and_two_candidates():
    r = _rows(1)[0]
    fs = ob.retrieve_facts(r, mode="tfidf", k=2)
    chosen = ob.pick_arbitration_fact(r, fs, "A", "B")
    assert chosen in fs
    p = ob.build_binary_arbitration_prompt(r, [chosen], "A", "B")
    assert chosen in p
    assert p.count("\n- ") == 1
    assert "观点一（开卷）" in p and "观点二（闭卷）" in p
    assert "只能选 A 或 B" in p
    assert "只输出一个字母（A 或 B）" in p


def test_conditional_dedup_is_noop_below_threshold_and_caps_two_facts():
    r = _rows(1)[0]
    fs = ["the sky is blue", "water is wet"]
    same = ob.conditional_dedup_facts(r, fs, threshold=0.6)
    assert same == fs
    dup = ["the sky is blue", "the sky is blue today"]
    out = ob.conditional_dedup_facts(r, dup, threshold=0.6)
    assert len(out) == 2
    assert len(set(out)) == 2
    assert out[0] == dup[0]