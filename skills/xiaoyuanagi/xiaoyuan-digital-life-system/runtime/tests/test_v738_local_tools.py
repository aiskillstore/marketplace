# -*- coding: utf-8 -*-
"""v7.38 新增本地知识卡 / 扩展逻辑 / 幂次解析单测（不调用 7B/外脑）。"""
from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from xiaoyuan_brain.local_knowledge_tool import solve_knowledge
from xiaoyuan_brain.local_logic_tool import solve_logic
from xiaoyuan_brain.tool_planner import calc_power


def test_knowledge_card_basic_and_co2_option_boundary():
    p = "水的化学式是什么？ A CO2 B O2 C NaCl D H2O。只回答选项字母。"
    assert solve_knowledge({"prompt": p}) == "D"
    p2 = "人体最大的器官是什么？ A 肝脏 B 肺 C 皮肤 D 心脏。只回答选项字母。"
    assert solve_knowledge({"prompt": p2}) == "C"
    # CO2 中的 C 不应被当作选项标记；未知题返回 None 交给 7B。
    assert solve_knowledge({"prompt": "以下说法正确的是？ A CO2 是氧气 B 水是油 C 冰是热 D 以上都不对。只回答选项字母。"}) is None


def test_logic_extended_relative_day_queue_and_blue_ball():
    day = "如果昨天是星期三，那么后天是星期几？只回答中文星期。"
    assert solve_logic({"prompt": day}, extended=True) == "星期六"
    assert solve_logic({"prompt": day}, extended=False) is None
    q = "12 个人排成一队，小明前面有 4 人，小明后面有几人？只回答数字。"
    assert solve_logic({"prompt": q}, extended=True) == "7"
    blue = "袋中有 5 个红球和 3 个蓝球，不看颜色至少摸出几个球才能保证有蓝球？只回答数字。"
    assert solve_logic({"prompt": blue}, extended=True) == "6"
    assert solve_logic({"prompt": blue}, extended=False) is None


def test_calc_power_star_and_chinese_power():
    assert calc_power("请用计算工具计算 (4**4 - 6) 并只回答数字。") == "250"
    assert calc_power("请用 Python 计算 (8 的 2 次方 - 13) 并只回答数字。") == "51"
