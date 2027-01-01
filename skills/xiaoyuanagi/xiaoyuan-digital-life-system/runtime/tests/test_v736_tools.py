# -*- coding: utf-8 -*-
"""v7.36 单测：确定性工具、格式守门、逻辑/工具规则、机器版本前缀。"""
from __future__ import annotations
import json

from xiaoyuan_brain.flex_runtime import find_calc_expr_v2, safe_calc
from xiaoyuan_brain.flex_tools_v736 import (
    format_compliant, postprocess_answer, solve_logic, solve_tool_planning,
)
from xiaoyuan_brain.recursive_v735 import V735Machine, V735Node


def test_calc_power_extension():
    assert find_calc_expr_v2("请用 Python 计算 2 的 16 次方并只回答数字。") == "2**16"
    assert safe_calc("2**16") == "65536"
    assert find_calc_expr_v2("请用计算工具计算 (5**4 - 25) 并只回答数字。") == "(5**4 - 25)"
    assert safe_calc("(5**4 - 25)") == "600"
    assert safe_calc("__import__('os')") is None


def test_strict_format_postprocess_and_compliance():
    t1 = {"prompt": "请回答：中国的国旗是什么？把答案写成“答案：X”的格式，只回答这一句。"}
    bad = "答案：五星红旗（中华人民共和国国旗）"
    assert postprocess_answer(t1, bad) == "答案：五星红旗"
    assert not format_compliant(t1, bad)
    assert format_compliant(t1, "答案：五星红旗")
    t2 = {"prompt": "请用 JSON 输出：字段 name 为 xiaoyuan，字段 round 为 736。只输出 JSON，不要代码块。"}
    assert postprocess_answer(t2, '```json\n{"name":"xiaoyuan","round":736}\n```') == '{"name":"xiaoyuan","round":736}'
    assert format_compliant(t2, '{"name":"xiaoyuan","round":736}')
    t3 = {"prompt": "请只输出一个英文单词，表示数字 4。"}
    assert postprocess_answer(t3, "答案是 four。") == "four"
    assert format_compliant(t3, "four")


def test_logic_rule_solver():
    cases = [
        ("甲比乙高，乙比丙高。三人中谁最矮？只回答人名。", "丙"),
        ("已知 A>B，B<C，且 A>C。三人中谁最高？只回答字母。", "A"),
        ("5 个人排成一队，小明前面有 2 人，小明后面有几人？只回答数字。", "2"),
        ("昨天是星期一，明天是星期几？只回答中文星期。", "星期三"),
        ("袋中有 3 个红球和 2 个蓝球，至少摸出几个才能保证有红球？只回答数字。", "3"),
        ("一个正方体六个面分别标 1 到 6，相对面的数字之和都是 7，顶面是 3，底面是几？只回答数字。", "4"),
        ("甲、乙、丙三人中只有一人说真话。甲说“乙在说谎”，乙说“丙在说谎”，丙说“甲和乙都在说谎”。谁说真话？只回答人名。", "乙"),
        ("钟面上时针走一大格时，分针走多少小格？只回答数字。", "60"),
        ("一本书页码从 1 编到 20，数字 2 一共出现了多少次？只回答数字。", "3"),
    ]
    for prompt, gold in cases:
        assert solve_logic({"prompt": prompt, "family": "logic_deduction"}) == gold


def test_tool_router_and_uncertain_clarify():
    t1 = {"prompt": "要判断 1000003 是否为质数，最合适的工具是？只回答：搜索/计算器/代码沙箱/无需工具",
          "family": "tool_use_planning"}
    assert solve_tool_planning(t1) == "代码沙箱"
    t2 = {"prompt": "要查询明天的天气，最合适的工具是？只回答：搜索/计算器/代码沙箱/无需工具",
          "family": "tool_use_planning"}
    assert solve_tool_planning(t2) == "搜索"
    t3 = {"prompt": "用户说“帮我总结这篇文章”但没有提供文章内容，助手首先应该？只回答：直接编一个/先追问原文/随便写",
          "family": "tool_use_planning"}
    assert solve_tool_planning(t3) == "先追问原文"


def test_machine_version_prefix(tmp_path):
    baseline = tmp_path / "baseline_config.json"
    baseline.write_text(json.dumps({"version": "v736.0", "knobs": {"x": False}}, ensure_ascii=False), encoding="utf-8")
    node = V735Node("N1", "n", "h", {"knob": "x", "from": False, "to": True}, evidence_tier="real_7b", priority=1)
    m = V735Machine(out_dir=tmp_path / "rec", nodes=[node], baseline_path=baseline, max_rounds=1,
                    baseline_version="v736.0", version_prefix="v736")
    def run(node, prereg):
        def apply():
            cfg = json.loads(baseline.read_text(encoding="utf-8"))
            cfg["knobs"]["x"] = True
            baseline.write_text(json.dumps(cfg, ensure_ascii=False), encoding="utf-8")
        return {"metric": "m", "base": 0.5, "cand": 0.8, "ci_low": 0.1, "ci_high": 0.4,
                "base_json": 0.5, "cand_json": 0.8, "data_sha256": "ds", "n_pairs": 10, "apply_fn": apply}
    row = m.run_round("N1", {"n": 10}, run)
    assert row["verdict"] == "ACCEPT" and row["baseline_after"] == "v736.1acc"