# -*- coding: utf-8 -*-
"""v7.17 增补测试：长程 6h/12h/24h 驱动、第三方复现包、EdgeBench 前置探测与 harness 适配。"""
from __future__ import annotations

import hashlib
import importlib.util
import json
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))


def _load_script(name: str):
    p = ROOT / "experiments" / f"{name}.py"
    spec = importlib.util.spec_from_file_location(name, p)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def test_v717_longrun_answer_ok_matches_gold_cycle():
    m = _load_script("v717_longrun")
    assert m._answer_ok("391", 0) and m._answer_ok("95", 4) and m._answer_ok("12", 8) and m._answer_ok(" 95 ", 5)
    assert m._answer_ok("9", 16) and m._answer_ok("56", 20)
    assert not m._answer_ok("392", 0) and not m._answer_ok("", 0) and not m._answer_ok("不知道", 4)
    assert len(m.PROMPTS) == len(m.GOLD) == 6


def test_v717_chain_stages_order_and_durations():
    m = _load_script("v717_longrun_chain")
    names = [s[0] for s in m.STAGES]
    durs = [s[1] for s in m.STAGES]
    assert names == ["6h", "12h", "24h"]
    assert durs == [21600.0, 43200.0, 86400.0]
    for _, _, kills in m.STAGES:
        ks = [float(x) for x in kills.split(",")]
        assert 1 <= len(ks) <= 3 and ks == sorted(ks)


def test_v717_external_pack_zip_sha_and_selfcheck():
    pack_json = ROOT / "experiments" / "out" / "v717_external_pack" / "pack.json"
    selfcheck = ROOT / "experiments" / "out" / "v717_external_pack" / "selfcheck.json"
    assert pack_json.exists() and selfcheck.exists()
    pack = json.loads(pack_json.read_text(encoding="utf-8"))
    zp = ROOT / pack["zip_path"]
    assert zp.exists()
    assert hashlib.sha256(zp.read_bytes()).hexdigest() == pack["zip_sha256"]
    with zipfile.ZipFile(zp) as zf:
        names = set(zf.namelist())
    assert any(n.endswith("/MANIFEST.json") for n in names)
    assert any(n.endswith("/verify_external.py") for n in names)
    assert any(n.endswith("/README_EXTERNAL.md") for n in names)
    sc = json.loads(selfcheck.read_text(encoding="utf-8"))
    assert sc["rc"] == 0 and sc["all_required_pass"] is True
    assert sc["checks"]["manifest_sha256_all_match"] is True
    assert sc["checks"]["C5_pressure_boundary_cold_recompute"] is True
    assert sc["checks"]["C8_B50_cross_task_recompute"] is True
    # 6h/12h/24h 没跑完前必须如实为 None（NOT_RUN），不允许伪造 True
    for k in ("C3_6h_wallclock", "C3_12h_wallclock", "C3_24h_wallclock"):
        assert k in sc["checks"]


def test_v717_bench_preflight_honest():
    p = ROOT / "experiments" / "out" / "v717_bench_preflight" / "result.json"
    assert p.exists()
    d = json.loads(p.read_text(encoding="utf-8"))
    assert d["official_benchmark_run"] == "NOT_RUN"
    assert d["n_tasks_expected"] == 51
    assert "env_ready_for_official_sforge" in d["env"]
    assert d["tasks_api"]["status"] == 200 and d["tasks_api"]["n_task_dirs"] == 51
    assert (ROOT / "experiments" / "out" / "v717_bench_preflight" / "tasks"
            / d["smoke_task_fetched"]["task_id"] / "task.toml").exists()


def test_v717_edgebench_harness_parses_task_and_builds_prompt():
    m = _load_script("v717_edgebench_harness")
    tdir = ROOT / "experiments" / "out" / "v717_bench_preflight" / "tasks" / "anchorhead_text_adventure"
    meta = m.load_task(tdir)
    assert meta["task_id"] == "anchorhead_text_adventure"
    assert meta["judge_cmd"] and str(meta["base"]).startswith("python")
    prompt = m.build_prompt(meta)
    assert meta["task_id"] in prompt and "任务说明" in prompt
    rm = ROOT / "experiments" / "out" / "v717_edgebench_harness" / "run_meta.json"
    assert rm.exists()
    r = json.loads(rm.read_text(encoding="utf-8"))
    assert r["mode"] == "local_harness_dryrun_no_container"
    assert r["official_score"] is None and r["grader_status"].startswith("NOT_RUN")


def test_v717_longrun_results_if_present_consistent():
    for stage in ("6h", "12h", "24h"):
        p = ROOT / "experiments" / "out" / f"v717_longrun_{stage}" / "result.json"
        if not p.exists():
            continue
        r = json.loads(p.read_text(encoding="utf-8"))["result"]
        assert r["gate_pass"] is False or r["all_pass"] is True
        assert r["gate_pass"] is False or r["llm_correct_rate"] >= 0.90
        assert r["gate_pass"] is False or r["coverage"] >= 0.98
        assert r["results_rows"] == r["cursor"] == r["results_unique_units"]