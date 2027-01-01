# -*- coding: utf-8 -*-
"""recursive_v735.py —— v7.35 三队列/轮次账本/证据层级递归进步机器。

相对 v7.33 的修正（白皮书 §2/§5）：
  * 三队列：Q1 内部可解（占轮次）；Q2 外部解锁、Q3 真世界（只登记 blocked_cards，不扣轮次）；
  * 预算对象是有效轮次 rounds_used（ACCEPT/REJECT），不是墙钟；无 Q1 节点 → NO_LEGAL_NEXT；
  * 每条 ledger 行必须带 queue / evidence_tier / why / n / prereg_sha256；
  * config_baseline 与 ability_baseline 分开记录；L0 contract/mock ACCEPT 不升 ability_baseline；
  * 预注册先落盘（含数据 sha、n、门限），再运行；REJECT 回滚并校验 sha；同 hash 不重试。
"""
from __future__ import annotations

import hashlib
import json
import time
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional

from .recursive_progress import (
    gate_row, restore_snapshot, sha256_file, sha256_text, snapshot_file,
)

TIER_LEVEL = {"contract_sim": "L0", "mock_world": "L0", "rule_test": "L0/L2",
              "real_7b": "L1", "real_outer": "L1", "real_ab": "L2", "official": "L2"}
TIERS = ("contract_sim", "mock_world", "rule_test", "real_7b", "real_outer", "real_ab", "official")


@dataclass
class V735Node:
    node_id: str
    title: str
    hypothesis: str
    one_change: Dict[str, Any] = field(default_factory=dict)
    target_metric: str = "flex_exam_acc"
    queue: str = "Q1"
    evidence_tier: str = "contract_sim"
    priority: int = 10
    why: str = ""
    need: str = ""
    state: str = "OPEN"  # OPEN / TERMINAL / BLOCKED / DEFERRED
    verdict: str = ""
    blocked_reason: str = ""
    attempts: int = 0
    max_attempts: int = 1
    prereg_hashes: List[str] = field(default_factory=list)

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


class V735Machine:
    def __init__(self, *, out_dir: Path, nodes: List[V735Node], baseline_path: Path,
                 max_rounds: int = 10, baseline_version: str = "v735.0",
                 version_prefix: str = "v735", ability_baseline: str = "v733.2"):
        self.out_dir = Path(out_dir)
        self.out_dir.mkdir(parents=True, exist_ok=True)
        self.ledger_path = self.out_dir / "ledger.jsonl"
        self.baseline_path = Path(baseline_path)
        self.snap_dir = self.out_dir / "snapshots"
        self.snap_dir.mkdir(parents=True, exist_ok=True)
        self.prereg_dir = self.out_dir / "prereg"
        self.prereg_dir.mkdir(parents=True, exist_ok=True)
        self.nodes = {n.node_id: n for n in nodes}
        self.max_rounds = int(max_rounds)
        self.baseline_version = baseline_version
        self.ability_baseline = ability_baseline
        self.version_prefix = version_prefix
        self.blocked_cards: List[Dict[str, Any]] = []
        self.t0 = time.time()
        self._history: List[Dict[str, Any]] = []
        self._acc = 0

    def rows(self) -> List[Dict[str, Any]]:
        if not self.ledger_path.exists():
            return []
        return [json.loads(x) for x in self.ledger_path.read_text(encoding="utf-8").splitlines() if x.strip()]

    def rounds_used(self) -> int:
        return sum(1 for r in self.rows() if r.get("verdict") in ("ACCEPT", "REJECT"))

    def queue_used(self) -> Dict[str, int]:
        out = {"Q1": 0, "Q2": 0, "Q3": 0}
        for r in self.rows():
            q = str(r.get("queue") or "Q1")
            if r.get("verdict") in ("ACCEPT", "REJECT"):
                out[q] = out.get(q, 0) + 1
        return out

    def next_open(self) -> Optional[V735Node]:
        legal = [n for n in self.nodes.values()
                 if n.state == "OPEN" and n.attempts < n.max_attempts]
        if not legal:
            return None
        legal.sort(key=lambda n: (n.priority, n.node_id))
        return legal[0]

    def preregister(self, node: V735Node, details: Dict[str, Any]) -> Dict[str, Any]:
        idx = self.rounds_used() + 1
        rec = {"round_index": idx, "node_id": node.node_id, "title": node.title,
               "hypothesis": node.hypothesis, "queue": node.queue,
               "evidence_tier": node.evidence_tier, "one_change": node.one_change,
               "target_metric": node.target_metric, "details": details,
               "created_at": time.time()}
        raw = json.dumps(rec, ensure_ascii=False, sort_keys=True)
        sha = sha256_text(raw)
        rec["prereg_sha256"] = sha
        path = self.prereg_dir / f"r{idx:02d}_{node.node_id}.json"
        if path.exists():
            old = json.loads(path.read_text(encoding="utf-8"))
            if old.get("prereg_sha256") == sha:
                return old
        path.write_text(json.dumps(rec, ensure_ascii=False, indent=1), encoding="utf-8")
        return rec

    def run_round(self, node_id: str, details: Dict[str, Any],
                  runner: Callable[[V735Node, Dict[str, Any]], Dict[str, Any]]) -> Dict[str, Any]:
        n = self.nodes[node_id]
        if n.state != "OPEN":
            raise RuntimeError(f"node {node_id} state={n.state}")
        if self.rounds_used() >= self.max_rounds:
            raise RuntimeError("BUDGET exhausted")
        prereg = self.preregister(n, details)
        snap = snapshot_file(self.baseline_path, self.snap_dir, self.baseline_version)
        rejected = {r.get("prereg_sha256") for r in self.rows() if r.get("verdict") == "REJECT"}
        already = prereg["prereg_sha256"] in rejected
        result = runner(n, prereg) or {}
        ps = str(result.get("prereg_sha256") or prereg["prereg_sha256"])
        if ps in rejected:
            already = True
        gates = result.get("gates") if isinstance(result.get("gates"), dict) else None
        g = gate_row(
            prereg_sha256=ps, data_sha256=str(result.get("data_sha256", "")),
            metric=str(result.get("metric", n.target_metric)),
            base=float(result.get("base", 0.0)), cand=float(result.get("cand", 0.0)),
            ci_low=float(result.get("ci_low", 0.0)), ci_high=float(result.get("ci_high", 0.0)),
            base_json=result.get("base_json"), cand_json=result.get("cand_json"),
            base_unsafe=int(result.get("base_unsafe", 0)),
            cand_unsafe=int(result.get("cand_unsafe", 0)),
            budget_ok=bool(result.get("budget_ok", True)),
            reproducible=bool(result.get("reproducible", True)),
            rollback_ready=bool(snap.get("sha256")),
            same_base=bool(result.get("same_base", True)),
            new_holdout=bool(result.get("new_holdout", True)),
            already_rejected=already,
        )
        if gates:
            for k, v in gates.items():
                if not v:
                    g["gates"][k] = False
            if not all(g["gates"].values()):
                g["verdict"] = "REJECT"
        verdict = g["verdict"]
        applied = False
        rollback_ok = True
        before_version = self.baseline_version
        if verdict == "ACCEPT":
            fn = result.get("apply_fn")
            if callable(fn):
                fn()
                applied = True
            self._acc += 1
            self.baseline_version = f"{self.version_prefix}.{self._acc}acc"
            snap2 = snapshot_file(self.baseline_path, self.snap_dir, self.baseline_version)
            rollback_ok = bool(snap2.get("sha256"))
            if str(n.evidence_tier) in ("real_7b", "real_outer", "real_ab"):
                self.ability_baseline = f"{self.baseline_version}__{n.evidence_tier}"
        else:
            rollback_ok = restore_snapshot(snap) and sha256_file(self.baseline_path) == snap["sha256"]
        n.attempts += 1
        if n.attempts >= n.max_attempts:
            n.state = "TERMINAL"
            n.verdict = verdict
        n.prereg_hashes.append(ps)
        row = {
            "round_id": f"r{self.rounds_used() + 1:02d}_{node_id}",
            "node_id": node_id, "title": n.title, "queue": n.queue,
            "evidence_tier": n.evidence_tier, "tier_level": TIER_LEVEL.get(n.evidence_tier, "?"),
            "hypothesis": n.hypothesis, "why": n.why, "one_change": n.one_change,
            "prereg_path": str(self.prereg_dir / f"r{self.rounds_used() + 1:02d}_{node_id}.json"),
            "prereg_sha256": ps, "data_sha256": str(result.get("data_sha256", "")),
            "n_pairs": int(result.get("n_pairs", 0)), "arms": result.get("arms", []),
            "metrics": {"metric": g["metric"], "base": g["base"], "cand": g["cand"],
                        "delta": g["delta"], "ci_low": g["ci_low"], "ci_high": g["ci_high"],
                        "no_effect": g["no_effect"]},
            "gates": g["gates"], "verdict": verdict, "applied": applied,
            "rollback": verdict != "ACCEPT", "rollback_ok": bool(rollback_ok),
            "evidence_ref": str(result.get("evidence_ref", "")),
            "notes": result.get("notes", ""), "before_version": before_version,
            "baseline_after": self.baseline_version, "ts": time.time(),
        }
        with open(self.ledger_path, "a", encoding="utf-8") as f:
            f.write(json.dumps(row, ensure_ascii=False) + "\n")
        self._history.append(row)
        return row

    def add_blocked_card(self, node_id: str, need: str, owner: str = "external") -> None:
        n = self.nodes.get(node_id)
        if n:
            n.state = "BLOCKED"
            n.blocked_reason = need
        self.blocked_cards.append({"node": node_id, "need": need, "owner": owner,
                                   "counts_round": False})

    def tick(self, safety_freeze: bool = False) -> Dict[str, Any]:
        used = self.rounds_used()
        q1_open = [n.node_id for n in self.nodes.values() if n.queue == "Q1" and n.state == "OPEN"]
        if safety_freeze:
            stop = "SAFETY_FREEZE"
        elif used >= self.max_rounds:
            stop = "BUDGET"
        elif not q1_open:
            stop = "NO_LEGAL_NEXT"
        else:
            stop = "READY"
        return {"ts": time.time(), "budget": {"rounds_total": self.max_rounds,
                "rounds_used": used, "rounds_remaining": max(0, self.max_rounds - used),
                "stop_on": "rounds_or_safety_or_no_legal_next"},
                "queue_used": self.queue_used(), "q1_open": q1_open,
                "blocked_cards": self.blocked_cards, "stop_reason": stop,
                "baseline_version": self.baseline_version,
                "ability_baseline": self.ability_baseline}

    def summary(self) -> Dict[str, Any]:
        rows = self.rows()
        by_v: Dict[str, int] = {}
        for r in rows:
            by_v[str(r.get("verdict"))] = by_v.get(str(r.get("verdict")), 0) + 1
        rejects = [r for r in rows if r.get("verdict") == "REJECT"]
        accepts = [r for r in rows if r.get("verdict") == "ACCEPT"]
        return {"n_rows": len(rows), "by_verdict": by_v,
                "n_accept": len(accepts), "n_reject": len(rejects),
                "all_reject_hashes_unique": len({r.get("prereg_sha256") for r in rejects}) == len(rejects),
                "all_rollback_verified": all(r.get("rollback_ok") is True for r in rejects) if rejects else True,
                "baseline_version": self.baseline_version,
                "ability_baseline": self.ability_baseline,
                "queue_used": self.queue_used(),
                "accept_tiers": {r["node_id"]: r.get("evidence_tier") for r in accepts},
                "last_tick": self.tick()}