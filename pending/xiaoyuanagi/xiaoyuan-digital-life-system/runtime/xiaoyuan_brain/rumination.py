# -*- coding: utf-8 -*-
"""rumination.py —— 有界反刍/睡眠巩固（数字生命 v1.2 / 更新3）。

只读 trace/种子/外判；不加载 7B；默认 dry-run；只有 external 确认的失败才可
--apply --approve 写回 active 种子；不自我训练、不自我奖励、不写答案全文。
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import time
from pathlib import Path
from typing import Any, Dict, List, Optional

from .weishi import SeedStore, _atomic_write_text, _now, error_signature

DEFAULT_STATE_DIR = Path(__file__).resolve().parents[1] / "state"


def _read_jsonl(path: Path) -> List[Dict[str, Any]]:
    if not path.exists():
        return []
    out: List[Dict[str, Any]] = []
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line:
            continue
        try:
            out.append(json.loads(line))
        except Exception:  # noqa: BLE001
            continue
    return out


def _external_confirmed(tr: Dict[str, Any]) -> bool:
    v = tr.get("verdict") or {}
    return bool(tr.get("external_judge") is True and v.get("external") is True
                and v.get("winner") in ("fail", "pass"))


def _locator(error: str) -> str:
    txt = str(error or "")
    for pat in (r"FAILED\s+\S+::(\w+)", r"File \"[^\"]+\", line (\d+)", r"(test_\w+)"):
        m = re.search(pat, txt)
        if m:
            return m.group(1)[:80]
    return "unknown"


class Rumination:
    """有界重放：采样最近失败/回滚 trace → 归因 → 候选种子/RepairPlan → 外证 → 写回。"""

    loads_7b = False
    version = "rumination-v1.2"

    def run(self, state_dir: str | Path = DEFAULT_STATE_DIR, *,
            max_traces: int = 20, time_budget_s: float = 300.0,
            apply: bool = False, approve: bool = False,
            now: Optional[float] = None) -> Dict[str, Any]:
        t0 = time.time()
        sd = Path(state_dir)
        traces_path = sd / "traces.jsonl"
        seed_path = sd / "seed_store.jsonl"
        traces = _read_jsonl(traces_path)[-max(0, int(max_traces)):]
        seeds = SeedStore(seed_path) if seed_path.exists() else SeedStore(seed_path)
        candidates: List[Dict[str, Any]] = []
        written: List[str] = []
        scanned = 0
        stopped = "done"
        seen_sig: set[str] = set()
        for tr in traces:
            if time.time() - t0 > float(time_budget_s):
                stopped = "time_budget"
                break
            scanned += 1
            if not _external_confirmed(tr):
                continue  # 无外证：不产生可写回候选
            v = tr.get("verdict") or {}
            winner = str(v.get("winner") or "")
            if winner == "pass" and not tr.get("rollback"):
                continue  # 只反刍失败/回滚/负增益，不复盘成功当奖励
            err = str(v.get("error") or tr.get("last_error") or "")[:600]
            principle = str(v.get("principle") or "").strip()
            if not principle:
                principle = "失败类型：" + str((tr.get("decision") or {}).get("failure_mode") or "unknown")
            sig = str(v.get("signature") or error_signature(err or principle))
            if not err and not principle:
                continue
            tid = str(tr.get("task_id") or "")
            fam = str(tr.get("family") or tr.get("task_group") or "")
            key = f"{tid}|{sig}|{principle[:80]}"
            if key in seen_sig:
                continue
            seen_sig.add(key)
            scope = f"family:{fam}" if fam else f"task:{tid}"
            candidates.append({
                "kind": "seed_candidate", "task_id": tid, "trace_id": tr.get("trace_id"),
                "signature": sig, "content": principle[:300], "scope": scope,
                "domain": fam, "cause_tag": sig, "strength": "soft",
                "expected_route": str((tr.get("route") or "")),
                "fallback_route": "cloud" if tr.get("route") != "cloud" else "search",
                "precondition": "同类失败可参考；不禁止工具/外脑",
                "evidence_refs": [str(tr.get("trace_id") or "")],
                "external_confirmed": True, "source_trace_id": tr.get("trace_id"),
            })
            # RepairPlan 候选：只给结构与提示，不写答案
            candidates.append({
                "kind": "repair_plan_candidate", "task_id": tid, "trace_id": tr.get("trace_id"),
                "failure_mode": str((tr.get("decision") or {}).get("failure_mode") or "unknown"),
                "error_locator": _locator(err), "repair_hint": principle[:200],
                "next_action": "local_repair" if tr.get("local_answer") else "cloud_retry",
                "fallback_action": "stop", "external_confirmed": True,
            })
            candidates.append({
                "kind": "training_candidate", "task_id": tid, "trace_id": tr.get("trace_id"),
                "error": err[:300], "verified_by": "external", "accepted": False,
                "reason": "仅 external-confirmed 失败对进训练队列，不自动训练",
            })
        no_lesson = len(candidates) == 0
        if not traces:
            stopped = "no_traces"
        elif no_lesson and stopped != "time_budget":
            stopped = "no_lesson"
        budget_exhausted = (time.time() - t0) > float(time_budget_s)
        can_apply = bool(apply and approve and not no_lesson and not budget_exhausted)
        train_queue_written = 0
        if can_apply:
            train_queue = sd / "training_queue.jsonl"
            for c in candidates:
                if c["kind"] != "seed_candidate":
                    continue
                s = seeds.add(kind="failure_mode", signature=c["signature"], content=c["content"],
                              scope=c["scope"], provenance=c["evidence_refs"],
                              external=True, evidence_ok=True, confidence=0.55,
                              seed_applicable=True, strength="soft",
                              precondition=c["precondition"],
                              expected_route=c["expected_route"], fallback_route=c["fallback_route"],
                              action="route", domain=c["domain"], cause_tag=c["cause_tag"],
                              evidence_refs=c["evidence_refs"], source="rumination")
                c["seed_id"] = s.id
                written.append(s.id)
            for c in candidates:
                if c["kind"] == "training_candidate":
                    rec = dict(c, ts=_now())
                    train_queue.parent.mkdir(parents=True, exist_ok=True)
                    with train_queue.open("a", encoding="utf-8") as fh:
                        fh.write(json.dumps(rec, ensure_ascii=False) + "\n")
                    train_queue_written += 1
        cost = {"traces_scanned": scanned, "traces_available": len(traces),
                "seconds": round(time.time() - t0, 4), "llm_calls": 0,
                "train_queue_written": train_queue_written}
        result = {"run_id": "rum_" + hashlib.sha256(f"{t0}".encode()).hexdigest()[:10],
                  "ts": _now(), "version": self.version, "dry_run": not can_apply,
                  "apply": bool(apply), "approve": bool(approve), "stopped": stopped,
                  "no_lesson": no_lesson, "candidates": candidates, "written": written,
                  "cost": cost, "loads_7b": False}
        runs_path = sd / "rumination_runs.jsonl"
        runs_path.parent.mkdir(parents=True, exist_ok=True)
        with runs_path.open("a", encoding="utf-8") as fh:
            fh.write(json.dumps(result, ensure_ascii=False) + "\n")
        return result


def run(state_dir: str | Path = DEFAULT_STATE_DIR, **kwargs: Any) -> Dict[str, Any]:
    return Rumination().run(state_dir, **kwargs)


def main(argv: Optional[List[str]] = None) -> int:
    ap = argparse.ArgumentParser(description="小袁有界反刍/睡眠巩固（不加载 7B）")
    ap.add_argument("--state-dir", default=str(DEFAULT_STATE_DIR))
    ap.add_argument("--max-traces", type=int, default=20)
    ap.add_argument("--budget-s", type=float, default=300.0)
    ap.add_argument("--apply", action="store_true")
    ap.add_argument("--approve", action="store_true")
    ap.add_argument("--out", default="")
    args = ap.parse_args(argv)
    res = Rumination().run(args.state_dir, max_traces=args.max_traces,
                           time_budget_s=args.budget_s, apply=args.apply, approve=args.approve)
    if args.out:
        _atomic_write_text(Path(args.out), json.dumps(res, ensure_ascii=False, indent=2))
    print(json.dumps({"stopped": res["stopped"], "no_lesson": res["no_lesson"],
                      "candidates": len(res["candidates"]), "written": res["written"],
                      "dry_run": res["dry_run"], "cost": res["cost"]}, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())