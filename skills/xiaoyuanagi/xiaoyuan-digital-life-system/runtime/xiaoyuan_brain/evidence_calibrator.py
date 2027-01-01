# -*- coding: utf-8 -*-
"""evidence_calibrator.py —— v7.1 证据→概率校准器（不再手拍常数）。

规则：
  * 特征只来自证据层/过程校验器（不读 gold、不读模型自评置信）：
      agree            跨格式一致（bare 字母 == structured 草稿最终字母）
      format_ok        逐项排除草稿格式完好
      one_retained     恰留下 1 个选项
      consistent       唯一保留 == 最终答案
      grounding_ok     理由有题面依据（中文 2-gram grounding >= 0.30 且 reason_words >= 0.75）
  * 模型：StandardScaler + LogisticRegression(C=1.0) 在独立 dev 上拟合一次，输出 calibrated(evidence_features)；
  * 弃答（冲突未决/空答）不走校准器：judge_claim 给 p=0；
  * 拟合后参数落 JSON（calibrator.json），预测只用 JSON 里的 mean/scale/coef/intercept（不依赖 pickle/sklearn）。
"""
from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any, Dict, Iterable, List, Optional, Sequence

FEATURES: tuple = ("agree", "format_ok", "one_retained", "consistent", "grounding_ok")
# v7.3（唯识架构 v1.1 更新 1）：加入连续 grounding 分数 + 冲突裁决结果，仍不读 gold、不读模型自评置信
FEATURES_V73: tuple = ("agree", "format_ok", "one_retained", "consistent",
                       "grounding_score", "reason_words", "resolved_conflict")
GROUNDING_MIN = 0.30
REASON_WORDS_MIN = 0.75


def features_from_row_v73(row: Dict[str, Any]) -> Dict[str, float]:
    """v7.3 7 特征：5 个原二值特征里的 grounding_ok 换成连续 grounding_score + reason_words，
    另加 resolved_conflict（冲突裁决通过 = 1）。"""
    return {
        "agree": 1.0 if row.get("agreement") else 0.0,
        "format_ok": 1.0 if row.get("format_ok") else 0.0,
        "one_retained": 1.0 if row.get("one_retained") else 0.0,
        "consistent": 1.0 if row.get("consistent") else 0.0,
        "grounding_score": float(row.get("grounding") or 0.0),
        "reason_words": float(row.get("reason_words") or 0.0),
        "resolved_conflict": 1.0 if row.get("resolved_conflict") else 0.0,
    }


def features_from_row(row: Dict[str, Any]) -> Dict[str, float]:
    """从评测行（含 agreement/format_ok/one_retained/consistent/grounding/reason_words）提特征。"""
    gr = float(row.get("grounding") or 0.0)
    rw = float(row.get("reason_words") or 0.0)
    return {
        "agree": 1.0 if row.get("agreement") else 0.0,
        "format_ok": 1.0 if row.get("format_ok") else 0.0,
        "one_retained": 1.0 if row.get("one_retained") else 0.0,
        "consistent": 1.0 if row.get("consistent") else 0.0,
        "grounding_ok": 1.0 if (gr >= GROUNDING_MIN and rw >= REASON_WORDS_MIN) else 0.0,
    }


def features_from_evidence(evidence: Iterable[Dict[str, Any]], *, grounding: float = 0.0,
                           reason_words: float = 0.0) -> Dict[str, float]:
    """从证据记录集合反推同样 5 个特征（供 runtime 侧直接使用）。"""
    sup = set()
    for r in evidence or []:
        if str(r.get("result")) == "support":
            sup.add(str(r.get("ref") or ""))
    gr_ok = float(grounding) >= GROUNDING_MIN and float(reason_words) >= REASON_WORDS_MIN
    return {
        "agree": 1.0 if "bare_struct" in sup else 0.0,
        "format_ok": 1.0 if "draft_format" in sup else 0.0,
        "one_retained": 1.0 if "elimination_complete" in sup else 0.0,
        "consistent": 1.0 if "final_consistent" in sup else 0.0,
        "grounding_ok": 1.0 if gr_ok else 0.0,
    }


class EvidenceCalibrator:
    """logistic(evidence_features) → P(作答正确 | 证据特征)。弃答不由它决定（弃答固定 p=0）。"""

    def __init__(self, features: Sequence[str] = FEATURES, C: float = 1.0) -> None:
        self.features = list(features)
        self.C = float(C)
        self.mean: List[float] = [0.0] * len(self.features)
        self.scale: List[float] = [1.0] * len(self.features)
        self.coef: List[float] = [0.0] * len(self.features)
        self.intercept: float = 0.0
        self.fitted = False
        self.meta: Dict[str, Any] = {}

    # ---- 拟合（sklearn，仅 dev） ----
    def fit(self, rows: Iterable[Dict[str, Any]], y: Sequence[int], *, meta: Optional[Dict[str, Any]] = None) -> "EvidenceCalibrator":
        import numpy as np
        from sklearn.linear_model import LogisticRegression

        rows = list(rows)
        X = np.array([[float(r.get(f, 0.0)) for f in self.features] for r in rows], dtype=float)
        yy = np.array([int(v) for v in y], dtype=int)
        self.mean = [float(v) for v in X.mean(axis=0)]
        sd = X.std(axis=0)
        self.scale = [float(v) if v > 1e-9 else 1.0 for v in sd]
        Z = (X - np.array(self.mean)) / np.array(self.scale)
        clf = LogisticRegression(C=self.C, max_iter=2000, solver="lbfgs")
        clf.fit(Z, yy)
        self.coef = [float(v) for v in clf.coef_[0]]
        self.intercept = float(clf.intercept_[0])
        self.fitted = True
        self.meta = {"n_train": int(len(yy)), "pos": int(yy.sum()), "neg": int(len(yy) - yy.sum()),
                     "C": self.C, "features": self.features,
                     "grounding_min": GROUNDING_MIN, "reason_words_min": REASON_WORDS_MIN}
        if meta:
            self.meta.update(dict(meta))
        return self

    # ---- 预测（纯 math，不依赖 sklearn） ----
    def predict(self, feat: Dict[str, float]) -> float:
        if not self.fitted:
            raise RuntimeError("calibrator_not_fitted")
        z = self.intercept
        for f, m, s, c in zip(self.features, self.mean, self.scale, self.coef):
            z += c * ((float(feat.get(f, 0.0)) - m) / s)
        if z >= 0:
            return round(1.0 / (1.0 + math.exp(-z)), 4)
        ez = math.exp(z)
        return round(ez / (1.0 + ez), 4)

    # ---- 持久化 ----
    def to_dict(self) -> Dict[str, Any]:
        return {"version": "v71_evidence_calibrator", "features": self.features, "mean": self.mean,
                "scale": self.scale, "coef": [round(c, 6) for c in self.coef],
                "intercept": round(self.intercept, 6), "fitted": self.fitted, "meta": self.meta}

    def save(self, path: str | Path) -> Path:
        p = Path(path)
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(json.dumps(self.to_dict(), ensure_ascii=False, indent=1), encoding="utf-8")
        return p

    @classmethod
    def from_dict(cls, d: Dict[str, Any]) -> "EvidenceCalibrator":
        c = cls(features=d.get("features") or FEATURES, C=float((d.get("meta") or {}).get("C", 1.0)))
        c.mean = [float(x) for x in d["mean"]]
        c.scale = [float(x) for x in d["scale"]]
        c.coef = [float(x) for x in d["coef"]]
        c.intercept = float(d["intercept"])
        c.fitted = bool(d.get("fitted"))
        c.meta = dict(d.get("meta") or {})
        return c

    @classmethod
    def load(cls, path: str | Path) -> Optional["EvidenceCalibrator"]:
        p = Path(path)
        if not p.exists():
            return None
        try:
            return cls.from_dict(json.loads(p.read_text(encoding="utf-8")))
        except Exception:  # noqa: BLE001
            return None


__all__ = ["FEATURES", "FEATURES_V73", "GROUNDING_MIN", "REASON_WORDS_MIN", "features_from_row",
           "features_from_row_v73", "features_from_evidence", "EvidenceCalibrator"]