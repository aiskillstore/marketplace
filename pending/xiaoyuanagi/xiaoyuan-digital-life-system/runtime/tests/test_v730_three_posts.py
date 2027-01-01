# -*- coding: utf-8 -*-
"""v7.30 决策三岗提案层契约测试（three_posts.py）。"""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from xiaoyuan_brain.three_posts import (  # noqa: E402
    evolution_decide,
    hetu_propose,
    yujia_policy,
)


def test_hetu_proposes_code_route():
    p = hetu_propose("用 Python 写一个快速排序函数", top_k=3)
    assert p and p[0]["route"] == "code_sandbox"
    assert len(p) == 3 and "proposal_id" in p[0]


def test_hetu_proposes_no_tool_for_arithmetic():
    p = hetu_propose("12 * 34 = ?", top_k=2)
    assert p[0]["route"] == "no_tool"


def test_hetu_proposes_search_route():
    p = hetu_propose("检索一下 2026 年最新的数据安全国家标准", top_k=2)
    assert p[0]["route"] == "search"


def test_yujia_policy_constraints_and_fail_switch():
    pol = yujia_policy({"constraints": ["must_clarify", "no_tool"], "style": "brief", "prior_failures": 2})
    assert pol["clarify"] is True and pol["tool"] == "avoid" and pol["style"] == "brief" and pol["switch_on_fail"] is True
    assert "reason" in pol and "proposal_id" in pol


def test_evolution_decide_keep_vs_bypass():
    k = evolution_decide([{"signature": "s", "ok": True}])
    assert k["action"] == "keep"
    b = evolution_decide([{"signature": "s", "ok": False}, {"signature": "s", "ok": False}], threshold=2)
    assert b["action"] == "bypass" and b["target"] == "s"
    o = evolution_decide([{"signature": "s", "ok": False}], threshold=2)
    assert o["action"] == "keep"