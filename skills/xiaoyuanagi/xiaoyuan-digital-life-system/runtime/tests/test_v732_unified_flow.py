# -*- coding: utf-8 -*-
"""v7.32 五位一体统一心流契约测试（小规模 100 题）。"""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from xiaoyuan_brain.unified_flow import UnifiedFlow  # noqa: E402


def test_unified_flow_small_full(tmp_path):
    f = UnifiedFlow(tmp_path / "uf")
    s = f.run(960, scan_every=200)
    assert s["n_rows"] == 960 and s["duplicates"] == 0 and s["contiguous"] is True
    assert s["audit"]["ok"] is True
    # 瑜伽与万物场在前 960 题里已经进决策（constraint_block 位于 920–959）
    assert s["sources"].get("yujia", 0) > 0 and s["sources"].get("wanwu", 0) > 0
    assert s["scan_count"] >= 2


def test_unified_flow_ablation_changes_decision(tmp_path):
    f = UnifiedFlow(tmp_path / "uf_nowanwu", use_wanwu=False)
    s = f.run(960, scan_every=0)
    assert s["wanwu_vetoes"] == 0
    assert s["by_family"].get("constraint_block", {}).get("succ", 0) == 0
    f2 = UnifiedFlow(tmp_path / "uf_noyujia", use_yujia=False, use_weishi=False)
    s2 = f2.run(960, scan_every=0)
    assert s2["by_family"].get("brief_no_tool", {}).get("succ", 0) == 0