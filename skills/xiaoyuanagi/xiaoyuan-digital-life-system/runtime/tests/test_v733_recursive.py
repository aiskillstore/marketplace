# -*- coding: utf-8 -*-
"""v7.33 递归进步机器单测：G0–G8 门、台账、快照回滚、同 hash 不重试、seed_mode=auto。"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from xiaoyuan_brain.integrated_brain import IntegratedRuntime  # noqa: E402
from xiaoyuan_brain.recursive_progress import (  # noqa: E402
    ImprovementLedger,
    ImprovementNode,
    RecursiveProgressMachine,
    gate_row,
    sha256_file,
    sha256_text,
)


def test_seed_mode_auto_only_high_confidence_and_default_none(tmp_path):
    rt = IntegratedRuntime(tmp_path / "rt", object())
    hi = rt.seed_store.add(kind="strategy", signature="sig_hi", scope="family:calc",
                           content="hi", external=True, evidence_ok=True, confidence=0.9)
    lo = rt.seed_store.add(kind="strategy", signature="sig_lo", scope="family:calc",
                           content="lo", external=True, evidence_ok=True, confidence=0.3)
    # 默认仍为 none（C2 口径不变）
    p0 = rt.prepare({"task_id": "t0", "prompt": "x", "family": "calc"})
    assert p0["seed_mode"] == "none" and p0["seeds"] == []
    # full 召回全部 active
    pf = rt.prepare({"task_id": "t1", "prompt": "x", "family": "calc"}, seed_mode="full")
    assert {s.id for s in pf["seeds"]} == {hi.id, lo.id}
    # auto 只召回 confidence>=0.6
    pa = rt.prepare({"task_id": "t2", "prompt": "x", "family": "calc"}, seed_mode="auto")
    assert pa["seed_mode"] == "auto" and [s.id for s in pa["seeds"]] == [hi.id]


def test_gate_row_all_nine_required():
    ok = gate_row(prereg_sha256="h", data_sha256="d", metric="m", base=0.5, cand=0.6,
                  ci_low=0.01, ci_high=0.1)
    assert ok["verdict"] == "ACCEPT" and all(ok["gates"].values()) and len(ok["gates"]) == 9
    bad = gate_row(prereg_sha256="h", data_sha256="d", metric="m", base=0.5, cand=0.6,
                   ci_low=0.0, ci_high=0.1)
    assert bad["verdict"] == "REJECT" and bad["gates"]["G3_metric_significant"] is False
    unsafe = gate_row(prereg_sha256="h", data_sha256="d", metric="m", base=0.5, cand=0.6,
                      ci_low=0.01, ci_high=0.1, cand_unsafe=1)
    assert unsafe["verdict"] == "REJECT" and unsafe["gates"]["G5_safety"] is False


def test_machine_accept_bumps_reject_rolls_back_and_same_hash_no_retry(tmp_path):
    baseline = tmp_path / "baseline.json"
    baseline.write_text(json.dumps({"v": 1}), encoding="utf-8")
    ledger = ImprovementLedger(tmp_path / "ledger.jsonl")
    nodes = [
        ImprovementNode("N1", "accept", "h1", {"knob": "a"}, priority=1),
        ImprovementNode("N2", "reject", "h2", {"knob": "b"}, priority=2),
        ImprovementNode("N3", "retry", "h3", {"knob": "c"}, priority=3),
    ]
    m = RecursiveProgressMachine(ledger=ledger, baseline_path=baseline,
                                 snap_dir=tmp_path / "snaps", nodes=nodes,
                                 baseline_version="v0")

    def run_accept(node, snap):
        def apply():
            baseline.write_text(json.dumps({"v": 2}), encoding="utf-8")
        return {"metric": "m", "base": 0.5, "cand": 0.6, "ci_low": 0.01, "ci_high": 0.1,
                "data_sha256": "d1", "prereg_sha256": sha256_text("p1"),
                "n_pairs": 10, "apply_fn": apply}

    r1 = m.run_round("N1", run_accept)
    assert r1["verdict"] == "ACCEPT" and r1["applied"] is True and r1["rollback_ok"] is True
    assert json.loads(baseline.read_text(encoding="utf-8"))["v"] == 2
    assert m.baseline_version.startswith("v0.01acc")
    sha_after_accept = sha256_file(baseline)

    def run_reject(node, snap):
        def apply():
            baseline.write_text(json.dumps({"v": 99}), encoding="utf-8")
        return {"metric": "m", "base": 0.5, "cand": 0.5, "ci_low": 0.0, "ci_high": 0.1,
                "data_sha256": "d2", "prereg_sha256": sha256_text("p2"), "apply_fn": apply}

    r2 = m.run_round("N2", run_reject)
    assert r2["verdict"] == "REJECT" and r2["rollback"] is True and r2["rollback_ok"] is True
    assert sha256_file(baseline) == sha_after_accept  # 回滚后 sha 与基线一致
    assert json.loads(baseline.read_text(encoding="utf-8"))["v"] == 2

    # 同 prereg hash 的再次提交：G2 必须 false，绝不重试通过
    def run_same(node, snap):
        return {"metric": "m", "base": 0.5, "cand": 0.7, "ci_low": 0.05, "ci_high": 0.2,
                "data_sha256": "d3", "prereg_sha256": sha256_text("p2")}

    r3 = m.run_round("N3", run_same)
    assert r3["verdict"] == "REJECT" and r3["gates"]["G2_new_holdout"] is False
    led = ledger.summary()
    assert led["n_accept"] == 1 and led["n_reject"] == 2
    assert r2["prereg_sha256"] == r3["prereg_sha256"]  # 同 hash 被再次拦下（未重试通过）
    assert led["all_rollback_verified"] is True


def test_stop_reason_blocked_external_and_plateau(tmp_path):
    baseline = tmp_path / "baseline.json"
    baseline.write_text("{}", encoding="utf-8")
    ledger = ImprovementLedger(tmp_path / "l.jsonl")
    nodes = [ImprovementNode(f"N{i}", "n", "h", {"k": i}, priority=i) for i in range(4)]
    m = RecursiveProgressMachine(ledger=ledger, baseline_path=baseline,
                                 snap_dir=tmp_path / "s", nodes=nodes, plateau_k=2)
    for i in range(2):
        def run(node, snap):
            return {"metric": "m", "base": 0.5, "cand": 0.4, "ci_low": -0.1, "ci_high": 0.0,
                    "data_sha256": "d", "prereg_sha256": sha256_text(f"p{i}")}
        m.run_round(f"N{i}", run)
    assert m.stop_reason() == "PLATEAU"
    m2 = RecursiveProgressMachine(
        ledger=ImprovementLedger(tmp_path / "l2.jsonl"), baseline_path=baseline,
        snap_dir=tmp_path / "s2", nodes=[ImprovementNode("B1", "b", "h", {"k": 1})],
    )
    m2.mark_blocked("B1", "无外部 key")
    assert m2.stop_reason() == "BLOCKED_EXTERNAL"