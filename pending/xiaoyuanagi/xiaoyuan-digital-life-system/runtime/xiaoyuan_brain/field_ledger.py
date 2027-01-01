# -*- coding: utf-8 -*-
"""field_ledger.py —— v7.3 场强台账（唯识架构 v1.1 更新 0）。

定义（白皮书 v1.1 §1.3）：
    F_{s->b} = P(b | s) - P(b | ¬s)
  * s：二元种子条件（同题同 prompt，只变种子开关）；
  * b：一个单变量行为（answer_correct / route / abstain / confidence 之一，不揉总分）；
  * 配对反事实：同题、同模型、同预算、同裁判，只变 s；
  * 最小 n=30 对/族；场强 claim 需 >=50 对；bootstrap 95% CI；CI 不跨 0 才叫正/负场，F=0 或 CI 跨 0 叫 ZERO；
  * n<30 → INSUFFICIENT（不叫场）；
  * 每行必须落盘到 experiments/out/field_strength_ledger.jsonl，没有台账的“场强”不认。
"""
from __future__ import annotations

import json
import random
import time
from pathlib import Path
from typing import Any, Dict, Iterable, List, Optional, Sequence

DEFAULT_PATH = Path(__file__).resolve().parents[1] / "experiments/out/field_strength_ledger.jsonl"
MIN_N = 30
CLAIM_N = 50
REQUIRED = ("field_id", "owner", "s", "b", "n_pairs", "p_s", "p_not_s", "F", "ci95",
            "confounds", "seed_used_strict", "seed_credit", "verdict", "evidence_ref")


def bootstrap_f_ci(diffs: Sequence[float], *, n_boot: int = 4000, alpha: float = 0.05,
                   seed: int = 20261227) -> Dict[str, Any]:
    """配对差值 d_i = b(s)_i - b(¬s)_i 的均值 F 与 bootstrap 百分位 95% CI。"""
    ds = [float(x) for x in diffs]
    n = len(ds)
    if n == 0:
        return {"F": 0.0, "ci95": [0.0, 0.0], "n_pairs": 0}
    rng = random.Random(seed)
    means = []
    for _ in range(n_boot):
        s = 0.0
        for _ in range(n):
            s += ds[rng.randrange(n)]
        means.append(s / n)
    means.sort()
    lo = means[int((alpha / 2) * n_boot)]
    hi = means[min(n_boot - 1, int((1 - alpha / 2) * n_boot))]
    return {"F": round(sum(ds) / n, 6), "ci95": [round(lo, 6), round(hi, 6)], "n_pairs": n}


def verdict_from(F: float, ci95: Sequence[float], n_pairs: int) -> str:
    if n_pairs < MIN_N:
        return "INSUFFICIENT"
    lo, hi = float(ci95[0]), float(ci95[1])
    if lo > 0:
        return "POSITIVE"
    if hi < 0:
        return "NEGATIVE"
    return "ZERO"


def make_record(*, field_id: str, owner: str, s: Any, b: str, p_s: float, p_not_s: float,
                F: float, ci95: Sequence[float], n_pairs: int, confounds: Sequence[str],
                seed_used_strict: int = 0, seed_credit: float = 0.0,
                evidence_ref: str = "", extra: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    rec = {
        "field_id": str(field_id), "owner": str(owner), "s": s, "b": str(b),
        "n_pairs": int(n_pairs),
        "p_s": round(float(p_s), 6), "p_not_s": round(float(p_not_s), 6),
        "F": round(float(F), 6),
        "ci95": [round(float(ci95[0]), 6), round(float(ci95[1]), 6)],
        "confounds": list(confounds),
        "seed_used_strict": int(seed_used_strict), "seed_credit": round(float(seed_credit), 6),
        "verdict": verdict_from(F, ci95, int(n_pairs)),
        "evidence_ref": str(evidence_ref),
        "recorded_at": time.strftime("%Y-%m-%dT%H:%M:%S"),
    }
    if extra:
        rec.update(dict(extra))
    return rec


def validate_record(rec: Dict[str, Any]) -> List[str]:
    missing = [k for k in REQUIRED if k not in rec]
    return missing


class FieldLedger:
    def __init__(self, path: str | Path = DEFAULT_PATH) -> None:
        self.path = Path(path)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        if not self.path.exists():
            self.path.touch()

    def append(self, rec: Dict[str, Any]) -> Dict[str, Any]:
        miss = validate_record(rec)
        if miss:
            raise ValueError(f"field_ledger record missing keys: {miss}")
        with self.path.open("a", encoding="utf-8") as f:
            f.write(json.dumps(rec, ensure_ascii=False) + "\n")
        return rec

    def rows(self) -> List[Dict[str, Any]]:
        out = []
        for ln in self.path.read_text(encoding="utf-8").splitlines():
            if ln.strip():
                out.append(json.loads(ln))
        return out

    def latest(self, field_id: str) -> Optional[Dict[str, Any]]:
        rows = [r for r in self.rows() if r.get("field_id") == field_id]
        return rows[-1] if rows else None


__all__ = ["DEFAULT_PATH", "MIN_N", "CLAIM_N", "bootstrap_f_ci", "verdict_from", "make_record",
           "validate_record", "FieldLedger"]