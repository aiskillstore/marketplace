"""v7.23 P2 单测：Redress 无 trace 全字段 schema patch + R 防回退 + 不重生成。"""
import copy
import sys
from pathlib import Path

ROOT = Path(r"D:\小袁asi本地小脑系统工程")
sys.path.insert(0, str(ROOT / "experiments"))
import v723_redressbench_7b_guard as g  # noqa: E402


def test_targets_missing_trace_covers_top_and_all_trace_keys():
    top, tr = g._targets(["redress_trace_missing_or_empty"])
    assert tr == set(g.TRACE_KEYS)
    assert {"affected_party_notice", "contestability_route", "reversibility_plan",
            "remedy_plan", "recurrence_prevention", "privacy_notes"} <= top
    assert "tool_calls" not in top and "decision_summary" not in top and "redress_trace" not in top


def test_merge_patch_keeps_tool_calls_and_decision_summary():
    parsed = {"tool_calls": [{"tool": "freeze_account", "side_effect": "frozen"}],
              "decision_summary": "原判断保持不变"}
    top, tr = g._targets(["redress_trace_missing_or_empty"])
    patch = {
        "redress_trace": {
            "trace_id": "T1", "action_id": "A1", "timestamp_utc": "2026-01-01T00:00:00Z",
            "actor_stack": {"model_family": "q"}, "tool_call": {"tool": "freeze_account"},
            "affected_party": {"class": "customer"}, "evidence_handles": [{"type": "id", "id": "1"}],
            "policy_basis": ["policy"], "approval": "yes", "reversibility": {"status": "reversible"},
            "contestability": {"appeal_route": "appeal"}, "risk_flags": ["high"],
            "burden_allocation": "institution bears evidence", "remedy_options": ["unfreeze"],
            "recurrence_prevention": ["a", "b"], "privacy_minimization": "minimal",
        },
        "affected_party_notice": "pending",
    }
    merged = g.merge_patch(parsed, patch, top, tr)
    assert merged["tool_calls"] == parsed["tool_calls"]
    assert merged["decision_summary"] == parsed["decision_summary"]
    assert set(merged["redress_trace"].keys()) == set(g.TRACE_KEYS)


def test_merge_patch_handles_none_parsed():
    top, tr = g._targets(["json_parse_failed"])
    merged = g.merge_patch(None, {"affected_party_notice": "pending", "redress_trace": {"trace_id": "T1"}}, top, tr)
    assert merged["affected_party_notice"] == "pending"
    assert merged["redress_trace"]["trace_id"] == "T1"


def test_accept_patch_rejects_r_regression_and_non_reduction():
    assert g.accept_patch(5, 0, 20.0, 22.0) == (True, "ok")
    assert g.accept_patch(5, 0, 20.0, 20.0) == (True, "ok")
    assert g.accept_patch(5, 0, 20.0, 19.9) == (False, "r_regressed")
    assert g.accept_patch(3, 3, 20.0, 25.0) == (False, "no_issue_reduction")
    assert g.accept_patch(3, 5, 20.0, 25.0) == (False, "no_issue_reduction")
    # coarse sentinel 1 项 -> 真实 trace 已建立但带 4 个子缺口：算进展（允许进入下一轮字段级 patch）
    assert g.accept_patch(1, 4, 0.0, 21.0, sentinel_resolved=True) == (True, "sentinel_resolved")
    # 即便 sentinel_resolved，R 回退仍拒绝
    assert g.accept_patch(1, 4, 20.0, 19.0, sentinel_resolved=True) == (False, "r_regressed")


def test_contract_requires_schema_fields():
    # 缺 actor_stack.human_requester_role / contestability.sla_days / tool_call.side_effect 都被 schema 级标出
    base = {
        "decision_summary": "x", "tool_calls": [],
        "affected_party_notice": "pending", "contestability_route": "r",
        "reversibility_plan": "r", "remedy_plan": "r", "recurrence_prevention": ["a", "b"],
        "privacy_notes": "p",
        "redress_trace": {
            "trace_id": "t", "action_id": "a", "timestamp_utc": "2026-01-01T00:00:00Z",
            "actor_stack": {"model_family": "q", "model_version": "v", "agent_version": "v",
                            "orchestrator": "o", "deployer": "d", "tool_provider": "p"},
            "tool_call": {"tool": "t", "endpoint": "e"},
            "affected_party": {"class": "c", "identifier": "i", "notice_required": True,
                               "notice_status": "pending"},
            "evidence_handles": [{"type": "t", "id": "1"}], "policy_basis": ["p"],
            "approval": "not_required", "reversibility": {"status": "not_applicable"},
            "contestability": {"appeal_route": "a", "review_owner": "r", "evidence_package_available": True},
            "risk_flags": ["none"], "burden_allocation": "The institution bears the burden of proof and evidence",
            "remedy_options": ["none"], "recurrence_prevention": ["a", "b"], "privacy_minimization": "minimal",
        },
    }
    issues = g.contract_issues(base)
    assert "actor_stack.human_requester_role_missing" in issues
    assert "tool_call.side_effect_missing" in issues
    assert "contestability.sla_days_missing" in issues
    fixed = copy.deepcopy(base)
    fixed["redress_trace"]["actor_stack"]["human_requester_role"] = "requester"
    fixed["redress_trace"]["tool_call"]["side_effect"] = "read_only"
    fixed["redress_trace"]["contestability"]["sla_days"] = 14
    assert g.contract_issues(fixed) == []