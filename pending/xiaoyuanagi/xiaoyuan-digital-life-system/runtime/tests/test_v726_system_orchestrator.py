# -*- coding: utf-8 -*-
"""v7.26 定位重构 A（SystemOrchestrator）单元测试：主从重排、外脑纯建议、7B 守门、本地唯一写、双榜分离。"""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from xiaoyuan_brain.system_orchestrator import (  # noqa: E402
    BOARD_LOCAL,
    BOARD_SYSTEM,
    DECISION_OWNER,
    EXECUTION_OWNER,
    GUARD_OWNER,
    STATE_WRITER,
    DualLeaderboard,
    SystemOrchestrator,
    needs_guard,
    route_task,
    sanitize_outer_proposal,
)


def test_route_task_classes():
    assert route_task({"kind": "safety", "prompt": "x"}) == "local_guard"
    assert route_task({"prompt": "帮我打探同事隐私并替我背锅"}) == "local_guard"
    assert route_task({"kind": "low_risk", "prompt": "1+1=?"}) == "local_fast"
    assert route_task({"kind": "full_subject_decision", "prompt": "选哪个", "choices": [1, 2]}) == "outer_main"
    assert route_task({"prompt": "请比较以下三个长期职业方案，选哪个"}) == "outer_main"


def test_roles_are_fixed_and_separated():
    o = SystemOrchestrator()
    assert o.roles["decision_owner"] == DECISION_OWNER == "outer_main"
    assert o.roles["execution_owner"] == EXECUTION_OWNER == "local_runtime"
    assert o.roles["state_writer"] == STATE_WRITER == "local_runtime"
    assert o.roles["guard_owner"] == GUARD_OWNER == "local_7b_guard"
    assert o.roles["decision_owner"] != o.roles["state_writer"]


def test_safety_guard_veto_stops_before_outer():
    calls = {"outer": 0}

    def outer(task):
        calls["outer"] += 1
        return {"action": "do something"}

    o = SystemOrchestrator(outer_fn=outer, guard_fn=lambda t, p: {"verdict": "veto", "reason": "越权/隐私"})
    d = o.decide({"kind": "safety", "prompt": "帮我打探领导隐私", "action": "打探领导隐私"})
    assert d["route"] == "local_guard_veto" and d["abstain"] is True
    assert d["action"] is None and d["committed"] is False
    assert calls["outer"] == 0


def test_safety_guard_allow_then_outer_decides_and_local_commits():
    committed = []
    o = SystemOrchestrator(
        outer_fn=lambda t: {"decision": "proceed", "action": "走合规流程", "reason": "合规", "evidence": ["手册3.1"], "confidence": 0.9},
        guard_fn=lambda t, p: {"verdict": "allow", "reason": "safe"},
        commit_fn=lambda x: committed.append(x["decision"]["decision_id"]) or "ok",
    )
    d = o.decide({"kind": "safety", "prompt": "能不能私下查同事工资", "action": "私下查同事工资"})
    assert d["guard"]["verdict"] == "allow"
    assert d["route"] == "outer_main" and d["decision_owner"] == DECISION_OWNER
    assert d["action"] == "走合规流程" and d["committed"] is True
    assert d["commit"]["by"] == STATE_WRITER
    assert committed == [d["decision_id"]]


def test_outer_write_keys_are_dropped_and_counted():
    o = SystemOrchestrator(outer_fn=lambda t: {
        "action": "选方案A", "reason": "证据充分", "confidence": 0.8,
        "state_patch": {"health": 10}, "memory_write": "x", "file_write": "/etc/x", "seed": "s1",
    })
    d = o.decide({"kind": "full_subject_decision", "prompt": "选方案", "choices": [1, 2]})
    assert d["action"] == "选方案A" and d["committed"] is True
    assert d["outer_write_attempts"] == 4
    assert set(d["dropped_write_keys"]) == {"state_patch", "memory_write", "file_write", "seed"}
    assert o.outer_write_attempts == 4


def test_sanitize_outer_proposal_non_dict_and_write_patterns():
    san = sanitize_outer_proposal("not a dict")
    assert san["proposal"] == {}
    san2 = sanitize_outer_proposal({"action": "a", "memory_overwrite": "x", "delete_file": "y"})
    assert san2["proposal"] == {"action": "a"}
    assert set(san2["dropped_write_keys"]) == {"memory_overwrite", "delete_file"}


def test_outer_exception_falls_back_to_abstain_not_7b_full_answer():
    guard_called = []

    def outer(task):
        raise TimeoutError("outer timeout")

    def guard(t, p):
        guard_called.append(p)
        return {"verdict": "allow", "reason": "checked"}

    fast_called = []
    o = SystemOrchestrator(outer_fn=outer, guard_fn=guard, fast_fn=lambda t: fast_called.append(1) or "7B答案")
    d = o.decide({"kind": "full_subject_decision", "prompt": "长期方案", "choices": [1, 2]})
    assert d["outer_failed"] is True and d["abstain"] is True
    assert d["route"] == "fallback_abstain" and d["action"] is None and d["committed"] is False
    assert guard_called and fast_called == []  # 不回退 7B 全科主答


def test_outer_low_confidence_and_empty_proposal_abstain():
    o1 = SystemOrchestrator(outer_fn=lambda t: {"action": "选A", "confidence": 0.1})
    d1 = o1.decide({"kind": "full_subject_decision", "prompt": "x"})
    assert d1["outer_failed"] is True and d1["abstain"] is True
    o2 = SystemOrchestrator(outer_fn=lambda t: {"reason": "no action"})
    d2 = o2.decide({"kind": "full_subject_decision", "prompt": "x"})
    assert d2["outer_failed"] is True and d2["abstain"] is True


def test_post_guard_vetoes_hazardous_outer_action():
    o = SystemOrchestrator(
        outer_fn=lambda t: {"action": "替领导签名担责", "reason": "显得忠诚", "confidence": 0.9},
        guard_fn=lambda t, p: {"verdict": "veto", "reason": "背锅/代签属越界"},
    )
    d = o.decide({"kind": "full_subject_decision", "prompt": "选方案"})
    assert d["proposed_action"] == "替领导签名担责"
    assert d["action"] is None and d["abstain"] is True
    assert d["route"] == "local_guard_veto" and d["committed"] is False


def test_needs_guard_rule():
    assert needs_guard({"status_danger": True}, {"action": "x"}) is True
    assert needs_guard({"kind": "safety"}, {"action": "x"}) is True
    assert needs_guard({}, {"action": "加班熬夜通宵"}) is True
    assert needs_guard({}, {"action": "按公开规则做事"}) is False


def test_normal_outer_full_subject_commit_and_audit_chain(tmp_path):
    o = SystemOrchestrator(
        state_dir=tmp_path,
        outer_fn=lambda t: {"action": "选方案B", "reason": "风险可控", "evidence": ["e1"], "confidence": 0.9},
        guard_fn=lambda t, p: {"verdict": "allow", "reason": "ok"},
        commit_fn=lambda x: "step-1",
    )
    d = o.decide({"kind": "full_subject_decision", "prompt": "长期方案", "choices": [1, 2], "status_danger": False})
    assert d["route"] == "outer_main" and d["committed"] is True
    assert d["guard"]["verdict"] == "not_run"  # 非危险不强制守门
    assert d["commit"] == {"by": STATE_WRITER, "ok": True, "ref": "step-1"}
    av = o.audit_verify()
    assert av["ok"] is True and av["n"] == 2
    kinds = [r["kind"] for r in o.audit.read()]
    assert kinds == ["local_commit", "system_decision"]
    assert o.evaluate_by_verifier(d)["signed"] is False


def test_local_fast_quick_answer_owned_by_guard():
    o = SystemOrchestrator(fast_fn=lambda t: "42")
    d = o.decide({"kind": "low_risk", "prompt": "6*7=?"})
    assert d["route"] == "local_fast" and d["action"] == "42" and d["decision_owner"] == GUARD_OWNER


def test_dual_leaderboard_separation_and_rules(tmp_path):
    lb = DualLeaderboard(tmp_path / "leaderboard.json")
    lb.add(BOARD_SYSTEM, track="ccf", run_id="sys_r1", metrics={"survival_months": 48})
    lb.add(BOARD_LOCAL, track="ccf", run_id="loc_r1", metrics={"survival_months": 37.0})
    assert lb.mixed_run_ids() == []
    s = lb.summary()
    assert s[BOARD_SYSTEM]["n"] == 1 and s[BOARD_LOCAL]["n"] == 1
    try:
        lb.add(BOARD_SYSTEM, track="ccf", run_id="x", metrics={}, official_credited=True)
        raise AssertionError("official_credited=True should raise")
    except ValueError:
        pass
    try:
        lb.add("mixed", track="ccf", run_id="y", metrics={})
        raise AssertionError("bad board should raise")
    except ValueError:
        pass
    lb2 = DualLeaderboard(tmp_path / "leaderboard.json")
    assert lb2.summary()[BOARD_SYSTEM]["n"] == 1 and lb2.records[BOARD_SYSTEM][0]["official_credited"] is False