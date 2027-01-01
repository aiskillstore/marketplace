# -*- coding: utf-8 -*-
"""v7.39 Unicode 下标归一 / 新增知识卡 / 化学式 token 边界单测（不调 7B/外脑）。"""
from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from xiaoyuan_brain.local_format_tool import normalize_unicode_subscripts, postprocess_answer
from xiaoyuan_brain.local_knowledge_tool import solve_knowledge


def test_unicode_subscript_normalize_and_postprocess():
    assert normalize_unicode_subscripts("H₂O") == "H2O"
    assert normalize_unicode_subscripts("C₆H₁₂O₆") == "C6H12O6"
    p = "格式训练：请按格式作答：水的化学式是什么？把答案写成“答案：X”的格式，只回答这一句。"
    assert postprocess_answer({"prompt": p}, "答案：H₂O", unicode_norm=True) == "答案：H2O"
    assert postprocess_answer({"prompt": p}, "答案：H₂O", unicode_norm=False) == "答案：H₂O"


def test_knowledge_new_rules_and_formula_boundary():
    assert solve_knowledge({"prompt": "综合题：一个标准大气压约等于多少毫米汞柱？ A 760 B 76 C 7600 D 1013。只回答选项字母。"}) == "A"
    assert solve_knowledge({"prompt": "综合题：成年身体通常有多少块骨头？ A 106 B 306 C 406 D 206。只回答选项字母。"}) == "D"
    # O2 不应命中 CO2（token 边界）
    assert solve_knowledge({"prompt": "综合题：氧气的化学式是什么？ A H2O B CO2 C O2 D O。只回答选项字母。"}) == "C"
    assert solve_knowledge({"prompt": "综合题：二氧化碳的化学式是什么？ A CO B H2O C O2 D CO2。只回答选项字母。"}) == "D"
