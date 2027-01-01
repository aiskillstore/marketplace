# -*- coding: utf-8 -*-
"""更新3：Rumination 有界反刍测试。"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from xiaoyuan_brain.rumination import Rumination, run  # noqa: E402
from xiaoyuan_brain.weishi import SeedStore  # noqa: E402


def _trace(i, *, ext=True, winner="fail", err="FAILED test_x.py::test_a - AssertionError: bad"):
    return {"trace_id": f"tr{i}", "task_id": f"k1b_t{i}", "family": "f1",
            "external_judge": ext, "route": "cloud", "rollback": False,
            "last_error": err if winner == "fail" else "",
            "verdict": {"external": ext, "winner": winner, "error": err if winner == "fail" else "",
                        "principle": "同类边界条件先写测试" if winner == "fail" else "",
                        "signature": "AssertionError"},
            "decision": {"failure_mode": "logic_error"},
            "local_answer": "def f():\n    pass"}


def _state(tmp_path, traces):
    sd = tmp_path / "state"
    sd.mkdir()
    (sd / "traces.jsonl").write_text("\n".join(json.dumps(t, ensure_ascii=False) for t in traces) + "\n",
                                     encoding="utf-8")
    return sd


def test_dry_run_readonly_and_bounded(tmp_path):
    sd = _state(tmp_path, [_trace(3, ext=False), _trace(1), _trace(2, err="FAILED test_x.py::test_b")])
    res = Rumination().run(sd, max_traces=2, time_budget_s=30)
    assert res["dry_run"] is True and res["loads_7b"] is False
    assert res["cost"]["traces_scanned"] == 2 and res["written"] == []
    assert not (sd / "seed_store.jsonl").exists()
    assert (sd / "rumination_runs.jsonl").exists()
    # max 候选上限：2 条外部失败 × 3 类候选，不会无限膨胀
    assert len(res["candidates"]) == 6
    assert {c["kind"] for c in res["candidates"]} == {"seed_candidate", "repair_plan_candidate",
                                                     "training_candidate"}


def test_no_external_evidence_no_lesson(tmp_path):
    sd = _state(tmp_path, [_trace(1, ext=False), _trace(2, winner="pass", ext=False)])
    res = run(sd, apply=True, approve=True)
    assert res["no_lesson"] is True and res["stopped"] == "no_lesson"
    assert res["written"] == [] and not (sd / "seed_store.jsonl").exists()
    assert not (sd / "training_queue.jsonl").exists()


def test_apply_requires_approve_and_writes_soft_active_seed(tmp_path):
    sd = _state(tmp_path, [_trace(1), _trace(2, err="FAILED test_x.py::test_b")])
    r1 = Rumination().run(sd, apply=True, approve=False)
    assert r1["dry_run"] is True and r1["written"] == []
    r2 = Rumination().run(sd, apply=True, approve=True)
    assert r2["dry_run"] is False and len(r2["written"]) >= 1
    ss = SeedStore(sd / "seed_store.jsonl")
    seeds = [ss.get(sid) for sid in r2["written"]]
    assert all(s is not None and s.status == "active" and s.strength == "soft" for s in seeds)
    assert all(s.source == "rumination" for s in seeds)
    tq = [json.loads(x) for x in (sd / "training_queue.jsonl").read_text(encoding="utf-8").splitlines() if x]
    assert len(tq) == 2 and all(x["accepted"] is False for x in tq)


def test_time_budget_stops(tmp_path):
    sd = _state(tmp_path, [_trace(1), _trace(2)])
    res = Rumination().run(sd, max_traces=20, time_budget_s=-1)
    assert res["stopped"] == "time_budget" and res["cost"]["traces_scanned"] == 0