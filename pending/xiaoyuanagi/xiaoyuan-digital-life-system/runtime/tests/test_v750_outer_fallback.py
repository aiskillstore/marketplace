# -*- coding: utf-8 -*-
"""v7.50 内外脑协同 harness 单测：outer knob 必须穿过 PURE_LOCAL 进入评测栈。"""
from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "experiments"))

import v750_spiral_rounds as v750


def test_outer_knobs_propagate_through_open_knobs_from():
    cur = {"outer_fallback": True, "outer_threshold": 0.95,
           "outer_strict_prompt": True, "openbook_topk": 2,
           "openbook_retrieval": "tfidf", "openbook_two_view_debate": True}
    k = v750.open_knobs_from(cur)
    assert k["outer_fallback"] is True
    assert k["outer_threshold"] == 0.95
    assert k["outer_strict_prompt"] is True
    assert k["outer_keep_local_if_formatted"] is False
    assert k["outer_skip_if_code_verified"] is True
    assert k["openbook_topk"] == 2 and k["openbook_two_view_debate"] is True


def test_outer_knobs_off_stays_off():
    k = v750.open_knobs_from({"outer_fallback": False})
    assert k["outer_fallback"] is False
    assert k["outer_threshold"] == 0.95