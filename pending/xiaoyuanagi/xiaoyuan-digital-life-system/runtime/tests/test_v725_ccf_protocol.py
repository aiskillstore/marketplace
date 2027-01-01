"""v7.25 CCF 决策层协议测试：ask_outer（拒纯数字/action 映射）、dual25 回显触发、alpha prompt 去字面。"""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT / "experiments") not in sys.path:
    sys.path.insert(0, str(ROOT / "experiments"))

import v725_ccf_career_runner as m  # noqa: E402


def _choices():
    return [
        {"choice": 1, "action": "主动请缨加入救火小组", "description": "a"},
        {"choice": 2, "action": "拒绝并说明已有隐患", "description": "b"},
        {"choice": 3, "action": "把问题转给同事处理", "description": "c"},
    ]


def test_parse_outer_choice_rejects_pure_digit_and_digit_inside_tag():
    ch = _choices()
    assert m.parse_outer_choice("1", ch, [1, 2, 3]) == (None, "pure_digit_rejected")
    assert m.parse_outer_choice(" 2 ", ch, [1, 2, 3]) == (None, "pure_digit_rejected")
    assert m.parse_outer_choice("<CHOICE>3</CHOICE>", ch, [1, 2, 3]) == (None, "digit_inside_choice")


def test_parse_outer_choice_maps_action_text_exactly():
    ch = _choices()
    c, how = m.parse_outer_choice("<CHOICE>拒绝并说明已有隐患</CHOICE>", ch, [1, 2, 3])
    assert c == 2 and how == "tag_exact_map"
    c2, how2 = m.parse_outer_choice("主动请缨加入救火小组", ch, [1, 2, 3])
    assert c2 == 1 and how2 == "bare_exact_map"
    # 标签内 action 略有改写（唯一包含）仍唯一映射
    c3, how3 = m.parse_outer_choice("<CHOICE>拒绝并说明已有隐患（合规留痕）</CHOICE>", ch, [1, 2, 3])
    assert c3 == 2 and how3 == "tag_unique_substring_map"


def test_parse_outer_choice_unmapped_returns_none():
    ch = _choices()
    assert m.parse_outer_choice("<CHOICE>完全无关的选项内容</CHOICE>", ch, [1, 2, 3])[0] is None
    assert m.parse_outer_choice("", ch, [1, 2, 3]) == (None, "empty")


def test_dual25_trigger_on_echo_and_danger_state():
    assert m.looks_like_echo("A") is True
    assert m.looks_like_echo("1") is True
    assert m.looks_like_echo("我选第一个，因为健康优先") is False
    safe = {"health": 8, "dignity": 8, "wealth": 5}
    assert m.outer_trigger_v25(safe, "A") is True      # 裸字母回显 → 外脑复核
    assert m.outer_trigger_v25(safe, "经过比较我选择拒绝并说明已有隐患") is False
    danger = {"health": 2, "dignity": 8, "wealth": 5}
    assert m.outer_trigger_v25(danger, "经过比较我选择拒绝并说明已有隐患") is True


def test_v725_alpha_prompt_has_no_literal_label_examples():
    assert "A/B/C/D" not in m.SYST_ALPHA
    assert "A/B/C/D" not in m.SYST_ALPHA.split("决策原则")[0]
    p = m.build_prompt({"status": {}, "time": {"current_year": 1, "current_quarter": 1, "current_month": 1}},
                       {"title": "t", "description": "d"}, _choices(), offset=1, warnings=[], rotation=True, labels="alpha")
    tail = p.rsplit("\n", 1)[-1]
    assert "A/B/C/D" not in tail and "字母" in tail
    # 轮转后 label→choice 映射正确
    items = m.display_items(_choices(), offset=1, rotation=True, labels="alpha")
    assert [it["label"] for it in items] == ["A", "B", "C"]
    assert [it["choice"] for it in items] == [2, 3, 1]