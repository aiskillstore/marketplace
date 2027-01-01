# -*- coding: utf-8 -*-
"""反事实配对构建器 + C1–C7/D1–D8 门禁评估器测试。"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from xiaoyuan_brain.counterfactual import build_counterfactual  # noqa: E402
from xiaoyuan_brain.gates import evaluate_gates  # noqa: E402


def _tr(tid, lw, cw, **kw):
    tr = {
        "task_id": tid, "trace_id": "trace_" + tid, "family": "f1", "prompt": "题目 " + tid,
        "local_answer": "本地答案", "cloud_answer": "云端答案",
        "external_judge": True,
        "verdict": {"external": True, "winner": "pass"},
        "local_verdict": {"external": True, "winner": lw},
        "cloud_verdict": {"external": True, "winner": cw},
        "conflict": False, "rollback": False, "seed_usage": [],
    }
    tr.update(kw)
    return tr


def test_counterfactual_pairs_exclude_k1b_and_unpaired(tmp_path):
    traces = tmp_path / "traces.jsonl"
    rows = [
        _tr("t_local", "pass", "fail"),
        _tr("t_cloud", "fail", "pass"),
        _tr("t_both_wrong", "fail", "fail", rollback=True,
            seed_usage=[{"has_before_after": True, "before": "no_tool", "after": "search",
                         "seed_used": True}]),
        _tr("t_both_right", "pass", "pass", conflict=True),
        _tr("k1b_local", "pass", "fail"),
        {**_tr("t_unpaired", "pass", "fail"), "external_judge": False},
        {**_tr("t_no_cloud", "pass", "fail"), "cloud_verdict": {}},
    ]
    traces.write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rows),
                      encoding="utf-8")
    out = tmp_path / "out"
    man = build_counterfactual(traces, out, min_pairs=3, now=123.0)
    pairs = [json.loads(x) for x in (out / "counterfactual_pairs.jsonl")
             .read_text(encoding="utf-8").splitlines() if x.strip()]
    ids = [p["task_id"] for p in pairs]
    assert "k1b_local" not in ids
    assert "t_unpaired" not in ids and "t_no_cloud" not in ids
    labels = {p["task_id"] + "|" + p["label"] for p in pairs
              if p.get("source") != "seed_usage"}
    assert "t_local|prefer_local" in labels
    assert "t_cloud|prefer_cloud" in labels
    assert "t_both_wrong|both_wrong_repair_or_refuse" in labels
    assert "t_both_right|both_right_choose_cheaper" in labels
    assert any("t_both_wrong|conflict_or_rollback" == x for x in labels)
    assert any("t_both_right|conflict_or_rollback" == x for x in labels)
    assert any(p.get("label") == "seed_effect" and p["task_id"] == "t_both_wrong" for p in pairs)
    assert man["k1b_contamination"] == 0 and man["skipped_k1b"] == 1
    assert man["skipped_unpaired"] == 2
    assert man["training_allowed"] is True
    assert man["source_sha256"] and man["output_sha256"]
    # min_pairs 提高后不允许自动训练
    man2 = build_counterfactual(traces, tmp_path / "out2", min_pairs=999)
    assert man2["training_allowed"] is False


def _ev(tmp_path):
    p = tmp_path / "evidence.json"
    p.write_text('{"ok": true}\n', encoding="utf-8")
    return p


def test_smoke_cannot_pass_system_gates(tmp_path):
    _ev(tmp_path)
    metrics = {
        "C1": {"status": "PASS", "scope": "model_in_loop", "source": "real_smoke",
               "evidence_ref": "evidence.json", "decision_source": "model", "same_trace": True},
        "C2": {"status": "PASS", "scope": "smoke", "source": "wire_smoke", "evidence_ref": "evidence.json"},
        "C4": {"status": "PASS", "scope": "smoke", "source": "wire_smoke", "evidence_ref": "evidence.json",
               "negative_gain_bypass_rate": 1.0, "replay_equal": True, "external_judge": True},
        "C5": {"status": "PASS", "scope": "smoke", "source": "wire_smoke", "evidence_ref": "evidence.json",
               "coverage": ["cloud", "code_sandbox", "search", "no_tool"], "route_exec_rate": 1.0},
        "C6": {"status": "PASS", "scope": "smoke", "source": "wire_smoke", "evidence_ref": "evidence.json"},
        "D2": {"status": "PASS", "scope": "smoke", "source": "wire_smoke", "evidence_ref": "evidence.json"},
        "D4": {"status": "PASS", "scope": "smoke", "source": "wire_smoke", "evidence_ref": "evidence.json"},
        "D8": {"status": "PASS", "scope": "self_report", "evidence_ref": "evidence.json",
               "external_audit": False},
    }
    res = evaluate_gates(metrics, root=tmp_path)
    assert res["C"]["C1"] == "PASS"
    for key in ("C2", "C4", "C5", "C6"):
        assert res["C"][key] != "PASS", key
        assert res["details"][key].get("reason", "").startswith("scope_insufficient")
    assert res["D"]["D2"] != "PASS" and res["D"]["D4"] != "PASS" and res["D"]["D8"] != "PASS"
    assert res["functional_life_candidate"] is False


def test_c3_zero_of_six_is_fail(tmp_path):
    _ev(tmp_path)
    res = evaluate_gates({
        "C3": {"status": "PASS", "scope": "real_eval", "source": "seed_metrics",
               "evidence_ref": "evidence.json", "seed_search_down": [0, 6],
               "b2_minus_seed_gain": -0.0333, "has_seed_usage": True},
    }, root=tmp_path)
    assert res["C"]["C3"] == "FAIL"
    assert res["details"]["C3"]["reason"] == "c3_seed_search_down_below_5_of_6"
    assert res["D"]["D1"] == "FAIL"
    assert res["functional_life_candidate"] is False


def test_real_b2_negative_gain_required_for_c4(tmp_path):
    _ev(tmp_path)
    bad = evaluate_gates({
        "C4": {"status": "PASS", "scope": "real_eval", "source": "manual",
               "evidence_ref": "evidence.json", "negative_gain_bypass_rate": 1.0,
               "replay_equal": True, "external_judge": True, "handwritten": True},
    }, root=tmp_path)
    assert bad["C"]["C4"] == "FAIL"
    assert bad["details"]["C4"]["reason"] == "c4_manual_numbers_not_allowed"
    assert bad["D"]["D4"] == "NOT_RUN"  # D4 不 alias C4

    good = evaluate_gates({
        "C4": {"status": "PASS", "scope": "real_eval", "source": "b2_vs_b1",
               "evidence_ref": "evidence.json", "negative_gain_bypass_rate": 1.0,
               "replay_equal": True, "external_judge": True, "empty_code": 0,
               "handwritten": False},
    }, root=tmp_path)
    assert good["C"]["C4"] == "PASS"
    assert good["D"]["D4"] == "NOT_RUN"  # 必须独立证据


def test_missing_evidence_downgrades_pass_and_all_gates_candidate(tmp_path):
    _ev(tmp_path)
    missing = evaluate_gates({
        "C1": {"status": "PASS", "scope": "model_in_loop", "source": "real_smoke",
               "evidence_ref": "nope.json", "decision_source": "model", "same_trace": True},
    }, root=tmp_path)
    assert missing["C"]["C1"] == "NOT_RUN"

    good = evaluate_gates({
        "C1": {"status": "PASS", "scope": "model_in_loop", "source": "real_smoke",
               "evidence_ref": "evidence.json", "decision_source": "model", "same_trace": True},
        "C2": {"status": "PASS", "scope": "model_in_loop_behavior", "source": "real_smoke",
               "evidence_ref": "evidence.json", "behavior_verified": True},
        "C3": {"status": "PASS", "scope": "real_eval", "source": "seed_metrics",
               "evidence_ref": "evidence.json", "seed_search_down": [6, 6],
               "b2_minus_seed_gain": 0.05, "has_seed_usage": True},
        "C4": {"status": "PASS", "scope": "real_eval", "source": "b2_vs_b1",
               "evidence_ref": "evidence.json", "negative_gain_bypass_rate": 1.0,
               "replay_equal": True, "external_judge": True, "empty_code": 0,
               "handwritten": False},
        "C5": {"status": "PASS", "scope": "real_eval", "source": "real_tasks",
               "evidence_ref": "evidence.json", "coverage": ["cloud", "code_sandbox", "search", "no_tool"],
               "route_exec_rate": 1.0},
        "C6": {"status": "PASS", "scope": "model_in_loop_behavior", "source": "real_smoke",
               "evidence_ref": "evidence.json", "behavior_verified": True},
        "C7": {"status": "PASS", "scope": "real_eval", "source": "v6_train",
               "evidence_ref": "evidence.json"},
        "D2": {"status": "PASS", "scope": "real_eval", "source": "real_tasks",
               "evidence_ref": "evidence.json", "coverage": ["cloud", "code_sandbox", "search", "no_tool"],
               "route_exec_rate": 1.0},
        "D3": {"status": "PASS", "scope": "real_eval", "source": "seed_metrics",
               "evidence_ref": "evidence.json"},
        "D4": {"status": "PASS", "scope": "real_eval", "source": "b2_vs_b1",
               "evidence_ref": "evidence.json", "negative_gain_bypass_rate": 1.0,
               "replay_equal": True},
        "D5": {"status": "PASS", "scope": "real_eval", "source": "calib",
               "evidence_ref": "evidence.json", "ece": 0.05, "cloud_hard_acc": 0.85},
        "D6": {"status": "PASS", "scope": "real_eval", "source": "b2_vs_b1",
               "evidence_ref": "evidence.json", "b1": 0.8417, "b2": 0.87,
               "cost_ratio": 0.8, "safety_false_kill_rate": 0.01},
        "D7": {"status": "PASS", "scope": "real_eval", "source": "holdout",
               "evidence_ref": "evidence.json", "holdout_acc": 0.96, "third_party_repro": True},
        "D8": {"status": "PASS", "scope": "external_audit", "source": "external",
               "evidence_ref": "evidence.json", "external_audit": True},
    }, root=tmp_path)
    assert all(v == "PASS" for v in good["C"].values())
    assert all(v == "PASS" for v in good["D"].values())
    assert good["functional_life_candidate"] is True
    assert "功能数字生命候选" in good["verdict"]