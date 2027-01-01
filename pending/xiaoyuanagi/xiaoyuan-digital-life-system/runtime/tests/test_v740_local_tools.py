# -*- coding: utf-8 -*-
"""v7.40 英文复合数词后处理单测（不调 7B/外脑）。"""
from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from xiaoyuan_brain.local_format_tool import postprocess_answer


def test_english_word_compound_keeps_hyphen_and_underscore():
    p = "新格式题：请只输出一个英文单词，表示数字 21。"
    assert postprocess_answer({"prompt": p}, "twenty-one", unicode_norm=False,
                              english_word_compound=False) == "twenty"
    assert postprocess_answer({"prompt": p}, "twenty_one", unicode_norm=False,
                              english_word_compound=True) == "twenty-one"
    assert postprocess_answer({"prompt": p}, "Twenty-Four", unicode_norm=False,
                              english_word_compound=True) == "twenty-four"
    assert postprocess_answer({"prompt": p}, "twenty one", unicode_norm=False,
                              english_word_compound=True) == "twenty-one"