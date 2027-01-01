# -*- coding: utf-8 -*-
"""v7.17 模拟测试（simulated）：H4 mock keyed 通道、D8 隔离 venv 模拟、EdgeBench mock 闭环。"""
from __future__ import annotations

import importlib.util
import json
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))


def _load(name: str):
    p = ROOT / "experiments" / f"{name}.py"
    spec = importlib.util.spec_from_file_location(name, p)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def test_h4_mock_sim_result_is_marked_simulated_and_not_official():
    d = json.loads((ROOT / "experiments" / "out" / "v717_h4_mock_sim" / "result.json").read_text(encoding="utf-8"))
    assert d["simulated"] is True and d["real_internet_used"] is False
    assert d["h4_keyed_official"] == "NOT_RUN"
    assert d["brave"]["backend_status"]["provider"] == "brave"
    assert d["brave"]["tool_level"]["ok"] == 20 and d["brave"]["tool_level"]["zh_ok"] == 10
    assert d["serper"]["backend_status"]["provider"] == "serper"
    assert d["serper"]["tool_level"]["ok"] == 20 and d["serper"]["tool_level"]["zh_ok"] == 10
    assert d["runtime_level"]["n"] == 2 and d["runtime_level"]["search_results_answer"] == 2
    assert d["runtime_level"]["with_evidence_refs"] == 2


def test_brave_base_override_only_when_key_set(monkeypatch):
    from xiaoyuan_brain.tools import SearchBackend
    m = _load("v717_h4_mock_sim")
    srv, port = m._start_server()
    try:
        for k in ("BRAVE_API_KEY", "SERPER_API_KEY", "BRAVE_API_BASE", "SERPER_API_BASE"):
            monkeypatch.delenv(k, raising=False)
        st = SearchBackend().status()
        assert st["provider"] == "live_rss" and st["mode"] == "live_web_search_no_key"
        monkeypatch.setenv("BRAVE_API_KEY", "SIM-KEY")
        monkeypatch.setenv("BRAVE_API_BASE", f"http://127.0.0.1:{port}")
        b = SearchBackend()
        assert b.status()["provider"] == "brave" and b.status()["mode"] == "keyed_api"
        res = b.search("test query", k=2)
        assert res["status"] == "OK" and res["provider"] == "brave" and len(res["results"]) == 2, res.get("error")
        assert res["results"][0]["url"].startswith("https://sim.local/brave/")
    finally:
        srv.shutdown()


def test_d8_sim_external_honest():
    p = ROOT / "experiments" / "out" / "v717_d8_sim_external" / "sign_off_simulated.json"
    d = json.loads(p.read_text(encoding="utf-8"))
    assert d["simulated_external"] is True and d["independent_of_publisher"] is False
    assert "NOT_RUN" in d["d8_third_party_status"]
    assert d["rc"] == 0 and d["all_required_pass"] is True
    assert d["checks"]["manifest_sha256_all_match"] is True and d["checks"]["C5_pressure_boundary_cold_recompute"] is True


def test_bench_sim_honest_and_trajectory_written():
    d = json.loads((ROOT / "experiments" / "out" / "v717_bench_sim" / "sim_result.json").read_text(encoding="utf-8"))
    assert d["simulated"] is True and d["official_score"] is None
    assert d["task_id"] == "anchorhead_text_adventure" and d["n_steps"] == 3
    assert "mock_judge_sim" in d["judge"]["judge"]
    lines = (ROOT / "experiments" / "out" / "v717_bench_sim" / "trajectory.jsonl").read_text(encoding="utf-8").splitlines()
    assert len([l for l in lines if l.strip()]) == 3
    assert all(json.loads(l)["grader_score"] is None for l in lines if l.strip())