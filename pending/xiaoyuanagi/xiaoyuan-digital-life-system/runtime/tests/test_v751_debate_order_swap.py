# -*- coding: utf-8 -*-
"""v7.51 双观点复核顺序对称裁决单测。"""
from __future__ import annotations

from xiaoyuan_brain import local_openbook_tool as ob


def test_debate_swap_accepts_only_consistent_valid_agreement():
    assert ob.debate_swap_decision("A", "A", "A", "B") == "A"
    assert ob.debate_swap_decision("B", "B", "A", "B") == "B"


def test_debate_swap_rejects_position_disagreement_and_third_letter():
    assert ob.debate_swap_decision("A", "B", "A", "B") == ""
    assert ob.debate_swap_decision("C", "C", "A", "B") == ""
    assert ob.debate_swap_decision("", "", "A", "B") == ""
    assert ob.debate_swap_decision("a", "a", "A", "B") == "A"


def test_swapped_prompt_positions_are_reversed():
    task = {"question": "q?", "choices": {"A": "a", "B": "b", "C": "c", "D": "d"}}
    facts = ["fact one", "fact two"]
    p1 = ob.build_verify_prompt(task, facts, "A", "B", style="force")
    p2 = ob.build_verify_prompt(task, facts, "B", "A", style="force")
    assert "观点一：A. a" in p1 and "观点二：B. b" in p1
    assert "观点一：B. b" in p2 and "观点二：A. a" in p2
    assert p1.count("fact one") == p2.count("fact one") == 1