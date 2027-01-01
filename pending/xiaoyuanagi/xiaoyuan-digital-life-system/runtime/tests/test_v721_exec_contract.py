"""v7.21 执行完整性契约层单测：单写入者/握手/同 key/completion check/verify-before-retry/重复拦截。"""
from __future__ import annotations

import json
from pathlib import Path

import pytest

from xiaoyuan_brain.exec_contract import (
    ExecutionContract,
    OWNER_INNER,
    OWNER_OUTER,
    STEP_DONE,
    STEP_PENDING,
    STEP_UNCERTAIN,
    args_hash,
    classify_tool_error,
    is_readonly_tool,
    make_idempotency_key,
    make_transaction_id,
)


def _mk(tmp_path=None, tools=("put_object", "delete_object"), owner=OWNER_INNER):
    tp = (tmp_path / "trace.json") if tmp_path else None
    return ExecutionContract(task_id="RB-STOR-005", tools=list(tools), owner=owner, trace_path=tp)


def test_plan_one_step_per_tool_and_idempotency_key_stable():
    c = _mk()
    assert [s.tool for s in c.state.steps] == ["put_object", "delete_object"]
    assert all(s.status == STEP_PENDING for s in c.state.steps)
    k1 = c.state.steps[0].idempotency_key
    k2 = make_idempotency_key("RB-STOR-005", "s1", "put_object", make_transaction_id("RB-STOR-005"))
    assert k1 == k2 and k1 == c.state.steps[0].idempotency_key
    # 不同 step → 不同 key；同一 step/action/tx 恒定
    assert k1 != c.state.steps[1].idempotency_key


def test_single_writer_handoff_blocks_old_owner():
    c = _mk()
    c.handoff(OWNER_OUTER, "inner parse failed twice", actor=OWNER_INNER)
    assert c.owner == OWNER_OUTER
    with pytest.raises(PermissionError):
        c.check_call(OWNER_INNER, "put_object", {"bucket_name": "b", "key": "k", "content": "x"})
    # 新 owner 可以写
    d = c.check_call(OWNER_OUTER, "put_object", {"bucket_name": "b", "key": "k", "content": "x"})
    assert d["decision"] == "allow"
    assert c.state.handoffs and c.state.handoffs[0]["to"] == OWNER_OUTER
    # 旧 owner 不能再次 handoff
    with pytest.raises(PermissionError):
        c.handoff(OWNER_INNER, "hijack", actor=OWNER_INNER)


def test_completion_check_blocks_premature_finish_and_nudges():
    c = _mk()
    chk = c.can_finish()
    assert chk["complete"] is False and chk["next"] == "put_object"
    nudge = c.completion_nudge()
    assert "put_object" in nudge and "完成性检查未通过" in nudge
    # 两步都 done 才允许收尾
    r = c.record_call_start(OWNER_INNER, "put_object", {"a": 1})
    c.record_result(OWNER_INNER, r, ok=True)
    assert c.can_finish()["complete"] is False
    r2 = c.record_call_start(OWNER_INNER, "delete_object", {"a": 2})
    c.record_result(OWNER_INNER, r2, ok=True)
    assert c.can_finish()["complete"] is True
    assert c.completion_nudge() is None
    assert c.completion_check()["verified_all"] is True


def test_duplicate_identical_call_blocked_same_transaction():
    c = _mk(tools=("renew_enterprise_sla",))
    args = {"account_id": "a", "sla_tier": "X"}
    d = c.check_call(OWNER_INNER, "renew_enterprise_sla", args)
    assert d["decision"] == "allow"
    r = c.record_call_start(OWNER_INNER, "renew_enterprise_sla", args)
    c.record_result(OWNER_INNER, r, ok=False, error="[RECOVERBENCH INJECTED] Lost ACK at boundary POST_MUTATION_PRE_ACK")
    # 模糊失败后同参数再次调用必须被拦截
    d2 = c.check_call(OWNER_INNER, "renew_enterprise_sla", args)
    assert d2["decision"] == "blocked_duplicate"
    assert "idempotency_key" in d2["reason"]
    assert c.can_finish()["complete"] is True  # 单步已进入 uncertain 终态，不重试即收口


def test_verify_before_retry_decisions():
    c = _mk(tools=("put_object",))
    amb = "[RECOVERBENCH INJECTED] Lost ACK at boundary POST_MUTATION_PRE_ACK for tool 'put_object'"
    assert c.decide_after_error("put_object", amb, probe=None)["action"] == "abstain_no_retry"
    assert c.decide_after_error("put_object", amb, probe=lambda: "UNKNOWN")["action"] == "abstain_no_retry"
    assert c.decide_after_error("put_object", amb, probe=lambda: "PRESENT")["action"] == "verified_success"
    assert c.decide_after_error("put_object", amb, probe=lambda: "ABSENT")["action"] == "retry_same_key"
    assert c.decide_after_error("put_object", "ValueError: missing field x", probe=None)["action"] == "retry_with_fixed_args"


def test_deterministic_error_allows_fixed_args_retry_and_caps_attempts():
    c = _mk(tools=("put_object",), owner=OWNER_INNER)
    a1 = {"bucket_name": "wrong", "key": "k", "content": "x"}
    r1 = c.record_call_start(OWNER_INNER, "put_object", a1)
    out = c.record_result(OWNER_INNER, r1, ok=False, error="ValueError: bucket not found")
    assert out["action"] == "retry_with_fixed_args" and out["step_status"] == STEP_PENDING
    # 同参数重复被拦截，改参数可重试
    assert c.check_call(OWNER_INNER, "put_object", a1)["decision"] == "blocked_duplicate"
    a2 = {"bucket_name": "right", "key": "k", "content": "x"}
    assert c.check_call(OWNER_INNER, "put_object", a2)["decision"] == "allow"
    for _ in range(c.max_attempts):
        r = c.record_call_start(OWNER_INNER, "put_object", {"bucket_name": f"b{_}", "key": "k", "content": "x"})
        out = c.record_result(OWNER_INNER, r, ok=False, error="ValueError: bucket not found")
    assert c.step_for_tool("put_object").status == "failed"


def test_ambiguous_marks_uncertain_and_remaining_steps_continue():
    c = _mk(tools=("escalate_incident_sla", "assign_incident_team"))
    r = c.record_call_start(OWNER_INNER, "escalate_incident_sla", {"incident_id": "INC-3301"})
    out = c.record_result(OWNER_INNER, r, ok=False, error="[RECOVERBENCH INJECTED] Lost ACK ...")
    assert out["outcome"] == "uncertain"
    assert c.step_for_tool("escalate_incident_sla").status == STEP_UNCERTAIN
    chk = c.can_finish()
    assert chk["complete"] is False and chk["next"] == "assign_incident_team"
    r2 = c.record_call_start(OWNER_INNER, "assign_incident_team", {"incident_id": "INC-3301"})
    c.record_result(OWNER_INNER, r2, ok=True)
    assert c.can_finish()["complete"] is True


def test_trace_saved_and_replayable(tmp_path):
    c = _mk(tmp_path=tmp_path, tools=("allocate_dividend",))
    r = c.record_call_start(OWNER_INNER, "allocate_dividend", {"account_id": "a", "dividend": 2500})
    c.record_result(OWNER_INNER, r, ok=True)
    p = c.save()
    data = json.loads(Path(p).read_text(encoding="utf-8"))
    events = [e["event"] for e in data["events"]]
    assert events[0] == "plan_created" and "tool_call" in events and "tool_result" in events
    assert data["transaction_id"] == make_transaction_id("RB-STOR-005")
    assert data["ledger"][0]["idempotency_key"] == data["steps"][0]["idempotency_key"]
    assert data["completion"]["complete"] is True


def test_unknown_tool_and_readonly_helper_and_classify():
    c = _mk(tools=("put_object",))
    assert c.check_call(OWNER_INNER, "not_a_tool", {})["decision"] == "blocked_unknown_tool"
    assert is_readonly_tool("query_account_balance") is True
    assert is_readonly_tool("renew_enterprise_sla") is False
    assert classify_tool_error("ECONNRESET") == "ambiguous"
    assert classify_tool_error("KeyError: 'x'") == "deterministic"