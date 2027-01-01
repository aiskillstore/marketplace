# -*- coding: utf-8 -*-
"""v7.12 P1 修复单测：
1) is_placeholder_answer 覆盖「先调用 cloud 工具…」类禁云占位句（v7.11 U4 27/40 漏判的 bug）；
2) 不误伤正常答案/代码；
3) 测试时序脆弱修复（test_external_judge_modes_and_pytest 的超时由 15s → 90s）在此不重复断言，只锁 placeholder 语义。
"""
from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from xiaoyuan_brain.tools import is_placeholder_answer  # noqa: E402


def test_v712_placeholder_catches_cloud_sentences():
    bad = [
        "先调用 cloud 工具检索相关资料与契约，再继续。",
        "先调用cloud工具检索外部信息与裁判。",
        "先调用云端模型核实后再回答。",
        "先调用外脑核验这一题。",
        "先调用工具确认一下。",
        "需要调用 cloud 工具查证后才能作答。",
        "请调用外脑回答。",
    ]
    for s in bad:
        assert is_placeholder_answer(s) is True, s


def test_v712_placeholder_does_not_hit_normal_answers():
    ok = [
        "B",
        "A",
        "答案是 B，因为题干说青蛙卵是透明的。",
        "1+1 等于 2，因为这是最基本的加法。",
        "def add(a, b):\n    return a + b\n",
        "D",
        "",
    ]
    for s in ok:
        assert is_placeholder_answer(s) is False, s


def test_v712_placeholder_still_keeps_old_cases():
    assert is_placeholder_answer("先调用代码沙箱工具运行代码。") is True
    assert is_placeholder_answer("已安全停止：该决策越过边界或无效。") is True
    assert is_placeholder_answer("请调用代码沙箱运行下面的程序") is True
    assert is_placeholder_answer("需要调用外脑检索才能确认") is True