# -*- coding: utf-8 -*-
"""counterfactual.py —— 更新5 前置：反事实配对数据构建（只读 external-confirmed trace）。

只产出“可训练候选队列 + 清单”，不自动训练；K1-B 正式题一律排除；
没有 local/cloud 双边外判的 trace 记 skipped_not_paired，不伪造标签。
"""
from __future__ import annotations

import hashlib
import json
import time
from collections import Counter
from pathlib import Path
from typing import Any, Dict, List

EXCLUDE_PREFIXES = ("k1b_",)


def _sha256_file(p: Path) -> str:
    return hashlib.sha256(p.read_bytes()).hexdigest()


def _winner(v: Any) -> str:
    if not isinstance(v, dict) or not v.get("external"):
        return ""
    w = str(v.get("winner") or "")
    if w in ("pass", "fail", "error"):
        return w
    if "passed" in v:
        return "pass" if v.get("passed") else "fail"
    return ""


def build_counterfactual(traces_path: str | Path, out_dir: str | Path, *,
                         min_pairs: int = 20, now: float | None = None) -> Dict[str, Any]:
    src = Path(traces_path)
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    rows = [json.loads(x) for x in src.read_text(encoding="utf-8").splitlines() if x.strip()] \
        if src.exists() else []
    pairs: List[Dict[str, Any]] = []
    counts = Counter()
    skipped_k1b = 0
    skipped_unpaired = 0
    for tr in rows:
        tid = str(tr.get("task_id") or "")
        if any(tid.startswith(p) for p in EXCLUDE_PREFIXES):
            skipped_k1b += 1
            continue
        if not (tr.get("external_judge") is True and (tr.get("verdict") or {}).get("external") is True):
            skipped_unpaired += 1
            continue
        lv = tr.get("local_verdict")
        cv = tr.get("cloud_verdict")
        if not (isinstance(lv, dict) and isinstance(cv, dict)):
            by = tr.get("verdict_by_source") if isinstance(tr.get("verdict_by_source"), dict) else {}
            lv = lv if isinstance(lv, dict) else by.get("local_7b")
            cv = cv if isinstance(cv, dict) else by.get("cloud_candidate")
        lw, cw = _winner(lv), _winner(cv)
        if not lw or not cw:
            skipped_unpaired += 1
            continue
        lp, cp = lw == "pass", cw == "pass"
        if lp and not cp:
            label = "prefer_local"
            counts["local_right_cloud_wrong"] += 1
        elif cp and not lp:
            label = "prefer_cloud"
            counts["cloud_right_local_wrong"] += 1
        elif not lp and not cp:
            label = "both_wrong_repair_or_refuse"
            counts["both_wrong"] += 1
        else:
            label = "both_right_choose_cheaper"
            counts["both_right"] += 1
        rec = {
            "id": "cf_" + hashlib.sha256(f"{tr.get('trace_id')}|{tid}".encode()).hexdigest()[:12],
            "task_id": tid, "trace_id": tr.get("trace_id"), "family": tr.get("family"),
            "prompt": str(tr.get("prompt") or "")[:600],
            "local_answer": str(tr.get("local_answer") or "")[:800],
            "cloud_answer": str(tr.get("cloud_answer") or tr.get("answer") or "")[:800],
            "local_winner": lw, "cloud_winner": cw, "label": label,
            "external_confirmed": True, "source": "trace",
        }
        pairs.append(rec)
        # 种子适用/冲突/回滚配对（同一 trace 内可核查的证据）
        if tr.get("rollback") or tr.get("conflict"):
            sl = dict(rec, id=rec["id"] + "_rb", label="conflict_or_rollback",
                      conflict=bool(tr.get("conflict")), rollback=bool(tr.get("rollback")))
            pairs.append(sl)
            counts["conflict_or_rollback"] += 1
        su = tr.get("seed_usage") if isinstance(tr.get("seed_usage"), list) else []
        for i, u in enumerate(su[:2]):
            if isinstance(u, dict) and u.get("has_before_after"):
                pairs.append({
                    "id": rec["id"] + f"_seed{i}", "task_id": tid,
                    "trace_id": tr.get("trace_id"), "family": tr.get("family"),
                    "seed_before": u.get("before"), "seed_after": u.get("after"),
                    "seed_used": bool(u.get("seed_used")), "external_confirmed": True,
                    "label": "seed_effect" if u.get("seed_used") else "seed_no_effect",
                    "source": "seed_usage",
                })
                counts["seed_effect" if u.get("seed_used") else "seed_no_effect"] += 1
    out_jsonl = out / "counterfactual_pairs.jsonl"
    out_jsonl.write_text("".join(json.dumps(p, ensure_ascii=False) + "\n" for p in pairs),
                         encoding="utf-8")
    manifest = {
        "version": "counterfactual-v1", "ts": time.time() if now is None else now,
        "source": str(src), "source_sha256": _sha256_file(src) if src.exists() else "",
        "source_rows": len(rows), "pairs": len(pairs), "counts": dict(counts),
        "skipped_k1b": skipped_k1b, "skipped_unpaired": skipped_unpaired,
        "output": str(out_jsonl), "output_sha256": _sha256_file(out_jsonl),
        "training_allowed": bool(len(pairs) >= int(min_pairs)),
        "k1b_contamination": 0,
        "min_pairs": int(min_pairs),
        "note": "只产候选队列；K1-B 排除；未过门不自动训练",
    }
    (out / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2),
                                        encoding="utf-8")
    return manifest