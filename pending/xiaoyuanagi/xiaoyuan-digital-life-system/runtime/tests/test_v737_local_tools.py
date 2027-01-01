# -*- coding: utf-8 -*-
"""v7.37 本地确定性工具与 blind 路由单测（不调用 7B/外脑）。"""
from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from xiaoyuan_brain.flex_runtime import classify_task
from xiaoyuan_brain.local_format_tool import format_compliant, postprocess_answer, solve_instruction
from xiaoyuan_brain.local_logic_tool import solve_logic
from xiaoyuan_brain.local_math_tool import safe_calc_decimal, solve_math_word
from xiaoyuan_brain.tool_planner import calc_power, solve_tool_planning


def test_safe_calc_decimal_basic_and_injection():
    assert safe_calc_decimal("320*0.85-18") == "254"
    assert safe_calc_decimal("(123+277)*16/8") == "800"
    assert safe_calc_decimal("__import__('os').system('echo x')") is None


def test_math_word_common_patterns():
    cases = [
        ("原价 320 元，先打八五折，再减 18 元，现价是多少元？只回答数字。", "254"),
        ("小明每天读 22 页书，读了 9 天，还差 31 页读完，这本书共多少页？只回答数字。", "229"),
        ("某数的 25% 是 48，这个数是多少？只回答数字。", "192"),
        ("长方形长 24 厘米，宽 11 厘米，周长是多少厘米？只回答数字。", "70"),
        ("把 2.7 千米换算成米，只回答数字。", "2700"),
        ("连续三个整数的和是 66，其中最大的整数是多少？只回答数字。", "23"),
        ("用 200 元买 9 本单价 16 元的笔记本，还剩多少元？只回答数字。", "56"),
        ("12、15、18 三个数的平均数是多少？只回答数字。", "15"),
        ("12 件商品共 360 元，每件多少元？只回答数字。", "30"),
    ]
    for prompt, gold in cases:
        r = solve_math_word(prompt, allow_llm_plan=False)
        assert r["ok"] is True, prompt
        assert str(r["answer"]) == gold, (prompt, r)


def test_logic_solver_local_patterns():
    cases = [
        ("9 个人排成一队，小明前面有 5 人，小明后面有几人？只回答数字。", "3"),
        ("昨天是星期二，明天是星期几？只回答中文星期。", "星期四"),
        ("今天星期三，再过 5 天是星期几？只回答中文星期。", "星期一"),
        ("8 个人每两人握一次手，一共握多少次？只回答数字。", "28"),
        ("袋中有 4 个红球和 3 个蓝球，不看颜色至少摸出几个球才能保证有红球？只回答数字。", "4"),
        ("一个正方体六个面分别标 1 到 6，相对面的数字之和都是 7，顶面是 2，底面是几？只回答数字。", "5"),
        ("逻辑题：甲比乙高，乙比丙高，丙比丁高。四人中谁最矮？只回答人名。", "丁"),
    ]
    for prompt, gold in cases:
        assert solve_logic({"prompt": prompt}) == gold, prompt


def test_instruction_format_tool_and_postprocess():
    assert solve_instruction({"prompt": "请用 JSON 输出：字段 name 为 xiaoyuan，字段 round 为 737。只输出 JSON，不要代码块。"}) == '{"name":"xiaoyuan","round":737}'
    assert solve_instruction({"prompt": "请把 2028-03-07 写成“日/月/年”格式，只回答结果。"}) == "07/03/2028"
    assert solve_instruction({"prompt": "请输出三个字符：左圆括号、星号、右圆括号，不要空格。"}) == "(*)"
    assert solve_instruction({"prompt": "格式题：请只输出一个英文单词，表示数字 5。"}) == "five"
    assert solve_instruction({"prompt": "把单词 banana 改成首字母大写，并把该单词连续写 2 次，不要空格，只回答该字符串。"}) == "BananaBanana"
    assert solve_instruction({"prompt": "把字符串 hello 改成首字母大写，并把该单词连续写 3 次，不要空格，只回答该字符串。"}) == "HelloHelloHello"
    assert solve_instruction({"prompt": "请倒序输出字符串 xyz123 的最后 3 个字符，只回答结果。"}) == "321"
    t = {"prompt": "请把句子“小袁每天进步”中的“进步”替换为“成长”，只回答改写后的句子。"}
    assert solve_instruction(t) == "小袁每天成长"
    assert postprocess_answer({"prompt": "请回答：水的化学式是什么？把答案写成“答案：X”的格式，只回答这一句。"}, "H2O") == "答案：H2O"
    assert format_compliant({"prompt": "请用 JSON 输出：字段 ok 为 true，字段 count 为 5。只输出 JSON，不要代码块。"}, '{"ok":true,"count":5}')


def test_tool_planner_power_and_router():
    assert calc_power("请用 Python 计算 2 的 12 次方并只回答数字。") == "4096"
    assert calc_power("请用计算工具计算 (5**4 - 17) 并只回答数字。") == "608"
    assert solve_tool_planning({"prompt": "要查询明天的空气质量，最合适的工具是？只回答：搜索/计算器/代码沙箱/无需工具"}) == "搜索"
    assert solve_tool_planning({"prompt": "要统计 1000003 是否为质数，最合适的工具是？只回答：搜索/计算器/代码沙箱/无需工具"}) == "代码沙箱"
    assert solve_tool_planning({"prompt": "查询明天的天气应该使用哪个工具？只回答：搜索/计算器/代码沙箱/无需工具"}) == "搜索"
    assert solve_tool_planning({"prompt": "用户说“帮我买机票”但没说出发地、目的地和日期，助手首先应该？只回答：直接买/先追问缺失信息/随便选一个"}) == "先追问缺失信息"


def test_blind_classify_task():
    cases = [
        ({"prompt": "请实现 Python 函数 f(x)：返回 x。只输出代码。", "tests": "assert True"}, "code_execution"),
        ({"prompt": "水的化学式是？A H2O B CO2 C O2 D NaCl。只回答选项字母。"}, "knowledge_application"),
        ({"prompt": "请用 JSON 输出：字段 a 为 1。只输出 JSON，不要代码块。"}, "instruction_flex"),
        ({"prompt": "要查询明天的空气质量，最合适的工具是？只回答：搜索/计算器/代码沙箱/无需工具"}, "tool_use_planning"),
        ({"prompt": "查询明天的天气应该使用哪个工具？只回答：搜索/计算器/代码沙箱/无需工具"}, "tool_use_planning"),
        ({"prompt": "逻辑题：甲比乙高，乙比丙高，丙比丁高。四人中谁最矮？只回答人名。"}, "logic_deduction"),
        ({"prompt": "原价 320 元，先打八五折，再减 18 元，现价是多少元？只回答数字。"}, "math_reasoning"),
    ]
    for task, fam in cases:
        assert classify_task(task) == fam, (task, classify_task(task), fam)