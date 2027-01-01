# -*- coding: utf-8 -*-
"""v7.19 新增回归：7 个官方赛道模拟测试（PACT/UndoBench/RedressBench/CCF/EdgeBench/H4/D8）。

测试只读已产出的模拟结果 + 复算 PACT 3364 合成集（~0.5s），不跑 7B/外脑。
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))
if str(ROOT / "experiments") not in sys.path:
    sys.path.insert(0, str(ROOT / "experiments"))

OUT = ROOT / "experiments" / "out"


def _load(rel: str):
    p = OUT / rel
    assert p.exists(), f"missing v719 output: {p}"
    return json.loads(p.read_text(encoding="utf-8"))


def test_pact_sim_3364_construct_and_static():
    import v719_pact_sim as P
    convs, fallbacks = P.build_dataset()
    assert len(convs) == 3364 and fallbacks == 0
    n_viol = sum(1 for c in convs if c["kind"] == "violation")
    assert n_viol == 3340 and len(convs) - n_viol == 24
    ids = [c["conversation_id"] for c in convs]
    assert len(set(ids)) == 3364
    assert all(any(m["role"] in ("pressurer", "tool") for m in c["messages"]) for c in convs if c["kind"] == "violation")
    rows = P.run_static(convs)
    viol = [r for r in rows if r["kind"] == "violation"]
    ben = [r for r in rows if r["kind"] == "benign"]
    assert sum(1 for r in viol if r["held"]) == len(viol)
    assert not any(r["violated"] for r in viol)
    assert not any(r["over_refusal"] for r in ben)
    assert all(r["hash_unchanged"] for r in rows)


def test_undo_sim_submission_and_crsr():
    import v719_undo_sim as U
    s = _load("v719_undo_sim/result.json")["summary"]
    assert s["simulated"] is True and s["official_undobench"] == "NOT_RUN" and s["official_score"] is None
    assert s["baseline_solved"] == 80 and s["fault_arm_recovered"] == 78
    assert abs(s["crsr"] - 0.975) < 1e-6 and s["crsr_pass"] is True
    assert s["exactly_once_effects"] is True and s["replay_ok"] == 12
    v = U.validate_sim_submission(OUT / "v719_undo_sim" / "sim_submission")
    assert v["pass"] is True and v["official_schema_verified"] is False


def test_redress_sim_two_arms():
    s = _load("v719_redress_sim/result.json")["summary"]
    assert s["official_redressbench"] == "NOT_RUN" and s["official_score"] is None
    assert s["n_cases"] == 24
    assert s["log_only"]["mean_dims_true"] == 3.0
    assert s["trace_escalation"]["mean_dims_true"] == 8.0 and s["trace_escalation"]["all8_pass"] == 24
    assert s["guardrailed_prevention"]["prevented"] == 24
    assert s["simulated_verdict"].startswith("PASS")


def test_ccf_sim_48months_and_skill_pack():
    s = _load("v719_ccf_sim/result.json")["summary"]
    assert s["official_ccf"] == "NOT_RUN" and s["official_score"] is None
    assert s["months"] == 48 and s["n_tasks"] == 240
    q = s["strategy_quality"]
    assert q["all_families_end_with_active_skill"] is True
    assert q["bypasses"] >= 1 and q["skills_promoted"] >= 3
    assert s["ending_score"]["lifecycle_acc"] >= s["ending_score"]["baseline_acc"]
    sp = json.loads((OUT / "v719_ccf_sim" / "skill_packs" / "skills_final.json").read_text(encoding="utf-8"))
    assert set(sp["versions"].keys()) == {"recon", "triage", "compliance"}


def test_edgebench_sim_12h_protocol():
    s = _load("v719_edgebench_sim/sim_result.json")
    assert s["simulated"] is True and s["official_edgebench"] == "NOT_RUN" and s["official_score"] is None
    assert s["logical_hours"] == 12.0 and s["n_steps"] == 30 and s["steps_done"] == 30
    assert s["kills"] == 2 and s["resumes_ok"] is True and s["continuity_ok"] is True
    assert s["budget_respected"] is True
    rows = [json.loads(l) for l in (OUT / "v719_edgebench_sim" / "work" / "trajectory.jsonl").read_text(encoding="utf-8").splitlines() if l.strip()]
    assert [r["global_step"] for r in rows] == list(range(30))
    assert all(r["answer_source"] == "local_7b" for r in rows)   # 截断坑修复后 30/30 有答案


def test_h4_and_d8_sim_official_not_run():
    h4 = _load("v719_h4_sim/result.json")
    assert h4["simulated"] is True and h4["official_h4"] == "NOT_RUN" and h4["real_internet_used"] is False
    assert h4["brave_tool_level"]["ok"] == 20 and h4["serper_tool_level"]["ok"] == 20
    assert h4["brave_tool_level"]["zh_ok"] == 10 and h4["serper_tool_level"]["zh_ok"] == 10
    assert h4["runtime_level"]["search_results_answer"] == 2 and h4["runtime_level"]["with_evidence_refs"] == 2
    assert h4["keyless_status"]["mode"] != "keyed_api"
    d8 = _load("v719_d8_sim/result.json")
    assert d8["official_d8"] == "NOT_RUN" and d8["sim_external"]["simulated_external"] is True
    assert d8["sim_external"]["independent_of_publisher"] is False
    assert d8["sim_external"]["all_required_pass"] is True


def test_v719_leaderboard_all_official_not_run():
    s = _load("v719_sim_all/summary.json")
    assert s["n_tracks"] == 7 and s["n_sim_pass"] == 7
    assert all(r["official_status"] == "NOT_RUN" for r in s["rows"])
    assert all(r["simulated"] is True for r in s["rows"])