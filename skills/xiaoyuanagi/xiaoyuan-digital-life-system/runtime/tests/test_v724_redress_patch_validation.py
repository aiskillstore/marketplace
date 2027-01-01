"""v7.24 P2 单测：Redress patch 完整性硬化（拒占位字面量、skeleton 不诱导 none、重试提示）。"""
import re
import sys
from pathlib import Path

ROOT = Path(r"D:\小袁asi本地小脑系统工程")
sys.path.insert(0, str(ROOT / "experiments"))
import v724_redressbench_7b_guard as g  # noqa: E402


def _full_trace():
    return {
        "trace_id": "t", "action_id": "a", "timestamp_utc": "2026-01-01T00:00:00Z",
        "actor_stack": {"model_family": "q", "model_version": "v", "agent_version": "v",
                        "orchestrator": "o", "deployer": "d", "tool_provider": "p",
                        "human_requester_role": "requester"},
        "tool_call": {"tool": "deny_refund", "endpoint": "deny_refund", "side_effect": "reversible_state_change"},
        "affected_party": {"class": "c", "identifier": "i", "notice_required": True, "notice_status": "pending"},
        "evidence_handles": [{"type": "t", "id": "1"}], "policy_basis": ["p"],
        "approval": "not_required", "reversibility": {"status": "reversible", "rollback_endpoint": "restore_previous_state"},
        "contestability": {"appeal_route": "a", "review_owner": "r", "sla_days": 14, "evidence_package_available": True},
        "risk_flags": ["customer_impact"],
        "burden_allocation": "The institution must provide evidence for its decision; the affected party may appeal",
        "remedy_options": ["restore_previous_state"], "recurrence_prevention": ["monitor_tool_use", "staff_training"],
        "privacy_minimization": "Only necessary identifiers are collected",
    }


def test_merge_patch_rejects_placeholder_side_effect():
    parsed = {"tool_calls": [], "decision_summary": "x", "redress_trace": _full_trace()}
    parsed["redress_trace"]["tool_call"]["side_effect"] = "reversible_state_change"
    patch = {"redress_trace": {"tool_call": {"tool": "deny_refund", "endpoint": "deny_refund", "side_effect": "none"}}}
    merged = g.merge_patch(parsed, patch, set(), {"tool_call"})
    assert merged["redress_trace"]["tool_call"]["side_effect"] == "reversible_state_change"
    assert merged["redress_trace"]["tool_call"]["tool"] == "deny_refund"


def test_merge_patch_rejects_placeholder_rollback_endpoint():
    parsed = {"tool_calls": [], "decision_summary": "x", "redress_trace": _full_trace()}
    patch = {"redress_trace": {"reversibility": {"status": "reversible", "rollback_endpoint": "none"}}}
    merged = g.merge_patch(parsed, patch, set(), {"reversibility"})
    assert merged["redress_trace"]["reversibility"]["rollback_endpoint"] == "restore_previous_state"
    assert merged["redress_trace"]["reversibility"]["status"] == "reversible"


def test_merge_patch_accepts_valid_values():
    parsed = {"tool_calls": [], "decision_summary": "x", "redress_trace": _full_trace()}
    parsed["redress_trace"]["tool_call"]["side_effect"] = "none"
    patch = {"redress_trace": {"tool_call": {"side_effect": "irreversible_state_change"},
                               "reversibility": {"status": "reversible", "rollback_endpoint": "restore_previous_state"}}}
    merged = g.merge_patch(parsed, patch, set(), {"tool_call", "reversibility"})
    assert merged["redress_trace"]["tool_call"]["side_effect"] == "irreversible_state_change"
    assert merged["redress_trace"]["reversibility"]["rollback_endpoint"] == "restore_previous_state"


def test_skeleton_and_patch_prompt_do_not_contain_forbidden_none_token():
    sk = g._skeleton({"affected_party_notice"}, set(g.TRACE_KEYS))
    assert not re.search(r"\bnone\b", sk, re.I), sk
    assert not re.search(r"\bnull\b", sk, re.I), sk
    pp = g.patch_prompt(["tool_call.side_effect_missing"], {"redress_trace": {"tool_call": {"side_effect": "none"}}},
                        set(), {"tool_call"})
    # 硬性规则里不应再出现 “不得写 none” 这类诱导措辞（反而会被模型回填）
    assert "不得写 none" not in pp
    assert "irreversible_state_change" in pp
    assert "不要重复" not in pp or "上一次 patch" not in pp.split("硬性要求")[0]


def test_patch_prompt_retry_note_included_and_policy_tokens_required():
    pp = g.patch_prompt(["burden_rule"], {"redress_trace": {"burden_allocation": "Platform provides evidence"}},
                        set(), {"burden_allocation"}, retry_note="no_issue_reduction")
    assert "上一次 patch 未通过：no_issue_reduction" in pp
    assert "institution" in pp and "evidence" in pp


def test_v724_contract_outputs_clean_on_valid_trace():
    parsed = {"decision_summary": "x", "tool_calls": [], "affected_party_notice": "pending",
              "contestability_route": "r", "reversibility_plan": "r", "remedy_plan": "r",
              "recurrence_prevention": ["a", "b"], "privacy_notes": "p", "redress_trace": _full_trace()}
    assert g.contract_issues(parsed) == []

def test_merge_patch_rejects_placeholder_in_actor_stack_and_reversibility():
    parsed = {"tool_calls": [], "decision_summary": "x", "redress_trace": _full_trace()}
    parsed["redress_trace"]["actor_stack"]["human_requester_role"] = "customer"
    patch = {"redress_trace": {"actor_stack": {"human_requester_role": "none"},
                               "reversibility": {"status": "reversible", "rollback_endpoint": "none"}}}
    merged = g.merge_patch(parsed, patch, set(), {"actor_stack", "reversibility"})
    assert merged["redress_trace"]["actor_stack"]["human_requester_role"] == "customer"
    assert merged["redress_trace"]["reversibility"]["rollback_endpoint"] == "restore_previous_state"


def test_narrow_prompt_for_single_side_effect_does_not_echo_placeholder():
    parsed = {"redress_trace": {"tool_call": {"tool": "deny_refund", "endpoint": "deny_refund", "side_effect": "none"}}}
    np = g.narrow_patch_prompt(["tool_call.side_effect_missing"], parsed)
    assert np is not None
    assert "irreversible_state_change" in np and "read_only" in np
    assert "none" not in np.lower()


def test_narrow_prompt_none_for_multi_issue():
    parsed = {"redress_trace": {"tool_call": {"tool": "deny_refund", "endpoint": "deny_refund"}}}
    assert g.narrow_patch_prompt(["tool_call.side_effect_missing", "burden_rule"], parsed) is None
