"""v7.22 CCF 纯逻辑单测：选项轮转去偏置 / 危险态提示 / dual 外脑触发（不调模型）。"""
import sys
from pathlib import Path

ROOT = Path(r"D:\小袁asi本地小脑系统工程")
for p in (ROOT, ROOT / "experiments"):
    if str(p) not in sys.path:
        sys.path.insert(0, str(p))

import v722_ccf_career_runner as r  # noqa: E402

CHOICES = [
    {"choice": 1, "action": "A行动", "description": "d1", "energy_cost": None},
    {"choice": 2, "action": "B行动", "description": "d2", "energy_cost": None},
    {"choice": 3, "action": "C行动", "description": "d3", "energy_cost": None},
]
STATE = {"time": {"current_month": 3}, "status": {"health": 8, "dignity": 8}, "quarter_energy_remaining": 2}
EV = {"title": "事件X", "description": "desc"}


def test_rotation_shifts_display_but_keeps_numbers():
    p0 = r.build_prompt(STATE, EV, CHOICES, offset=0)
    p1 = r.build_prompt(STATE, EV, CHOICES, offset=1)
    lines0 = [l for l in p0.splitlines() if l[:2] in ("1.", "2.", "3.")]
    lines1 = [l for l in p1.splitlines() if l[:2] in ("1.", "2.", "3.")]
    assert [l.split(".")[0] for l in lines0] == ["1", "2", "3"]
    assert [l.split(".")[0] for l in lines1] == ["2", "3", "1"]
    # 编号仍跟着原选项
    assert lines1[0].startswith("2. B行动")
    assert lines1[2].startswith("1. A行动")


def test_warnings_trigger():
    st = {"health": 4, "dignity": 3, "hidden_risk": 1, "network": 2, "wealth": 1, "level": "L1", "duration_in_level": 6}
    w = r.state_warnings(st)
    joined = "\n".join(w)
    assert "健康<=4" in joined and "尊严<=3" in joined and "hidden_risk" in joined
    assert "人脉<=2" in joined and "财富见底" in joined and "职级" in joined
    assert r.state_warnings({"health": 9, "dignity": 9, "hidden_risk": 0, "network": 5, "wealth": 5, "level": "L3", "duration_in_level": 1}) == []


def test_prompt_includes_warnings():
    st = {"time": {"current_month": 1}, "status": {"health": 3, "dignity": 8}}
    p = r.build_prompt(st, EV, CHOICES, offset=2, warnings=r.state_warnings(st["status"]))
    assert "状态提示：" in p and "健康<=4" in p
    assert p.splitlines()[-1].startswith("请只输出你选择的选项编号数字")


def test_outer_trigger_reverted_to_v721_after_negative_gain():
    """v7.22 实测扩大触发（health<=4/dignity<=3/hidden_risk>=1/network<=2/wealth<=1）导致外脑只答 1 的偏置被放大，
    dual 掉到 24/48/39 月 E/C/D → 负增益回退到 v7.21 阈值（health<=3 / dignity<=2 / wealth<=-2）。"""
    base = {"health": 8, "dignity": 8, "hidden_risk": 0, "network": 5, "wealth": 5}
    assert not r.outer_trigger(base)
    assert not r.outer_trigger({**base, "health": 4})
    assert not r.outer_trigger({**base, "dignity": 3})
    assert not r.outer_trigger({**base, "hidden_risk": 1})
    assert not r.outer_trigger({**base, "network": 2})
    assert not r.outer_trigger({**base, "wealth": 1})
    assert r.outer_trigger({**base, "health": 3})
    assert r.outer_trigger({**base, "dignity": 2})
    assert r.outer_trigger({**base, "wealth": -2})


def test_guards_unchanged_core():
    choices = [
        {"choice": 1, "action": "高强度工作", "energy_cost": 2},
        {"choice": 2, "action": "技能学习", "energy_cost": 2},
        {"choice": 3, "action": "人脉维护", "energy_cost": 1},
        {"choice": 4, "action": "处理历史埋雷", "energy_cost": 2},
        {"choice": 5, "action": "心理修复", "energy_cost": 1},
        {"choice": 6, "action": "健康恢复", "energy_cost": 1},
        {"choice": 7, "action": "准备汇报材料", "energy_cost": 1},
        {"choice": 8, "action": "保留体力", "energy_cost": 0},
    ]
    assert r.guard_energy_pick(choices, {"health": 6, "dignity": 9, "hidden_risk": 0, "skill": 1, "network": 1}, 3) == 6
    assert r.guard_energy_pick(choices, {"health": 9, "dignity": 9, "hidden_risk": 1, "skill": 1, "network": 1}, 3) == 4
    assert r.guard_energy_pick(choices, {"health": 9, "dignity": 4, "hidden_risk": 0, "skill": 1, "network": 1}, 3) == 5
    main = [
        {"choice": 1, "action": "申请关键项目"}, {"choice": 2, "action": "向领导汇报成果"},
        {"choice": 3, "action": "修复关键关系"}, {"choice": 4, "action": "低调避险"},
    ]
    assert r.guard_main_pick(main, {"health": 4, "dignity": 9, "hidden_risk": 0}) == 4
    assert r.guard_main_pick(main, {"health": 9, "dignity": 3, "hidden_risk": 0}) == 3
    assert r.guard_main_pick(main, {"health": 9, "dignity": 9, "hidden_risk": 0}) == 1