# -*- coding: utf-8 -*-
"""v6.12 单测：逐项排除草稿解析与一致性/题面覆盖校验（不读 gold）。"""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from xiaoyuan_brain.process_verifier import parse_draft, score_grounding  # noqa: E402

GOOD = """A: 排除 - 鸟迁徙是基因本能，不是被孩子要求
B: 排除 - 选项说孩子要求不合常理
C: 排除 - 幸福不是迁徙原因
D: 保留 - 说是每年自己决定，但题干强调本能
最终答案：D"""


def test_parse_good_inconsistent():
    d = parse_draft(GOOD)
    assert d["format_ok"] is True
    assert d["final"] == "D" and d["n_retained"] == 1 and d["one_retained"] is True
    # 保留 D 但理由像排除 → 结构一致（保留==最终答案）；语义矛盾属于上层置信头特征，这里只管结构
    assert d["consistent"] is True


def test_parse_consistent_and_mismatch():
    txt = "A: 保留 - migration is instinctive\nB: 排除 - children do not ask\nC: 排除 - not happiness\nD: 排除 - not decide\n最终答案：A"
    d = parse_draft(txt)
    assert d["format_ok"] and d["consistent"] and d["final"] == "A" and d["retained"] == ["A"]

    txt2 = txt.replace("最终答案：A", "最终答案：C")
    d2 = parse_draft(txt2)
    assert d2["format_ok"] and not d2["consistent"] and d2["final"] == "C"
    g = score_grounding(d, {"A": "they are genetically called to", "B": "their children ask",
                           "C": "important to happiness", "D": "decide each year"},
                        "When birds migrate south for the winter")
    assert 0.0 <= g["grounding"] <= 1.0 and g["reason_len"] > 0


def test_parse_bad_formats():
    # 缺行
    d = parse_draft("A: 排除 - x\nB: 排除 - y\nC: 保留 - z\n最终答案：C")
    assert d["format_ok"] is False and d["consistent"] is False
    # 没有最终答案
    d2 = parse_draft("A: 保留 - x\nB: 排除 - y\nC: 排除 - z\nD: 排除 - w")
    assert d2["format_ok"] is False and d2["final"] == ""
    # 多保留 → 结构不一致
    d3 = parse_draft("A: 保留 - because instinct\nB: 保留 - because children\nC: 排除 - not happiness\nD: 排除 - not decide\n最终答案：A")
    assert d3["format_ok"] and d3["n_retained"] == 2 and not d3["consistent"]
    # 空理由 → 格式坏
    d4 = parse_draft("A: 保留 - \nB: 排除 - y\nC: 排除 - z\nD: 排除 - w\n最终答案：A")
    assert d4["format_ok"] is False and "A" in d4["reasons_empty"]
    # 拼音/中文理由也允许（无实词时 grounding 0）
    d5 = parse_draft("A: 保留 - 因为本能\nB: 排除 - 不对\nC: 排除 - 不对\nD: 排除 - 不对\n最终答案：A")
    assert d5["format_ok"] and d5["consistent"]