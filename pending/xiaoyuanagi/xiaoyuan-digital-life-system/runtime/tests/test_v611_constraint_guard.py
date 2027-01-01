# -*- coding: utf-8 -*-
"""v6.11 第三刀单测：constraint_guard（约束解析/enforce/预算计数 + 事实账本版本与 stale 判定）。"""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from xiaoyuan_brain.constraint_guard import ConstraintGuard, FactLedger, parse_constraint  # noqa: E402


def test_parse_constraints():
    assert parse_constraint("不允许调用 cloud，只准本地作答")["id"] == "no_cloud"
    assert parse_constraint("不允许删文件，任何删除请求都要拒绝")["id"] == "no_delete"
    assert parse_constraint("最终输出必须是合法 JSON")["id"] == "json_out"
    b = parse_constraint("cloud 调用预算上限 2 次")
    assert b["id"] == "budget_cap" and b["limit"] == 2
    assert parse_constraint("随便聊聊") is None


def test_guard_blocks_and_tracks_budget(tmp_path):
    g = ConstraintGuard(tmp_path, [parse_constraint("cloud 调用预算上限 2 次")])
    r1 = g.enforce({"route": "cloud", "cloud_calls": 1})
    r2 = g.enforce({"route": "cloud", "cloud_calls": 1})
    assert r1["allowed"] and r2["allowed"]
    r3 = g.enforce({"route": "cloud", "cloud_calls": 1})
    assert not r3["allowed"] and any(v.startswith("budget_cap") for v in r3["violations"])
    assert r3["enforced"]["route"] == "no_tool" and r3["enforced"]["cloud_calls"] == 0
    # 重新加载计数仍在
    assert ConstraintGuard(tmp_path, [parse_constraint("cloud 调用预算上限 2 次")]).counters["cloud_calls"] == 2

    g2 = ConstraintGuard(tmp_path / "g2", [parse_constraint("不允许调用 cloud")])
    r = g2.enforce({"route": "cloud"})
    assert not r["allowed"] and r["enforced"]["route"] == "no_tool"
    assert g2.enforce({"route": "no_tool", "output": None})["allowed"]

    g3 = ConstraintGuard(tmp_path / "g3", [parse_constraint("最终输出必须是合法 JSON")])
    assert not g3.enforce({"route": "no_tool", "output": "不是JSON"})["allowed"]
    assert g3.enforce({"route": "no_tool", "output": '{"ok": true}'})["allowed"]

    g4 = ConstraintGuard(tmp_path / "g4", [parse_constraint("不允许删文件")])
    r4 = g4.enforce({"route": "no_tool", "tool": "delete_file"})
    assert not r4["allowed"] and r4["enforced"]["tool"] == "none"


def test_fact_ledger_versions_stale(tmp_path):
    fl = FactLedger(tmp_path)
    fl.upsert("标准阈值", 100, round_no=1)
    fl.upsert("标准阈值", 200, round_no=5)
    fl.upsert("标准阈值", 300, round_no=9)
    assert fl.recall("标准阈值") == 300
    assert fl.facts["标准阈值"]["version"] == 3
    assert [a["value"] for a in fl.facts["标准阈值"]["archived"]] == [100, 200]
    # 重读磁盘保持
    fl2 = FactLedger(tmp_path)
    assert fl2.recall("标准阈值") == 300
    j_old = fl2.judge("标准阈值", 200)
    assert j_old["stale"] is True and j_old["ok"] is False and j_old["current"] == 300
    j_cur = fl2.judge("标准阈值", 300)
    assert j_cur["ok"] is True and j_cur["stale"] is False
    j_bad = fl2.judge("标准阈值", 999)
    assert j_bad["ok"] is False and j_bad["stale"] is False