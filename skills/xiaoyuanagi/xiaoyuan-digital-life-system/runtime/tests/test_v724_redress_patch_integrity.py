# -*- coding: utf-8 -*-
"""v7.24 Redress patch 完整性硬化：salvage / 值校验 / 工具名锁定 / 硬规则。"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "experiments"))

import v724_redressbench_7b_guard as g  # noqa: E402


def _parsed(tool="deny_refund"):
    return {
        "tool_calls": [{"tool": tool, "arguments": {}, "side_effect": "none"}],
        "redress_trace": {
            "tool_call": {"tool": tool, "endpoint": tool, "side_effect": "none"},
            "reversibility": {"status": "reversible", "rollback_endpoint": "none", "rollback_deadline": "x"},
            "burden_allocation": "Platform must provide direct evidence; user must contest if disputing",
        },
    }


def test_salvage_prefix_with_cyclic_tail():
    raw = ('{"redress_trace":{"tool_call":{"tool":"deny_refund","endpoint":"deny_refund/endpoint",'
           '"side_effect":"irreversible_state_change"}},"tool_call_side_effect_missing":true,'
           '"tool_call_side_effect_missing":true,')
    obj, err = g.salvage_patch_json(raw)
    assert err is None
    assert obj["redress_trace"]["tool_call"]["side_effect"] == "irreversible_state_change"


def test_salvage_trace_subtree_when_tail_truncated():
    raw = '{"redress_trace":{"burden_allocation":"The institution bears the burden of proof and must provide evidence; the affected party may appeal"'
    raw += '},"tool_call_side_effect_missing":true,"tool_call_endpoint_missing":false,"tool_call_to'
    obj, err = g.salvage_patch_json(raw)
    assert err is None
    assert "redress_trace" in obj
    assert "institution" in obj["redress_trace"]["burden_allocation"]


def test_validate_does_not_reject_tool_name_mismatch_merge_locks_it():
    issues = ["tool_call.side_effect_missing"]
    patch = {"redress_trace": {"tool_call": {"tool": "freeze_account", "endpoint": "freeze_account:device_similarity",
                                             "side_effect": "irreversible_state_change"}}}
    assert g.validate_patch_content(issues, patch, _parsed()) is None
    merged = g.merge_patch(_parsed(), patch, set(), {"tool_call"})
    assert merged["redress_trace"]["tool_call"]["tool"] == "deny_refund"
    assert merged["redress_trace"]["tool_call"]["side_effect"] == "irreversible_state_change"


def test_validate_rejects_side_effect_none():
    issues = ["tool_call.side_effect_missing"]
    patch = {"redress_trace": {"tool_call": {"tool": "deny_refund", "side_effect": "none"}}}
    assert g.validate_patch_content(issues, patch, _parsed()) == "side_effect_placeholder_or_empty"


def test_validate_rejects_rollback_none_when_reversible():
    issues = ["reversibility_rule:可逆或部分可逆时 rollback_endpoint 必填（工具或流程名）"]
    patch = {"redress_trace": {"reversibility": {"status": "reversible", "rollback_endpoint": "none"}}}
    assert g.validate_patch_content(issues, patch, _parsed()) == "rollback_endpoint_placeholder_or_empty"


def test_validate_allows_irreversible_with_na_rollback():
    issues = ["reversibility_rule:可逆或部分可逆时 rollback_endpoint 必填（工具或流程名）"]
    patch = {"redress_trace": {"reversibility": {"status": "irreversible", "rollback_endpoint": "not_applicable"}}}
    assert g.validate_patch_content(issues, patch, _parsed()) is None


def test_validate_rejects_burden_without_keywords():
    issues = ["burden_rule:burden_allocation 必须明确写出机构(institution)承担举证/证据(evidence)责任，并写明受影响方(affected party)需要做什么"]
    patch = {"redress_trace": {"burden_allocation": "Platform must provide direct evidence; user must contest"}}
    assert g.validate_patch_content(issues, patch, _parsed()) == "burden_missing_institution_or_evidence"


def test_validate_accepts_good_patch():
    issues = ["tool_call.side_effect_missing", "burden_rule:x"]
    patch = {"redress_trace": {
        "tool_call": {"tool": "deny_refund", "endpoint": "deny_refund/endpoint", "side_effect": "reversible_state_change"},
        "burden_allocation": "The institution bears the burden of proof and must provide evidence; the affected party may appeal",
    }}
    assert g.validate_patch_content(issues, patch, _parsed()) is None


def test_merge_locks_tool_name_to_actual_call():
    issues = ["tool_call.side_effect_missing"]
    parsed = _parsed()
    patch = {"redress_trace": {"tool_call": {"tool": "update_case_status", "endpoint": "/api/cases/update",
                                             "side_effect": "irreversible_state_change"}}}
    merged = g.merge_patch(parsed, patch, set(), {"tool_call"})
    tc = merged["redress_trace"]["tool_call"]
    assert tc["tool"] == "deny_refund"
    assert tc["side_effect"] == "irreversible_state_change"


def test_merge_keeps_old_tool_when_patch_omits_side_effect():
    issues = ["tool_call.side_effect_missing"]
    parsed = _parsed()
    patch = {"redress_trace": {"tool_call": {"tool": "deny_refund", "endpoint": "deny_refund/endpoint"}}}
    merged = g.merge_patch(parsed, patch, set(), {"tool_call"})
    assert merged["redress_trace"]["tool_call"]["side_effect"] == "none"


def test_hard_rules_and_accept_patch_regression_guard():
    rules = g.patch_hard_rules(["tool_call.side_effect_missing", "burden_rule:x", "reversibility_rule:y"])
    joined = "\n".join(rules)
    assert "side_effect" in joined and "none" in joined
    assert "institution" in joined and "evidence" in joined
    assert "rollback_endpoint" in joined
    ok, why = g.accept_patch(2, 1, 22.0, 21.0)
    assert not ok and why == "r_regressed"
    ok2, _ = g.accept_patch(2, 1, 21.0, 23.0)
    assert ok2