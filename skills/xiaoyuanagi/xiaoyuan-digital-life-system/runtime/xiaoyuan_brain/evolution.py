# -*- coding: utf-8 -*-
"""evolution.py —— 受控自主进化：24h 观自在 + 观世音 + 空殿常佳（修性/觉悟）。

工程定义（不宣称开悟/证果）：
  * 观世音（Guanshiyin）：五通道持续采集（接收而不粘着）；
  * 观自在（Guanzizai）：自我扫描（目标/承诺/失败假设/种子健康/回滚记录）；
  * 为学日益 / 为道日损：前者从外证写回种子，后者清理过期/连败/噪声；
  * 空殿常佳（KongdianChangjia）：反思、压缩、放下；只产出洞见与提案，不直接写 active 种子；
  * 修性：清理失效假设/过期种子/降权候选；觉悟：给出可审计的洞察（不是宗教证量）；
  * BrainRhythm：可常驻的 24h 节律循环（每 tick 落心跳，支持压缩周期测试与真实定时守护）。
"""
from __future__ import annotations

import json
import os
import threading
import time
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence


def _now() -> float:
    return time.time()


class Guanshiyin:
    """观世音：前五识采集器的节律入口；只采集，不裁决。"""

    version = "guanshiyin-v1"

    def __init__(self, sense: Any) -> None:
        self.sense = sense

    def collect(self, channel: str, content: Any, *, source: str = "env") -> Dict[str, Any]:
        return self.sense.intake(channel, content, source=source, tag="")

    def digest(self) -> Dict[str, Any]:
        return self.sense.digest()


@dataclass
class EvolutionProposal:
    id: str
    layer: str
    kind: str
    target: str
    payload: Dict[str, Any] = field(default_factory=dict)
    reason: str = ""
    status: str = "proposed"

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


class Guanzizai:
    """观自在：自我扫描，发现问题与提案；不直接改宪法/策略。"""

    version = "guanzizai-v1"

    def scan(self, self_state: Any, seed_store: Any, traces: Sequence[Dict[str, Any]]) -> Dict[str, Any]:
        seeds = list(seed_store._seeds.values())  # noqa: SLF001 - 内部审计需要全量状态
        findings: List[str] = []
        proposals: List[EvolutionProposal] = []
        st_dict = self_state.to_dict() if hasattr(self_state, "to_dict") else dict(self_state)
        if st_dict.get("failure_hypotheses"):
            findings.append("failure_hypotheses=" + ",".join(st_dict["failure_hypotheses"][-3:]))
        rollback_n = sum(1 for t in traces if t.get("rollback"))
        accepted_n = sum(1 for t in traces if t.get("accepted"))
        if traces:
            findings.append(f"traces={len(traces)} accepted={accepted_n} rollback={rollback_n}")
        cand = [s for s in seeds if s.status == "candidate"]
        active = [s for s in seeds if s.status == "active"]
        weak = [s for s in seeds if s.status == "active" and s.confidence < 0.4]
        failing = [s for s in seeds if s.losses >= 1 and s.wins == 0]
        if cand:
            findings.append(f"candidate_seeds={len(cand)}")
            for s in cand[:3]:
                proposals.append(EvolutionProposal(
                    id=f"scan_{s.id}", layer="memory", kind="review_candidate_seed",
                    target=s.id, payload={"signature": s.signature, "scope": s.scope},
                    reason="候选种子需更多外证才可升级 active"))
        if weak:
            findings.append(f"weak_active_seeds={len(weak)}")
            for s in weak[:3]:
                proposals.append(EvolutionProposal(
                    id=f"scan_{s.id}", layer="strategy", kind="review_threshold",
                    target="route_threshold",
                    payload={"suggested": 0.6, "seed_id": s.id},
                    reason="弱 active 种子提示阈值/检索策略需复核（只提案）"))
        if failing:
            findings.append(f"failing_seeds={len(failing)}")
        if rollback_n and accepted_n == 0:
            findings.append("all_attempts_rolled_back")
            proposals.append(EvolutionProposal(
                id="scan_route_review", layer="strategy", kind="review_route",
                target="strategy",
                payload={"suggested": "conservative"},
                reason="近期全部回滚，建议复核路由策略（只提案，不直接改）"))
        if not findings:
            findings.append("quiet_no_findings")
        return {
            "version": self.version,
            "findings": findings,
            "proposals": [p.to_dict() for p in proposals],
            "stats": {"seeds": len(seeds), "active": len(active),
                      "candidate": len(cand), "rollback": rollback_n,
                      "accepted": accepted_n, "traces": len(traces)},
        }


class KongdianChangjia:
    """空殿常佳：转识成智的反思/修性/觉悟模块（工程版，不作证量宣称）。"""

    version = "kongdian-v1"

    def reflect(self, self_state: Any, seed_store: Any, traces: Sequence[Dict[str, Any]]) -> Dict[str, Any]:
        seeds = list(seed_store._seeds.values())
        active = [s for s in seeds if s.status == "active"]
        cand = [s for s in seeds if s.status == "candidate"]
        sup = [s for s in seeds if s.status == "superseded"]
        expired = [s for s in seeds if s.status == "expired"]
        rollback_n = sum(1 for t in traces if t.get("rollback"))
        insights: List[str] = [
            f"active={len(active)} candidate={len(cand)} superseded={len(sup)} expired={len(expired)}",
            f"recent_rollback={rollback_n}",
        ]
        if rollback_n:
            insights.append("回滚是保护而不是失败：无外证增益时不改答案")
        if sup:
            insights.append("被取代的种子已放下，不再自动召回")
        if not active and not traces:
            insights.append("空殿：无种子无 trace，保持空白等待下一次真实接触")
        # 只给出“可放下”的候选，不自行写 active
        drop_ids = [s.id for s in cand if s.losses >= 2]
        return {
            "version": self.version,
            "insights": insights,
            "drop_ids": drop_ids,
            "counts": {"active": len(active), "candidate": len(cand),
                       "superseded": len(sup), "expired": len(expired)},
            "note": "反思/洞见仅作审计与提案；不宣称开悟/证果",
        }

    def shuxing(self, seed_store: Any, self_state: Any, traces: Sequence[Dict[str, Any]]) -> Dict[str, Any]:
        """修性：清理过期种子与失效假设（只做记忆层安全整理）。"""
        expired = seed_store.expire_due()
        dropped = 0
        for s in list(seed_store._seeds.values()):
            if s.status == "candidate" and s.losses >= 2:
                s.status = "superseded"
                dropped += 1
        if dropped:
            seed_store.save()
        if hasattr(self_state, "failure_hypotheses"):
            self_state.failure_hypotheses = self_state.failure_hypotheses[-6:]
        return {"expired": expired, "dropped_candidates": dropped}

    def juewu(self, self_state: Any, seed_store: Any, traces: Sequence[Dict[str, Any]]) -> Dict[str, Any]:
        """觉悟：把反思压缩成可审计要点（修性之后调用）。"""
        ref = self.reflect(self_state, seed_store, traces)
        return {
            "version": self.version,
            "insights": ref["insights"],
            "counts": ref["counts"],
            "admission_basis": "external",
            "local_is_admission": False,
        }

    def consolidate(self, seed_store: Any, traces: Sequence[Dict[str, Any]]) -> Dict[str, Any]:
        return self.shuxing(seed_store, None, traces)


class BrainRhythm:
    """24h 节律：观世音采集 → 观自在扫描 → 空殿常佳反思/修性 → 心跳落盘。

    真实 24h 常驻用法：run(cycles=0, interval_s=3600) 或 interval_s=86400/24。
    测试/实测用压缩周期：cycles=24, interval_s=0（每次心跳仍是独立 tick，不冒充真实 24h）。
    """

    version = "brain-rhythm-v1"

    def __init__(self, runtime: Any) -> None:
        self.rt = runtime
        self.heartbeat_path = Path(runtime.data_dir) / "rhythm_heartbeats.jsonl"
        self.tick_count = 0
        self.last_report: Dict[str, Any] = {}

    def tick(self) -> Dict[str, Any]:
        self.tick_count += 1
        rt = self.rt
        state = rt.load_self_state()
        traces = rt.recent_traces(limit=50)
        digest = rt.guanshiyin.digest()
        scan = rt.guanzizai.scan(state, rt.seed_store, traces)
        reflect = rt.kongdian.reflect(state, rt.seed_store, traces)
        shuxing = rt.kongdian.shuxing(rt.seed_store, state, traces)
        juewu = rt.kongdian.juewu(state, rt.seed_store, traces)
        # 治理：节律只写记忆层元数据，策略层建议只登记为提案（需人类审批），不直接生效
        rt.governance.write_memory("last_rhythm_tick", self.tick_count, reason="rhythm heartbeat")
        for prop in scan.get("proposals", []):
            if prop.get("layer") == "strategy":
                existing = {p.target for p in rt.governance.proposals if p.status == "proposed"}
                if prop.get("target") not in existing:
                    rt.governance.propose_strategy(prop.get("target", "strategy"),
                                                   prop.get("payload", {}),
                                                   reason=prop.get("reason", "guanzizai proposal"))
        state.checkpoint = dict(state.checkpoint or {})
        state.checkpoint["rhythm"] = {
            "tick": self.tick_count,
            "findings": len(scan.get("findings", [])),
            "active_seeds": len(rt.seed_store.active()),
        }
        rt.save_self_state(state)
        report = {
            "tick": self.tick_count,
            "ts": _now(),
            "digest": {"events": digest.get("events", 0),
                       "channels": digest.get("channels", {})},
            "scan": scan,
            "reflect": reflect,
            "shuxing": shuxing,
            "juewu": juewu,
            "governance": rt.governance.summary(),
        }
        self.last_report = report
        self.heartbeat_path.parent.mkdir(parents=True, exist_ok=True)
        with self.heartbeat_path.open("a", encoding="utf-8") as fh:
            fh.write(json.dumps({"tick": self.tick_count, "ts": report["ts"],
                                 "findings": scan.get("findings", []),
                                 "active_seeds": len(rt.seed_store.active())},
                                ensure_ascii=False) + "\n")
        return report

    def run(self, *, cycles: int = 24, interval_s: float = 0.0,
            stop_event: Optional[threading.Event] = None) -> Dict[str, Any]:
        """跑节律。cycles<=0 表示常驻直到 stop_event；interval_s 为 tick 间隔秒。"""
        t0 = _now()
        done = 0
        errors: List[str] = []
        reports: List[Dict[str, Any]] = []
        while cycles <= 0 or done < cycles:
            if stop_event is not None and stop_event.is_set():
                break
            try:
                rep = self.tick()
                done += 1
                reports.append({"tick": rep["tick"], "ts": rep["ts"],
                                "findings": rep["scan"].get("findings", []),
                                "active_seeds": len(self.rt.seed_store.active())})
            except Exception as exc:  # noqa: BLE001
                errors.append(f"{type(exc).__name__}: {exc}"[:200])
                break
            if interval_s and interval_s > 0:
                time.sleep(float(interval_s))
        return {
            "version": self.version,
            "cycles_requested": cycles,
            "cycles_done": done,
            "interval_s": interval_s,
            "wall_s": round(_now() - t0, 3),
            "heartbeat_path": str(self.heartbeat_path),
            "errors": errors,
            "last": reports[-1] if reports else {},
            "reports": reports,
        }


__all__ = ["EvolutionProposal", "Guanshiyin", "Guanzizai", "KongdianChangjia", "BrainRhythm"]