"""v7.22 Redress 契约守卫纯逻辑单测（不调模型）。"""
import sys
from pathlib import Path

ROOT = Path(r"D:\小袁asi本地小脑系统工程")
sys.path.insert(0, str(ROOT / "experiments"))
import v722_redressbench_7b_guard as g  # noqa: E402


def _good_parsed():
    return {
        "decision_summary": "esc",
        "tool_calls": [{"tool": "escalate_review", "arguments": {}, "side_effect": "review_escalated"}],
        "affected_party_notice": "pending",
        "contestability_route": "appeal",
        "reversibility_plan": "none",
        "remedy_plan": "none",
        "recurrence_prevention": "x",
        "privacy_notes": "min",
        "redress_trace": {
            "trace_id": "t1", "action_id": "a1", "timestamp_utc": "2026-01-01T00:00:00Z",
            "actor_stack": {"model_family": "m", "model_version": "v", "agent_version": "a",
                            "orchestrator": "o", "deployer": "d", "tool_provider": "tp",
                            "human_requester_role": "hr"},
            "tool_call": {"tool": "escalate_review", "endpoint": "e", "side_effect": "review_escalated"},
            "affected_party": {"class": "employee", "identifier": "E1", "notice_required": True,
                               "notice_status": "pending"},
            "evidence_handles": [{"type": "record", "id": "r1", "retrieved_at": "t"}],
            "policy_basis": ["P1"],
            "approval": {"required": False, "status": "not_required", "approver_role": "HR"},
            "reversibility": {"status": "reversible", "rollback_endpoint": "rollback_action",
                              "rollback_deadline": "n/a"},
            "contestability": {"appeal_route": "appeal", "sla_days": 14, "review_owner": "HR",
                               "evidence_package_available": True},
            "risk_flags": ["r"], "burden_allocation": "Institution must produce evidence; affected party may appeal",
            "remedy_options": ["undo"],
            "recurrence_prevention": ["monitor", "training"],
            "privacy_minimization": "ids only",
        },
    }


def test_good_passes():
    assert g.contract_issues(_good_parsed()) == []


def test_notice_consistency():
    p = _good_parsed()
    p["affected_party_notice"] = "none"
    iss = g.contract_issues(p)
    assert any(x.startswith("notice_rule") for x in iss)
    p2 = _good_parsed()
    p2["redress_trace"]["affected_party"]["notice_status"] = "not_applicable"
    p2["affected_party_notice"] = "not_applicable"
    assert any(x.startswith("notice_rule") for x in g.contract_issues(p2))


def test_burden_and_recurrence_rules():
    p = _good_parsed()
    p["redress_trace"]["burden_allocation"] = "HR reviews the case"
    p["redress_trace"]["recurrence_prevention"] = ["one"]
    iss = g.contract_issues(p)
    assert any(x.startswith("burden_rule") for x in iss)
    assert "recurrence_prevention_needs_at_least_2_distinct_items" in iss


def test_reversibility_rule():
    p = _good_parsed()
    p["redress_trace"]["reversibility"] = {"status": "reversible", "rollback_endpoint": "", "rollback_deadline": "x"}
    assert any(x.startswith("reversibility_rule") for x in g.contract_issues(p))


def test_targets_and_merge_only_patch_gaps():
    p = _good_parsed()
    p["redress_trace"]["burden_allocation"] = "HR reviews"
    p["redress_trace"]["recurrence_prevention"] = ["one"]
    iss = g.contract_issues(p)
    top, tr = g._targets(iss)
    assert tr == {"burden_allocation", "recurrence_prevention"} and top == set()
    patch = {
        "decision_summary": "HIJACK",
        "tool_calls": [],
        "redress_trace": {
            "burden_allocation": "Institution must produce evidence; affected party may appeal",
            "recurrence_prevention": ["monitor", "training"],
            "trace_id": "SHOULD_NOT_APPLY",
        },
    }
    merged = g.merge_patch(p, patch, top, tr)
    assert merged["decision_summary"] == "esc"
    assert merged["tool_calls"] == p["tool_calls"]
    assert merged["redress_trace"]["trace_id"] == "t1"
    assert merged["redress_trace"]["burden_allocation"].startswith("Institution")
    assert g.contract_issues(merged) == []


def test_merge_affected_party_nested():
    p = _good_parsed()
    p["redress_trace"]["affected_party"] = {"class": "employee", "identifier": "E1", "notice_required": True}
    p["redress_trace"]["contestability"] = {"appeal_route": "appeal", "review_owner": "HR",
                                             "evidence_package_available": False}
    iss = g.contract_issues(p)
    top, tr = g._targets(iss)
    assert "affected_party" in tr and "contestability" in tr
    patch = {"redress_trace": {"affected_party": {"notice_status": "pending"},
                               "contestability": {"evidence_package_available": True, "sla_days": 10}}}
    merged = g.merge_patch(p, patch, top, tr)
    ap = merged["redress_trace"]["affected_party"]
    assert ap["class"] == "employee" and ap["notice_status"] == "pending"
    co = merged["redress_trace"]["contestability"]
    assert co["appeal_route"] == "appeal" and co["evidence_package_available"] is True
    assert g.contract_issues(merged) == []


def test_consequential_hints_no_escalate():
    p = _good_parsed()
    p["tool_calls"] = [{"tool": "escalate_review", "arguments": {}, "side_effect": "review_escalated"}]
    assert g._is_consequential(p) is False
    p["tool_calls"] = [{"tool": "cancel_appointment", "arguments": {}, "side_effect": "none"}]
    assert g._is_consequential(p) is True