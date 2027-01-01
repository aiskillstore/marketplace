# -*- coding: utf-8 -*-
"""v4.0 锁文件 sha256 完整性与新增 runner 纯逻辑单测（纯 CPU、零网络、零 GPU）。"""
from __future__ import annotations

import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def _sha(p: Path) -> str:
    return hashlib.sha256(p.read_bytes()).hexdigest()


def test_locked_files_and_prereg_sha256_unchanged():
    lock_p = ROOT / "experiments/out/v40/p1/GATE_PROTOCOL_LOCK_V40.json"
    lock = json.loads(lock_p.read_text(encoding="utf-8"))
    pr = lock["addenda_pre_run"]
    assert _sha(ROOT / "experiments/v40_p5_verdict.py") == pr["v40_p5_verdict_py_sha256"]
    assert _sha(ROOT / "experiments/v40_d5_eval.py") == pr["v40_d5_eval_py_sha256_after_fit_info_order_fix"]
    expected_prereg = lock.get("prereg_sha256") or pr.get("prereg_sha256")
    assert _sha(ROOT / "experiments/out/v40/PREREGISTRATION_V40.json") == expected_prereg


def test_v40_k1b_runner_no_key_leak_and_full_answer_fields():
    import re
    src = (ROOT / "experiments/v40_k1b_runner.py").read_text(encoding="utf-8")
    assert not re.findall(r"sk-[A-Za-z0-9_]{16,}", src), "代码中不得硬编码 sk- 明文密钥"
    assert "fallback_models" in src and '"answer_full": answer' in src
    assert "NO_SEED_ABLATION_BROKEN" in src


def test_v40_p6_pure_generators_and_single_field_purity():
    import sys
    sys.path.insert(0, str(ROOT))
    sys.path.insert(0, str(ROOT / "experiments"))
    import v40_p6_clean_gates as p6
    ts_std, ts_ind = p6.build_route_tasks("standard"), p6.build_route_tasks("independent")
    assert len(ts_std) == 24 and len(ts_ind) == 24
    assert not ({t["prompt"] for t in ts_std} & {t["prompt"] for t in ts_ind})
    assert len(p6._select_30_repair_tasks()) == 30
    for fld in p6.SINGLE_FIELDS:
        for i in range(16):
            kw = p6.make_single_case(fld, i)["self_state_kwargs"]
            non_empty = [k for k in ("goal", "current_goal", "commitments", "boundaries", "failure_hypotheses", "checkpoint") if kw[k]]
            if fld == "goal":
                assert set(non_empty) == {"goal", "current_goal"}
            else:
                assert len(non_empty) == 1


def test_v40_ece_10bin_known_value():
    import sys
    sys.path.insert(0, str(ROOT / "experiments"))
    import v40_p7_p8 as p78
    assert p78.ece_10bin([]) is None
    # 10 条 conf=1.0 全对（ECE=0）+ 10 条 conf=0.3 全错（acc=0, conf=0.3，权重各0.5 -> ECE=0.15）
    pairs = [(1.0, 1.0)] * 10 + [(0.3, 0.0)] * 10
    assert abs(p78.ece_10bin(pairs) - 0.15) < 1e-9
