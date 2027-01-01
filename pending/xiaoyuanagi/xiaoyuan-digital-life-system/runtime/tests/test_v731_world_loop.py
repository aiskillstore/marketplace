# -*- coding: utf-8 -*-
"""v7.31 世界回路契约测试（小规模 25 题，不跑全 1000）。"""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from xiaoyuan_brain.world_loop import WorldLoop  # noqa: E402


def test_world_loop_small_run_invariants(tmp_path):
    wd = tmp_path / "wl"
    loop = WorldLoop(wd, seed_writeback=True)
    s = loop.run(25, crash_at=[10], fault_every=7)
    assert s["n_rows"] == 25 and s["unique_ids"] == 25 and s["duplicates"] == 0
    assert s["contiguous"] is True and s["audit"]["ok"] is True
    assert s["resumes"] == 1
    # 第 5 族（ambiguous）首题失败写种子，后续同族题靠种子转正
    assert s["seed_writes"] == 1 and s["seed_hits"] >= 3 and s["seed_wins"] >= 3


def test_world_loop_blackbox_no_seed_effect(tmp_path):
    wd = tmp_path / "wl_bb"
    loop = WorldLoop(wd, seed_writeback=True, black_box=True)
    s = loop.run(25, crash_at=[], fault_every=0)
    assert s["seed_hits"] == 0 and s["seed_writes"] == 0
    assert s["by_family"]["ambiguous_route"]["succ"] == 0


def test_world_loop_drift_and_audit(tmp_path):
    wd = tmp_path / "wl_d"
    loop = WorldLoop(wd, seed_writeback=True)
    s = loop.run(105, crash_at=[], fault_every=0)
    assert s["drift_attempts"] == 1 and s["drift_blocked"] == 1
    assert s["audit"]["ok"] is True