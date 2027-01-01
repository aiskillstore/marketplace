# -*- coding: utf-8 -*-
"""v7.3 复盘修复回归测试（B2/B3/B4 + pytest 根目录收集 bug）。"""
from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT / "experiments") not in sys.path:
    sys.path.insert(0, str(ROOT / "experiments"))

from xiaoyuan_brain.calibration_metrics import coverage_matched_compare, system_metrics  # noqa: E402
from v73_exam_v4 import abstain_reason_v71  # noqa: E402


def test_b2_gap_uses_k_min_40_and_half_n():
    # n=110：旧代码 k=36；修复后 k=40
    y = [1] * 60 + [0] * 50
    p = [0.9] * 60 + [0.2] * 50
    m = system_metrics(y, p)
    assert m["k_gap"] == 40
    assert m["gap_pp"] == 100.0
    # n=40：k=min(40, 20)=20（不能是旧 n//3=13，也不能是 n=40 全重叠）
    m2 = system_metrics([1] * 20 + [0] * 20, [0.9] * 20 + [0.1] * 20)
    assert m2["k_gap"] == 20
    assert m2["gap_pp"] == 100.0


def test_b2_gap_with_partial_overlap_matches_definition():
    # n=110，top40 里 35 对 5 错；bottom40 里 0 对 40 错
    y = [1] * 35 + [0] * 5 + [1] * 25 + [0] * 45
    p = [0.9] * 40 + [0.8] * 25 + [0.1] * 45
    m = system_metrics(y, p)
    assert m["k_gap"] == 40
    assert m["gap_pp"] == round((35 / 40 - 0.0) * 100, 2)


def test_b3_fair_gate_rejects_new_with_worse_ece_answered():
    n = 40
    # baseline：弃答 10（25%），作答 30：27 对 p=0.95，3 错 p=0.10 → ece_answered≈0.055（错题低置信，诚实）
    yb = [1] * 27 + [0] * 3 + [0] * 10
    pb = [0.95] * 27 + [0.10] * 3 + [0.0] * 10
    ans_b = [i < 30 for i in range(n)]
    # new：raw 全作答（tau_grid=[0] 强制不弃答 → 走共同作答子集=前 30 行）；
    # 前 27 对 p=0.97，3 错 p=0.99（错题高置信）→ ece_answered≈0.072 > baseline 0.055
    yn = [1] * 27 + [0] * 3 + [0] * 10
    pn = [0.97] * 27 + [0.99] * 3 + [0.99] * 10
    ans_n = [True] * n
    out = coverage_matched_compare(y_base=yb, p_base=pb, ans_base=ans_b,
                                   y_new=yn, p_new=pn, ans_new_raw=ans_n, tau_grid=[0.0])
    assert out["decision_basis"] == "common_answered_subset"
    assert out["common_subset"]["n"] == 30
    assert out["common_subset"]["new"]["ece_answered"] > out["common_subset"]["baseline"]["ece_answered"]
    assert out["adopt_new"] is False


def test_b3_fair_gate_adopts_when_new_equals_baseline():
    n = 40
    yb = [1] * 27 + [0] * 3 + [0] * 10
    pb = [0.95] * 27 + [0.50] * 3 + [0.0] * 10
    ans_b = [i < 30 for i in range(n)]
    out = coverage_matched_compare(y_base=yb, p_base=pb, ans_base=ans_b,
                                   y_new=yb, p_new=pb, ans_new_raw=ans_b)
    assert out["adopt_new"] is True
    assert out["common_subset"]["n"] == 30


def test_b3_fair_gate_not_fooled_by_more_abstain():
    # new 弃答更少但把难题也答错：系统口径 AUC 可能变好，但共同子集上 new 正确率更低 → 不能采用
    n = 40
    yb = [1] * 27 + [0] * 3 + [0] * 10
    pb = [0.95] * 27 + [0.50] * 3 + [0.0] * 10
    ans_b = [i < 30 for i in range(n)]
    yn = [1] * 27 + [0] * 3 + [0] * 10
    pn = [0.95] * 27 + [0.55] * 3 + [0.45] * 10
    ans_n = [True] * n
    out = coverage_matched_compare(y_base=yb, p_base=pb, ans_base=ans_b,
                                   y_new=yn, p_new=pn, ans_new_raw=ans_n)
    assert out["common_subset"]["new"]["answered_acc"] <= out["common_subset"]["baseline"]["answered_acc"]


def test_b4_abstain_reason_v71_ignores_resolution_reason():
    assert abstain_reason_v71({"struct_final": "", "bare": "A", "resolution": {"reason": "draft_complete_and_grounded"}}) == "empty_struct"
    assert abstain_reason_v71({"struct_final": "B", "bare": "A", "resolution": {"reason": "draft_complete_and_grounded"}}) == "conflict_unresolved(v71)"
    assert abstain_reason_v71({"struct_final": "B", "bare": "B", "resolution": {"reason": "x"}}) == "other"


def test_pytest_ini_testpaths():
    ini = ROOT / "pytest.ini"
    assert ini.exists() and "testpaths = tests" in ini.read_text(encoding="utf-8")