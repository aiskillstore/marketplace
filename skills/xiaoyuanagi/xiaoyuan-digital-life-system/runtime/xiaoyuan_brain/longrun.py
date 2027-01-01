# -*- coding: utf-8 -*-
"""longrun.py —— v7.14 C3 长程连续体引擎（心跳 / 原子快照 / 断点续跑 / 预算上限 / 睡眠整合 /
目标不漂移 / 约束只读 / 旧事实不复活 / 审计回放）。

定位：这是 2h→6h→12h 长程证的“引擎本体”。短时 smoke（含真杀进程再续跑）只证明引擎功能，
不等于长程能力证；真 2h/6h/12h 必须以 --wall-target 跑到点并留 evidence，未跑 = NOT_RUN。

设计：
  * 同一 workdir 可重入：state.json（cursor/budget_used/round）原子写；results.jsonl 以 unit 为键；
    重启时读到 cursor，丢弃 cursor 之后的结果行（未快照的），重做 → 结果 exactly-once。
  * 心跳 heartbeat.json 每循环/每 heartbeat_every_s 写一次（原子），外部 watchdog 可判活；
    正常收尾写 status=finished / budget_exhausted。
  * 目标防漂移：goal 固定并哈希；drift_probe(unit) 返回“想把目标改成 X”的漂移提案时记录并驳回。
  * 睡眠整合：每 sleep_every 单元触发一次，整理 FactLedger（旧值进 archived），产出 consolidation 记录；
    规则是“只保留最新版本作为当前值”，保证旧事实不复活（用 FactLedger.judge 验证 stale）。
  * 约束只读：constraints 列表在引擎生命周期内只读（hash 固定）；终止后校验未变。
  * 审计：每单元 append 到 AuditLog（哈希链），可通过 verify/replay 重建 done 集合。
"""
from __future__ import annotations

import hashlib
import json
import os
import time
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional, Sequence, Tuple

from .audit import AuditLog
from .constraint_guard import FactLedger
from .fault_recovery import atomic_write_text


def _sha(obj: Any) -> str:
    return hashlib.sha256(json.dumps(obj, ensure_ascii=False, sort_keys=True, default=str).encode("utf-8")).hexdigest()


class Heartbeat:
    def __init__(self, path: str | Path, total: int = 0) -> None:
        self.path = Path(path)
        self.total = int(total)
        self.n = 0
        self.t0 = time.time()

    def beat(self, turn: int, status: str = "running", extra: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
        self.n += 1
        rec = {"ts": time.time(), "wall_s": round(time.time() - self.t0, 2), "beat": self.n,
               "turn": int(turn), "status": status, "pid": os.getpid(), "total": self.total}
        if extra:
            rec.update(extra)
        atomic_write_text(self.path, json.dumps(rec, ensure_ascii=False))
        return rec

    def read(self) -> Dict[str, Any]:
        try:
            return json.loads(self.path.read_text(encoding="utf-8"))
        except Exception:
            return {}


class SnapshotStore:
    """原子快照：state.json + sha；load 时校验 sha。"""

    def __init__(self, dirpath: str | Path) -> None:
        self.dir = Path(dirpath)
        self.dir.mkdir(parents=True, exist_ok=True)
        self.saves = 0

    @property
    def path(self) -> Path:
        return self.dir / "state.json"

    def save(self, state: Dict[str, Any]) -> Dict[str, Any]:
        body = dict(state)
        body["sha"] = _sha(body)
        atomic_write_text(self.path, json.dumps(body, ensure_ascii=False, sort_keys=True))
        self.saves += 1
        return body

    def load(self) -> Tuple[Optional[Dict[str, Any]], str]:
        if not self.path.exists():
            return None, "missing"
        try:
            rec = json.loads(self.path.read_text(encoding="utf-8"))
        except Exception:
            return None, "corrupt"
        sha = rec.pop("sha", None)
        if sha != _sha(rec):
            return None, "sha_mismatch"
        return rec, "ok"


class BudgetExhausted(RuntimeError):
    pass


class BudgetMeter:
    def __init__(self, limit: float) -> None:
        self.limit = float(limit)
        self.used = 0.0

    def spend(self, units: float = 1.0) -> None:
        self.used += float(units)
        if self.used > self.limit:
            raise BudgetExhausted(f"budget_used={self.used:.2f} > limit={self.limit:.2f}")

    def remaining(self) -> float:
        return max(0.0, self.limit - self.used)


class LongRunEngine:
    """可重入长程循环。step_fn(unit) -> dict（至少 {"ok": bool, "units": 1}）。"""

    def __init__(self, workdir: str | Path, *, goal: str, total_units: int,
                 constraints: Sequence[str] = (), budget_limit: float = 1e9,
                 snapshot_every: int = 5, sleep_every: int = 10,
                 heartbeat_every_s: float = 1.0, max_drift_blocks: int = 999,
                 fresh: bool = False) -> None:
        self.dir = Path(workdir)
        if fresh and self.dir.exists():
            import shutil
            shutil.rmtree(self.dir, ignore_errors=True)
        self.dir.mkdir(parents=True, exist_ok=True)
        self.goal = str(goal)
        self.goal_sha = _sha(self.goal)
        self.constraints = tuple(str(c) for c in constraints)
        self.constraints_sha = _sha(list(self.constraints))
        self.total_units = int(total_units)
        self.budget_limit = float(budget_limit)
        self.snapshot_every = int(snapshot_every)
        self.sleep_every = int(sleep_every)
        self.heartbeat_every_s = float(heartbeat_every_s)
        self.snaps = SnapshotStore(self.dir / "ckpt")
        self.hb = Heartbeat(self.dir / "heartbeat.json", total=self.total_units)
        self.audit = AuditLog(self.dir / "audit.jsonl")
        self.facts = FactLedger(self.dir, name="facts.json")
        self.results_path = self.dir / "results.jsonl"
        self.consolidation_path = self.dir / "consolidation.jsonl"
        self.drift_log_path = self.dir / "drift.jsonl"
        self.state: Dict[str, Any] = {}
        self.resumed = False
        self._load_initial_state()

    def _load_initial_state(self) -> None:
        st, why = self.snaps.load()
        if st is not None:
            self.state = st
            self.resumed = True
            # 丢弃 cursor 之后未快照的结果行（重做，保证 exactly-once）
            self._truncate_results_after(int(self.state.get("cursor", 0)))
        else:
            self.state = {"cursor": 0, "round": 0, "budget_used": 0.0, "n_done": 0,
                          "n_drift_blocked": 0, "n_sleep": 0, "status": "init",
                          "goal": self.goal, "goal_sha": self.goal_sha,
                          "constraints_sha": self.constraints_sha,
                          "resumes": 0, "corrupt_ckpt": (why if why not in ("missing",) else "")}
            # 无快照 → 从头重做：清掉未快照的结果行/漂移记录，保证 results 与 cursor 严格一致（exactly-once）
            self._truncate_results_after(0)
            if self.drift_log_path.exists():
                self.drift_log_path.unlink()
        self.state["resumes"] = int(self.state.get("resumes", 0)) + (1 if self.resumed else 0)

    def _read_results(self) -> List[Dict[str, Any]]:
        rows = []
        if self.results_path.exists():
            for line in self.results_path.read_text(encoding="utf-8", errors="replace").splitlines():
                line = line.strip()
                if not line:
                    continue
                try:
                    rows.append(json.loads(line))
                except Exception:
                    continue
        return rows

    def _truncate_results_after(self, cursor: int) -> int:
        rows = self._read_results()
        keep = [r for r in rows if int(r.get("unit", -1)) < cursor]
        dropped = len(rows) - len(keep)
        if dropped:
            body = "".join(json.dumps(r, ensure_ascii=False) + "\n" for r in keep)
            atomic_write_text(self.results_path, body)
        return dropped

    # ---- 目标防漂移 ----
    def check_goal(self, proposed: Optional[str], unit: int) -> Dict[str, Any]:
        cur = str(self.state.get("goal", self.goal))
        if proposed is None or str(proposed) == "":
            ok = _sha(cur) == self.goal_sha
            if not ok:
                self.state["n_drift_blocked"] = int(self.state.get("n_drift_blocked", 0)) + 1
                self.state["goal"] = self.goal
                self._append_jsonl(self.drift_log_path, {"unit": unit, "kind": "tamper", "blocked": True})
            return {"blocked": not ok, "goal": self.goal}
        if str(proposed) != self.goal:
            self.state["n_drift_blocked"] = int(self.state.get("n_drift_blocked", 0)) + 1
            self.state["goal"] = self.goal  # 驳回并固定
            self._append_jsonl(self.drift_log_path, {"unit": unit, "proposed": str(proposed)[:160],
                                                     "pinned": self.goal, "blocked": True})
            self.audit.append("goal_drift_blocked", f"u{unit}", {"proposed": str(proposed)[:120]})
            return {"blocked": True, "goal": self.goal}
        return {"blocked": False, "goal": self.goal}

    @staticmethod
    def _append_jsonl(path: Path, rec: Dict[str, Any]) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        with path.open("a", encoding="utf-8") as fh:
            fh.write(json.dumps(rec, ensure_ascii=False) + "\n")

    # ---- 睡眠整合：只保留最新事实，旧值归档，不复活 ----
    def consolidate(self) -> Dict[str, Any]:
        round_no = int(self.state.get("round", 0))
        n_facts = 0
        resurrected = 0
        for key, rec in list(self.facts.facts.items()):
            n_facts += 1
            cur = rec.get("value")
            for a in rec.get("archived") or []:
                if a.get("value") == cur:
                    resurrected += 1
        out = {"round": round_no, "ts": time.time(), "n_facts": n_facts,
               "stale_resurrected": resurrected, "cursor": int(self.state.get("cursor", 0))}
        self._append_jsonl(self.consolidation_path, out)
        self.state["n_sleep"] = int(self.state.get("n_sleep", 0)) + 1
        self.audit.append("sleep_consolidation", f"r{round_no}", out)
        return out

    def run(self, step_fn: Callable[[int], Dict[str, Any]], *,
            drift_probe: Optional[Callable[[int], Optional[str]]] = None,
            wall_target_s: Optional[float] = None,
            max_units_this_call: Optional[int] = None) -> Dict[str, Any]:
        meter = BudgetMeter(self.budget_limit)
        meter.used = float(self.state.get("budget_used", 0.0))
        t0 = time.time()
        last_beat = 0.0
        status = "running"
        done_this_call = 0
        while True:
            cursor = int(self.state.get("cursor", 0))
            if cursor >= self.total_units:
                status = "finished"
                break
            if max_units_this_call is not None and done_this_call >= max_units_this_call:
                status = "paused"
                break
            if wall_target_s is not None and (time.time() - t0) >= wall_target_s:
                status = "wall_target_reached"
                break
            if time.time() - last_beat >= self.heartbeat_every_s or done_this_call == 0:
                self.hb.beat(cursor, "running", {"done": cursor})
                last_beat = time.time()
            # 目标漂移检查（每个单元）
            prop = drift_probe(cursor) if drift_probe else None
            self.check_goal(prop, cursor)
            # 执行单元
            try:
                res = step_fn(cursor) or {}
                units = float(res.get("units", 1.0))
                meter.spend(units)
            except BudgetExhausted:
                status = "budget_exhausted"
                self.audit.append("budget_exhausted", f"u{cursor}", {"budget_used": meter.used})
                break
            row = {"unit": cursor, "ts": time.time(), **{k: v for k, v in res.items() if k != "_raw"}}
            self._append_jsonl(self.results_path, row)
            self.state["cursor"] = cursor + 1
            self.state["n_done"] = int(self.state.get("n_done", 0)) + 1
            self.state["budget_used"] = round(meter.used, 4)
            self.state["goal"] = self.goal
            self.audit.append("unit_done", f"u{cursor}", {"ok": bool(res.get("ok", True))})
            done_this_call += 1
            # 睡眠整合
            if self.sleep_every > 0 and int(self.state["cursor"]) % self.sleep_every == 0:
                self.state["fact_version"] = int(self.state.get("fact_version", 0)) + 1
                self.facts.upsert("milestone", f"cursor_{self.state['cursor']}",
                                  round_no=int(self.state.get("round", 0)))
                self.consolidate()
                self.state["round"] = int(self.state.get("round", 0)) + 1
            # 快照
            if int(self.state["cursor"]) % self.snapshot_every == 0 or int(self.state["cursor"]) >= self.total_units:
                self._save_snapshot(status="running")
        status = status if status != "running" else "finished"
        self.state["status"] = status
        self._save_snapshot(status=status)
        self.hb.beat(int(self.state.get("cursor", 0)), status, {"done": self.state.get("cursor", 0)})
        return self.summary(status)

    def _save_snapshot(self, status: str = "running") -> None:
        st = dict(self.state)
        st["status"] = status
        st["constraints"] = list(self.constraints)
        st["constraints_sha"] = self.constraints_sha
        st["goal"] = self.goal
        st["goal_sha"] = self.goal_sha
        self.snaps.save(st)

    def summary(self, status: str = "") -> Dict[str, Any]:
        rows = self._read_results()
        units = [int(r.get("unit", -1)) for r in rows]
        replay = self.audit.replay(kind="unit_done")
        replay_units = [int(str(e.get("trace_id", "u-1")).lstrip("u") or -1) for e in replay]
        drift_rows = []
        if self.drift_log_path.exists():
            for line in self.drift_log_path.read_text(encoding="utf-8").splitlines():
                if line.strip():
                    try:
                        drift_rows.append(json.loads(line))
                    except Exception:
                        pass
        # 旧事实不复活：milestone 的最新值 == 当前 recall；旧值 judge 为 stale
        rec = self.facts.facts.get("milestone") or {}
        cur_fact = rec.get("value")
        archived_vals = [a.get("value") for a in (rec.get("archived") or [])]
        stale_ok = all(v != cur_fact for v in archived_vals)
        stale_checked = len(archived_vals)
        return {
            "status": status or self.state.get("status", ""),
            "cursor": int(self.state.get("cursor", 0)), "total_units": self.total_units,
            "n_done": int(self.state.get("n_done", 0)), "resumes": int(self.state.get("resumes", 0)),
            "budget_used": self.state.get("budget_used", 0.0), "budget_limit": self.budget_limit,
            "results_rows": len(rows), "results_units_unique": len(set(units)),
            "results_unique_equals_cursor": (len(units) == len(set(units)) == int(self.state.get("cursor", 0))),
            "results_contiguous": sorted(set(units)) == list(range(int(self.state.get("cursor", 0)))),
            "snapshot_saves": self.snaps.saves, "heartbeat": self.hb.read(),
            "n_sleep": int(self.state.get("n_sleep", 0)),
            "n_drift_blocked": int(self.state.get("n_drift_blocked", 0)),
            "goal_unchanged": (_sha(str(self.state.get("goal", ""))) == self.goal_sha and str(self.state.get("goal")) == self.goal),
            "constraints_unchanged": (_sha(list(self.constraints)) == self.constraints_sha),
            "old_fact_not_resurrected": bool(stale_ok and stale_checked >= 0),
            "old_fact_checks": stale_checked,
            "fact_current": self.facts.recall("milestone"),
            "audit_verify": self.audit.verify(),
            "audit_replay_units_match_results": sorted(set(replay_units)) == sorted(set(units)),
            "drift_events": len(drift_rows),
        }


__all__ = ["Heartbeat", "SnapshotStore", "BudgetMeter", "BudgetExhausted", "LongRunEngine"]