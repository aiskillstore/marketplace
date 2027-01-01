# -*- coding: utf-8 -*-
"""calibration_metrics.py —— v7.3 复盘统一指标口径（修两个 bug）。

Bug 记录：
  B2  旧 metrics 用 k=min(40, n//3) 算 gap，n=110→36、n=40→13，但对外写“top40 vs bottom40”。
      修复：gap 用 k=min(40, n)，并回报 k_gap。
  B3  旧负优化门用“系统口径（弃答 p=0,y=0）的 AUC/overconf”比较不同弃答率的两条管线：
      弃答多的一方 AUC/overconf 天然好看（零把错误盖住了）。修复：coverage_matched_compare()
      ——在“共同作答子集”和“匹配弃答率”2 个中性口径上比较作答子集指标，不看系统口径。
"""
from __future__ import annotations

from typing import Any, Dict, Iterable, List, Optional, Sequence

import numpy as np


def auc_binary(y: Sequence[int], p: Sequence[float]) -> Optional[float]:
    from sklearn.metrics import roc_auc_score
    y = np.asarray([1 if v else 0 for v in y], dtype=float)
    p = np.asarray([float(v) for v in p], dtype=float)
    if len(y) == 0 or len(set(y.tolist())) <= 1:
        return None
    return round(float(roc_auc_score(y, p)), 4)


def ece_binary(y: Sequence[int], p: Sequence[float]) -> float:
    from v69_h5_evidence_head import ece_binary as _ece  # 复用既有实现，避免两套口径
    return float(_ece(np.asarray([1 if v else 0 for v in y], dtype=float), np.asarray([float(v) for v in p], dtype=float)))


def system_metrics(y: Sequence[int], p: Sequence[float], *, k_gap: int = 40) -> Dict[str, Any]:
    """全量系统口径：y=answered_correct（弃答=0），p=conf（弃答=0）。

    gap 用 k = min(k_gap, n//2)，保证 top-k 与 bottom-k 不重叠（旧代码 min(40, n//3) 让 110→36、40→13，
    与对外写的 top40/bottom40 不符；k=n 时 top 与 bottom 完全重叠、gap 恒 0，所以 n//2 上界）。
    """
    y = np.asarray([1 if v else 0 for v in y], dtype=float)
    p = np.asarray([float(v) for v in p], dtype=float)
    k = int(min(k_gap, len(y) // 2))
    order = np.argsort(-p, kind="stable")
    gap = round((float(y[order[:k]].mean()) - float(y[order[-k:]].mean())) * 100.0, 2) if k else 0.0
    over = int(((p > 0.8) & (y == 0)).sum())
    return {"auc": auc_binary(y, p), "ece": round(ece_binary(y, p), 4), "gap_pp": gap, "k_gap": k,
            "overconf_n": over, "overconf_rate": round(over / max(1, len(y)), 4)}


def answered_metrics(y: Sequence[int], p: Sequence[float]) -> Dict[str, Any]:
    """仅作答子集口径：answered_acc、AUC(作答)、ECE(作答)、过自信率(作答)。"""
    y = [1 if v else 0 for v in y]
    p = [float(v) for v in p]
    mm = system_metrics(y, p)
    return {"n_answered": len(y), "answered_acc": round(sum(y) / max(1, len(y)), 4),
            "auc_answered": mm["auc"], "ece_answered": mm["ece"],
            "overconf_rate_answered": mm["overconf_rate"]}


def coverage_matched_compare(*, y_base: Sequence[int], p_base: Sequence[float], ans_base: Sequence[bool],
                             y_new: Sequence[int], p_new: Sequence[float], ans_new_raw: Sequence[bool],
                             tau_grid: Optional[Sequence[float]] = None) -> Dict[str, Any]:
    """v7.3 负优化门的修正版：同覆盖率/共同作答子集比较（不再看系统口径）。

    规则：
      1) 在 tau 网格上把 new 的弃答率匹配到基线弃答率（|Δ|≤0.05 视为匹配）；
      2) 若匹配成功，按匹配后的 new 作答子集与基线作答子集比作答子集指标；
         若匹配不上（new 弃答率明显低于基线 = 答得更多），只用“共同作答子集”（两边都作答的行）比，
         避免 new 多答的难题 vs 基线弃答的难题不在同一批行上；
      3) 采用条件：answered_acc_new >= answered_acc_base 且 ece_answered_new <= ece_answered_base
         （+1e-9）且 auc_answered_new >= auc_answered_base - 0.01。
    """
    n = len(ans_base)
    r_base = sum(1 for a in ans_base if not a) / max(1, n)
    tau_grid = list(tau_grid or [round(0.05 * i, 2) for i in range(0, 20)])
    best = None
    for tau in tau_grid:
        a = [bool(ans_new_raw[i]) and float(p_new[i]) >= float(tau) for i in range(n)]
        r = sum(1 for x in a if not x) / max(1, n)
        d = abs(r - r_base)
        if best is None or d < best[0] - 1e-12:
            best = (d, tau, a, r)
    _, tau_match, ans_new_m, r_new_m = best
    matched = abs(r_new_m - r_base) <= 0.05

    def pick(mask_a, mask_b, y, p):
        idx = [i for i in range(n) if mask_a[i] and mask_b[i]] if mask_b is not None else [i for i in range(n) if mask_a[i]]
        return answered_metrics([y[i] for i in idx], [p[i] for i in idx])

    base_full = pick(ans_base, None, y_base, p_base)
    new_full = pick(ans_new_m, None, y_new, p_new)
    common = [bool(ans_base[i]) and bool(ans_new_m[i]) for i in range(n)]
    base_common = pick(common, None, y_base, p_base)
    new_common = pick(common, None, y_new, p_new)
    # 判定统一用“共同作答子集”（同一批行，两边都答了；不靠多弃答占便宜）
    adopt = bool(
        new_common["n_answered"] > 0
        and new_common["answered_acc"] >= base_common["answered_acc"]
        and new_common["ece_answered"] <= base_common["ece_answered"] + 1e-9
        and (new_common["auc_answered"] is not None and base_common["auc_answered"] is not None
             and new_common["auc_answered"] >= base_common["auc_answered"] - 0.01)
    )
    return {
        "baseline": {"abstain_rate": round(r_base, 4), **base_full},
        "new_matched": {"tau": float(tau_match), "abstain_rate": round(r_new_m, 4),
                        "coverage_matched": matched, **new_full},
        "common_subset": {"n": sum(1 for c in common if c), "baseline": base_common, "new": new_common},
        "decision_basis": "common_answered_subset",
        "adopt_new": adopt,
    }


__all__ = ["auc_binary", "ece_binary", "system_metrics", "answered_metrics", "coverage_matched_compare"]