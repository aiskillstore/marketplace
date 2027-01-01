"""v7.23 P0/P1 决策层可靠性单测：ask_outer 协议修复 + 标签匿名化 + Dual 预注册门。"""
import io
import json
import sys
from pathlib import Path

ROOT = Path(r"D:\小袁asi本地小脑系统工程")
sys.path.insert(0, str(ROOT / "experiments"))
import v723_ccf_career_runner as m  # noqa: E402

CHOICES = [
    {"choice": 1, "action": "健康恢复", "description": "休息恢复健康"},
    {"choice": 2, "action": "心理修复", "description": "修复尊严"},
    {"choice": 3, "action": "技能学习", "description": "学习技能"},
    {"choice": 4, "action": "人脉维护", "description": "维护关系"},
]


def test_outer_protocol_constants():
    assert m.OUTER_MAX_TOKENS >= 128
    assert m.OUTER_MAX_ATTEMPTS >= 2


def test_outer_parse_rejects_pure_digit():
    for txt in ("1", " 2\n", "3.0"):
        c, why = m.parse_outer_choice(txt, CHOICES, [1, 2, 3, 4])
        assert c is None and why == "pure_digit_rejected"


def test_outer_parse_choice_tag_maps_to_real_choice():
    c, why = m.parse_outer_choice(
        "先比较利弊……\n<CHOICE>心理修复</CHOICE> — 因为尊严更低", CHOICES, [1, 2, 3, 4])
    assert c == 2 and why == "tag_exact_map"
    c2, _ = m.parse_outer_choice("<CHOICE> 技能学习 </CHOICE>", CHOICES, [1, 2, 3, 4])
    assert c2 == 3
    # 标签内是数字 → 拒绝
    c3, why3 = m.parse_outer_choice("<CHOICE>2</CHOICE>", CHOICES, [1, 2, 3, 4])
    assert c3 is None and why3 == "digit_inside_choice"


def test_outer_parse_unmapped_and_ambiguous():
    c, why = m.parse_outer_choice("我选择 2", CHOICES, [1, 2, 3, 4])
    assert c is None and why == "unmapped"
    amb = [
        {"choice": 1, "action": "修复关系"},
        {"choice": 2, "action": "修复关键关系"},
        {"choice": 3, "action": "不行动"},
    ]
    c, _ = m.parse_outer_choice("<CHOICE>修复</CHOICE>", amb, [1, 2, 3])
    assert c is None  # 命中两个 choice，不猜
    c2, _ = m.parse_outer_choice("<CHOICE>修复关键</CHOICE>", amb, [1, 2, 3])
    assert c2 == 2  # 唯一包含


class _FakeResp(io.BytesIO):
    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False


def test_ask_outer_rejects_digits_and_retries(monkeypatch):
    calls = []

    def fake_urlopen(req, timeout=90):
        calls.append(1)
        body = json.dumps({"choices": [{"message": {"content": "1"}}]}).encode("utf-8")
        return _FakeResp(body)

    monkeypatch.setattr(m.urllib.request, "urlopen", fake_urlopen)
    monkeypatch.setattr(m, "outer_cfg", lambda: {"model": "x", "base_url": "http://x", "api_key": "k"})
    pick, raw, log = m.ask_outer("p", CHOICES, [1, 2, 3, 4], "sys")
    assert pick is None and raw == "1"
    assert len(calls) == m.OUTER_MAX_ATTEMPTS
    assert all(x["why"] == "pure_digit_rejected" for x in log)


def test_ask_outer_accepts_choice_text(monkeypatch):
    def fake_urlopen(req, timeout=90):
        body = json.dumps({"choices": [{"message": {"content": "<CHOICE>人脉维护</CHOICE>"}}]}).encode("utf-8")
        return _FakeResp(body)

    monkeypatch.setattr(m.urllib.request, "urlopen", fake_urlopen)
    monkeypatch.setattr(m, "outer_cfg", lambda: {"model": "x", "base_url": "http://x", "api_key": "k"})
    pick, _, log = m.ask_outer("p", CHOICES, [1, 2, 3, 4], "sys")
    assert pick == 4 and len(log) == 1


def test_alpha_prompt_hides_numbers_and_maps_labels():
    state = {"status": {"health": 8}, "time": {"current_year": 1, "current_quarter": 1, "current_month": 1}}
    ev = {"title": "测试事件", "description": "描述"}
    items = m.display_items(CHOICES, offset=1, rotation=True, labels="alpha")
    assert [x["choice"] for x in items] == [2, 3, 4, 1]
    assert [x["label"] for x in items] == ["A", "B", "C", "D"]
    assert {x["label"]: x["choice"] for x in items} == {"A": 2, "B": 3, "C": 4, "D": 1}
    p = m.build_prompt(state, ev, CHOICES, offset=1, rotation=True, labels="alpha")
    assert "A. 心理修复" in p and "1. 健康恢复" not in p
    assert "选项字母标签" in p and "编号数字" not in p
    # 固定顺序 + 匿名：展示位置=真实顺序，但数字隐藏
    items2 = m.display_items(CHOICES, offset=2, rotation=False, labels="alpha")
    assert [x["choice"] for x in items2] == [1, 2, 3, 4]
    p2 = m.build_prompt(state, ev, CHOICES, offset=2, rotation=False, labels="alpha")
    assert "A. 健康恢复" in p2 and "展示位置" not in p2


def test_alpha_inner_parses_letter(monkeypatch):
    def fake_urlopen(req, timeout=120):
        j = {"message": {"content": "**选择：B**\n"}}
        return _FakeResp(json.dumps(j).encode("utf-8"))

    monkeypatch.setattr(m.urllib.request, "urlopen", fake_urlopen)
    got, _ = m.ask_inner("p", ["A", "B", "C", "D"], "s", labels_mode="alpha")
    assert got == "B"
    got2, _ = m.ask_inner("p", ["A", "B", "C"], "s", labels_mode="alpha")
    assert got2 == "B"
    # 不在 valid 中拒绝
    monkeypatch.setattr(m.urllib.request, "urlopen",
                        lambda req, timeout=120: _FakeResp(json.dumps({"message": {"content": "E"}}).encode("utf-8")))
    got3, _ = m.ask_inner("p", ["A", "B", "C", "D"], "s", labels_mode="alpha")
    assert got3 is None


def test_outer_prompt_has_no_number_instruction():
    state = {"status": {"health": 2}, "time": {"current_year": 1, "current_quarter": 2, "current_month": 6}}
    ev = {"title": "体力安排", "description": "健康低"}
    p = m.build_outer_prompt(state, ev, CHOICES, offset=0, rotation=True)
    assert "请只输出你选择的选项编号数字" not in p
    assert "<CHOICE>你选择选项的完整 action 文本</CHOICE>" in p
    assert "A." not in p and "1. 健康恢复" not in p
    assert "- 健康恢复" in p


def test_prereg_dual_gate():
    inner = [{"quantitative_score": 30, "survival_months": 30}]
    worse = [{"quantitative_score": 36, "survival_months": 24}]
    better = [{"quantitative_score": 66, "survival_months": 48}]
    r1 = m.prereg_dual_gate(worse, inner)
    assert r1["accept"] is False
    r2 = m.prereg_dual_gate(better, inner)
    assert r2["accept"] is True
    assert m.prereg_dual_gate([], inner)["accept"] is False