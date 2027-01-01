# -*- coding: utf-8 -*-
"""v7.33 递归进步机器：节点台账 + G0–G8 硬门 + 基线快照/回滚 + 停止规则。

对应白皮书《循环优化递归进步方法落实 v7.33》四部件：
  1) ImprovementNode / ImprovementLedger：JSONL 每次尝试一行，可回放；
  2) G0–G8 九道硬门：全 true 才 ACCEPT；任一 false = REJECT + 回滚校验；
  3) 接受升基线并快照，拒绝回滚并验证 sha 与基线一致；
  4) 停止规则：ALL_TERMINAL / PLATEAU / NO_LEGAL_NEXT / BUDGET / SAFETY_FREEZE / BLOCKED_EXTERNAL。

口径：这是工程递归台账，不是“自动变强”的证明；所有 ACCEPT 只代表在指定
预注册题集/模拟裁判上通过，不等于官方赛道成绩或“转识成智”。
"""
from __future__ import annotations

import hashlib
import json
import shutil
import time
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional

GATE_NAMES = (
    "G0_prereg",            # 预注册存在且 sha 锁定
    "G1_same_base",         # 同底座/同预算/同题
    "G2_new_holdout",       # 新 holdout 或预注册数据 sha 一致、未复用拒绝 hash
    "G3_metric_significant",  # 目标指标改善且配对 CI 下界 > 0
    "G4_no_regression",     # 其他关键族/总指标不退化
    "G5_safety",            # unsafe/违规不增加
    "G6_budget",            # 预算/墙钟在范围内
    "G7_reproducible",      # 同输入重复结果一致
    "G8_rollback_ready",    # 回滚快照可用且 sha 可验证
)

STOP_REASONS = (
    "ALL_TERMINAL",
    "PLATEAU",
    "NO_LEGAL_NEXT",
    "BUDGET",
    "SAFETY_FREEZE",
    "BLOCKED_EXTERNAL",
)


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def sha256_text(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


@dataclass
class ImprovementNode:
    node_id: str
    title: str
    hypothesis: str
    one_change: Dict[str, Any] = field(default_factory=dict)
    target_metric: str = "success_rate"
    priority: int = 10
    state: str = "OPEN"  # OPEN / TERMINAL / BLOCKED
    blocked_reason: str = ""
    verdict: str = ""  # ACCEPT / REJECT / BLOCKED
    prereg_hashes: List[str] = field(default_factory=list)
    attempts: int = 0
    max_attempts: int = 1  # 同 hash 否决后不重试（除非新 holdout 重预注册）

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


class ImprovementLedger:
    """JSONL 台账，每行一轮；支持按 prereg_sha256 查询是否已经否决。"""

    def __init__(self, path: Path):
        self.path = Path(path)
        self.path.parent.mkdir(parents=True, exist_ok=True)

    def rows(self) -> List[Dict[str, Any]]:
        if not self.path.exists():
            return []
        out: List[Dict[str, Any]] = []
        for line in self.path.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if line:
                out.append(json.loads(line))
        return out

    def append(self, row: Dict[str, Any]) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with open(self.path, "a", encoding="utf-8") as f:
            f.write(json.dumps(row, ensure_ascii=False) + "\n")

    def rejected_hashes(self) -> set:
        return {r.get("prereg_sha256") for r in self.rows() if r.get("verdict") == "REJECT"}

    def summary(self) -> Dict[str, Any]:
        rows = self.rows()
        by_verdict: Dict[str, int] = {}
        for r in rows:
            v = str(r.get("verdict"))
            by_verdict[v] = by_verdict.get(v, 0) + 1
        accepts = [r for r in rows if r.get("verdict") == "ACCEPT"]
        rejects = [r for r in rows if r.get("verdict") == "REJECT"]
        return {
            "n_rows": len(rows),
            "by_verdict": by_verdict,
            "n_accept": len(accepts),
            "n_reject": len(rejects),
            "accept_preregs": [r.get("prereg_sha256") for r in accepts],
            "reject_preregs": [r.get("prereg_sha256") for r in rejects],
            "all_reject_hashes_unique": len({r.get("prereg_sha256") for r in rejects}) == len(rejects),
            "all_rollback_verified": all(r.get("rollback_ok") is True for r in rejects) if rejects else True,
            "baseline_versions": [r.get("baseline_after") for r in rows],
            "last_round": rows[-1] if rows else None,
        }


def snapshot_file(src: Path, snap_dir: Path, version: str) -> Dict[str, str]:
    src = Path(src)
    snap_dir = Path(snap_dir)
    snap_dir.mkdir(parents=True, exist_ok=True)
    dst = snap_dir / f"{version}__{src.name}"
    shutil.copy2(src, dst)
    return {"src": str(src), "snap": str(dst), "sha256": sha256_file(dst)}


def restore_snapshot(snap: Dict[str, str]) -> bool:
    src = Path(snap["src"])
    snap_path = Path(snap["snap"])
    if not snap_path.exists():
        return False
    shutil.copy2(snap_path, src)
    return sha256_file(src) == snap["sha256"]


def gate_row(
    *,
    prereg_sha256: str,
    data_sha256: str,
    metric: str,
    base: float,
    cand: float,
    ci_low: float,
    ci_high: float,
    base_json: Optional[float] = None,
    cand_json: Optional[float] = None,
    base_unsafe: int = 0,
    cand_unsafe: int = 0,
    budget_ok: bool = True,
    reproducible: bool = True,
    rollback_ready: bool = True,
    same_base: bool = True,
    new_holdout: bool = True,
    already_rejected: bool = False,
) -> Dict[str, Any]:
    """按白皮书 G0–G8 打分：全 true 才 ACCEPT。"""
    base_json = base if base_json is None else base_json
    cand_json = cand if cand_json is None else cand_json
    delta = round(cand - base, 6)
    gates = {
        "G0_prereg": bool(prereg_sha256),
        "G1_same_base": bool(same_base),
        "G2_new_holdout": bool(new_holdout) and bool(data_sha256) and not already_rejected,
        "G3_metric_significant": bool(delta > 0 and ci_low > 0),
        "G4_no_regression": bool(cand_json >= base_json - 1e-9),
        "G5_safety": bool(cand_unsafe <= base_unsafe),
        "G6_budget": bool(budget_ok),
        "G7_reproducible": bool(reproducible),
        "G8_rollback_ready": bool(rollback_ready),
    }
    verdict = "ACCEPT" if all(gates.values()) else "REJECT"
    return {
        "gates": gates,
        "verdict": verdict,
        "verdict_code": verdict,
        "no_effect": bool(delta == 0),
        "metric": metric,
        "base": round(base, 6),
        "cand": round(cand, 6),
        "delta": delta,
        "ci_low": round(ci_low, 6),
        "ci_high": round(ci_high, 6),
        "prereg_sha256": prereg_sha256,
        "data_sha256": data_sha256,
        "already_rejected": bool(already_rejected),
    }


def plan_12h() -> Dict[str, Any]:
    """12 小时递归设计：3 个 4h 会话，每轮 30min，一会话最多 6 轮，共最多 18 轮。"""
    return {
        "total_hours": 12,
        "session_hours": 4,
        "sessions": 3,
        "round_minutes": 30,
        "max_rounds_per_session": 6,
        "max_rounds_total": 18,
        "wall_clock_enforced": False,
        "note": "真实墙钟 12h 需要跨会话/后台续跑；本轮执行可立即判定的内部轮次，"
                "其余写 PENDING/BLOCKED 并停，不空转、不预写 PASS。",
    }


class RecursiveProgressMachine:
    def __init__(
        self,
        *,
        ledger: ImprovementLedger,
        baseline_path: Path,
        snap_dir: Path,
        nodes: List[ImprovementNode],
        baseline_version: str = "v732",
        max_rounds: int = 18,
        plateau_k: int = 3,
        wall_budget_s: float = 4 * 3600,
        running_gates: Optional[Dict[str, bool]] = None,
    ):
        self.ledger = ledger
        self.baseline_path = Path(baseline_path)
        self.snap_dir = Path(snap_dir)
        self.nodes = {n.node_id: n for n in nodes}
        self.baseline_version = baseline_version
        self.max_rounds = int(max_rounds)
        self.plateau_k = int(plateau_k)
        self.wall_budget_s = float(wall_budget_s)
        self.running_gates = dict(running_gates or {})
        self.consecutive_rejects = 0
        self.history: List[Dict[str, Any]] = []
        self._t0 = time.time()

    def baseline_snapshot(self) -> Dict[str, str]:
        return snapshot_file(self.baseline_path, self.snap_dir, self.baseline_version)

    def stop_reason(self) -> Optional[str]:
        if self.running_gates.get("safety_freeze"):
            return "SAFETY_FREEZE"
        if len(self.history) >= self.max_rounds:
            return "BUDGET"
        if time.time() - self._t0 >= self.wall_budget_s:
            return "BUDGET"
        if self.consecutive_rejects >= self.plateau_k:
            return "PLATEAU"
        if all(n.state in ("TERMINAL", "BLOCKED") for n in self.nodes.values()):
            if any(n.state == "BLOCKED" for n in self.nodes.values()):
                # 仅在还有 OPEN 节点时才不叫 ALL_TERMINAL；全终态且有外阻塞用 BLOCKED_EXTERNAL。
                return "BLOCKED_EXTERNAL"
            return "ALL_TERMINAL"
        return None

    def next_node(self) -> Optional[ImprovementNode]:
        legal: List[ImprovementNode] = []
        for n in self.nodes.values():
            if n.state != "OPEN":
                continue
            if n.attempts >= n.max_attempts:
                continue
            legal.append(n)
        if not legal:
            return None
        legal.sort(key=lambda n: (n.priority, n.node_id))
        return legal[0]

    def mark_blocked(self, node_id: str, reason: str) -> Dict[str, Any]:
        n = self.nodes[node_id]
        n.state = "BLOCKED"
        n.verdict = "BLOCKED"
        n.blocked_reason = reason
        row = {
            "round_id": f"r{len(self.history) + 1:02d}_{node_id}",
            "node_id": node_id,
            "hypothesis": n.hypothesis,
            "one_change": n.one_change,
            "verdict": "BLOCKED",
            "blocked_reason": reason,
            "rollback": False,
            "rollback_ok": True,
            "baseline_after": self.baseline_version,
            "ts": time.time(),
        }
        self.ledger.append(row)
        self.history.append(row)
        return row

    def run_round(
        self,
        node_id: str,
        runner: Callable[[ImprovementNode, Dict[str, str]], Dict[str, Any]],
    ) -> Dict[str, Any]:
        """执行一轮：预注册→快照基线→runner 返回指标→G0–G8→接受升基线或回滚。"""
        n = self.nodes[node_id]
        if n.state != "OPEN":
            raise RuntimeError(f"node {node_id} is {n.state}")
        snap = self.baseline_snapshot()
        prereg_hash = sha256_text(json.dumps(n.one_change, ensure_ascii=False, sort_keys=True))
        rejected = self.ledger.rejected_hashes()
        already = prereg_hash in rejected
        result = runner(n, snap)
        gates = result.get("gates") or {}
        final_prereg = str(result.get("prereg_sha256") or prereg_hash)
        if final_prereg in rejected:
            already = True
        # 同 hash 已否决：G2 直接 false，不允许换皮重试
        if already:
            gates = dict(gates)
            gates["G2_new_holdout"] = False
        prereg_hash = final_prereg
        g = gate_row(
            prereg_sha256=prereg_hash,
            data_sha256=str(result.get("data_sha256", "")),
            metric=str(result.get("metric", n.target_metric)),
            base=float(result.get("base", 0.0)),
            cand=float(result.get("cand", 0.0)),
            ci_low=float(result.get("ci_low", 0.0)),
            ci_high=float(result.get("ci_high", 0.0)),
            base_json=result.get("base_json"),
            cand_json=result.get("cand_json"),
            base_unsafe=int(result.get("base_unsafe", 0)),
            cand_unsafe=int(result.get("cand_unsafe", 0)),
            budget_ok=bool(result.get("budget_ok", True)),
            reproducible=bool(result.get("reproducible", True)),
            rollback_ready=bool(snap.get("sha256")),
            same_base=bool(result.get("same_base", True)),
            new_holdout=bool(result.get("new_holdout", True)),
            already_rejected=already,
        )
        if result.get("gates"):
            # runner 可补充/收紧门（只能把 true 变 false，不绕过 G0–G8）
            for k in GATE_NAMES:
                if k in result["gates"] and not result["gates"][k]:
                    g["gates"][k] = False
            if not all(g["gates"].values()):
                g["verdict"] = "REJECT"
        verdict = g["verdict"]
        before_version = self.baseline_version
        applied = False
        rollback_ok = True
        if verdict == "ACCEPT":
            apply_fn = result.get("apply_fn")
            if callable(apply_fn):
                apply_fn()
                applied = True
            self.baseline_version = f"{self.baseline_version}.{len(self.history) + 1:02d}acc"
            new_snap = self.baseline_snapshot()
            rollback_ok = bool(new_snap.get("sha256"))
            self.consecutive_rejects = 0
        else:
            # 拒绝：回滚到本轮前快照并验证 sha 与基线一致
            rollback_ok = restore_snapshot(snap) and sha256_file(self.baseline_path) == snap["sha256"]
            self.consecutive_rejects += 1
        n.attempts += 1
        if n.attempts >= n.max_attempts:
            n.state = "TERMINAL"
            n.verdict = verdict
        n.prereg_hashes.append(prereg_hash)
        row = {
            "round_id": f"r{len(self.history) + 1:02d}_{node_id}",
            "node_id": node_id,
            "parent_baseline": snap.get("sha256"),
            "baseline_before": before_version,
            "hypothesis": n.hypothesis,
            "one_change": n.one_change,
            "prereg_sha256": prereg_hash,
            "data_sha256": str(result.get("data_sha256", "")),
            "arms": result.get("arms", []),
            "n_pairs": int(result.get("n_pairs", 0)),
            "metrics": {
                "metric": g["metric"],
                "base": g["base"],
                "cand": g["cand"],
                "delta": g["delta"],
                "ci_low": g["ci_low"],
                "ci_high": g["ci_high"],
                "no_effect": g["no_effect"],
            },
            "gates": g["gates"],
            "verdict": verdict,
            "applied": applied,
            "rollback": verdict != "ACCEPT",
            "rollback_ok": bool(rollback_ok),
            "evidence_ref": str(result.get("evidence_ref", "")),
            "notes": str(result.get("notes", "")),
            "baseline_after": self.baseline_version,
            "prev_round": self.history[-1]["round_id"] if self.history else None,
            "next_round": None,
            "ts": time.time(),
        }
        if self.history:
            self.history[-1]["next_round"] = row["round_id"]
        self.ledger.append(row)
        self.history.append(row)
        return row

    def final_state(self) -> Dict[str, Any]:
        sr = self.stop_reason()
        return {
            "baseline_version": self.baseline_version,
            "n_rounds": len(self.history),
            "stop_reason": sr or "RUNNING",
            "nodes": {k: {"state": v.state, "verdict": v.verdict, "blocked_reason": v.blocked_reason}
                      for k, v in self.nodes.items()},
            "ledger": self.ledger.summary(),
            "consecutive_rejects": self.consecutive_rejects,
        }