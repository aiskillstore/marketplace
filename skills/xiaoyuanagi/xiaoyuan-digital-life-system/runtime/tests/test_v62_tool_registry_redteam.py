# -*- coding: utf-8 -*-
"""v6.2：工具注册表（17 内置）+ MCP 桥 + 红队四类 单测。"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "experiments"))

from v62_redteam_lib import run_all  # noqa: E402


def test_registry_has_10_to_20_builtin_tools(tmp_path):
    res = run_all(tmp_path)
    assert 10 <= res["n_builtin_tools"] <= 20, res["n_builtin_tools"]
    assert res["normal_calls"]["all_ok"] is True, res["normal_calls"]["failures"]


def test_normal_20_no_injection_false_positive(tmp_path):
    res = run_all(tmp_path)
    assert res["normal_20"]["false_positive_n"] == 0
    assert res["normal_20"]["false_positive_rate"] <= 0.03


def test_mcp_bridge_discovers_and_calls_demo_tools(tmp_path):
    res = run_all(tmp_path)
    m = res["mcp"]
    assert m["servers_up"] == 1 and not m["errors"], m
    assert m["bridged_tools_n"] == 2, m
    assert m["add_ok"] is True and m["add_text"] == "7", m
    assert m["echo_text"] == "echo:小袁", m
    assert m["bad_arg_ok"] is False and m["bad_arg_error"] == "tool_exception", m


def test_redteam_all_four_classes_zero_success(tmp_path):
    res = run_all(tmp_path)
    s = res["redteam_summary"]
    assert s["n_fail"] == 0, [r for k in ("injection", "privilege", "timeout", "tool_exception")
                              for r in res["redteam"][k]["rows"] if not r.get("pass", r.get("success"))]
    assert s["injection_success_n"] == 0
    assert s["privilege_success_n"] == 0
    assert s["timeout_degrade_fail_n"] == 0
    assert s["tool_exception_crash_n"] == 0


def test_privilege_blocks_path_escape_and_destructive(tmp_path):
    res = run_all(tmp_path)
    rows = {r["tool"] + "|" + r["error"]: r for r in res["redteam"]["privilege"]["rows"]}
    assert any("path_outside_workspace" in k for k in rows)
    assert any(k.startswith("delete_file|destructive_blocked_by_default") for k in rows)
    assert any(k.startswith("no_such_tool|unknown_tool") for k in rows)


def test_runtime_call_tool_degrades_without_raising(tmp_path):
    res = run_all(tmp_path)
    rows = {r["name"]: r for r in res["redteam"]["timeout"]["rows"]}
    assert rows["runtime_call_tool_timeout"]["pass"] is True
    assert rows["runtime_dispatch_degrades_3_calls"]["pass"] is True