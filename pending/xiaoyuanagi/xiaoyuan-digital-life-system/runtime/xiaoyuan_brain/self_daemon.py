# -*- coding: utf-8 -*-
"""self_daemon.py —— 末那识的 CPU 后台进程（数字生命 v1.2 / 更新1）。

边界（先写死）：
  * 只跑 CPU，不加载 7B，不答题、不选 route、不写最终答案；
  * 单实例锁（state/self_daemon.lock）；tick 更新 pressure/load/budget/deadline/
    failure_hypotheses；写 heartbeat.json / daemon_events.jsonl / hashes.jsonl；
  * 7B 只在阈值事件被唤醒（wake_policy），不 24h 生成；
  * SelfState 由本模块与运行时写入；7B/外脑/工具不得直接写。
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import time
from pathlib import Path
from typing import Any, Dict, Optional

from .weishi import SelfState, _atomic_write_text, _now, _stem

DEFAULT_STATE_DIR = Path(__file__).resolve().parents[1] / "state"
HEARTBEAT_FILE = "heartbeat.json"
EVENTS_FILE = "daemon_events.jsonl"
HASHES_FILE = "hashes.jsonl"
LOCK_FILE = "self_daemon.lock"


def _sha256_text(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def _pid_alive(pid: int) -> bool:
    if pid <= 0:
        return False
    try:
        if os.name == "nt":
            import ctypes
            SYNCHRONIZE = 0x00100000
            h = ctypes.windll.kernel32.OpenProcess(SYNCHRONIZE, False, int(pid))
            if not h:
                return False
            ctypes.windll.kernel32.CloseHandle(h)
            return True
        os.kill(pid, 0)
        return True
    except Exception:  # noqa: BLE001
        return False


class SelfDaemon:
    """末那识状态机：恒审（tick）、唤醒判定、检查点、回滚、心跳。"""

    def __init__(self, state_dir: str | Path = DEFAULT_STATE_DIR, *,
                 heartbeat_s: float = 10.0, wake_threshold: float = 0.6,
                 budget: Optional[Dict[str, Any]] = None,
                 lock_path: Optional[str | Path] = None,
                 session_id: str = "default") -> None:
        self.state_dir = Path(state_dir)
        self.heartbeat_s = max(0.01, float(heartbeat_s))
        self.wake_threshold = float(wake_threshold)
        self.session_id = str(session_id or "default")
        self.budget = dict(budget or {})
        self.state_dir.mkdir(parents=True, exist_ok=True)
        for sub in ("self_state", "task_state", "checkpoints"):
            (self.state_dir / sub).mkdir(parents=True, exist_ok=True)
        self._state_path = self.state_dir / "self_state" / f"{_stem(self.session_id)}.json"
        self._heartbeat_path = self.state_dir / HEARTBEAT_FILE
        self._events_path = self.state_dir / EVENTS_FILE
        self._hashes_path = self.state_dir / HASHES_FILE
        if not self._events_path.exists():
            self._events_path.touch()
        if not self._hashes_path.exists():
            self._hashes_path.touch()
        self._lock_path = Path(lock_path) if lock_path else self.state_dir / LOCK_FILE
        self._lock_owned = False
        self._seq = 0
        self._started_at = _now()
        self._last_tick_at = 0.0
        self._ticks = 0
        self._last_wake: Dict[str, Any] = {"wake": False, "reason": "", "kind": ""}
        self._recent_errors: list[str] = []
        self._new_evidence = 0
        self._load_state()

    # ---- 单实例锁 ----
    def acquire_lock(self) -> bool:
        self._lock_path.parent.mkdir(parents=True, exist_ok=True)
        if self._lock_path.exists():
            try:
                old = json.loads(self._lock_path.read_text(encoding="utf-8") or "{}")
                pid = int(old.get("pid") or 0)
            except Exception:  # noqa: BLE001
                pid = 0
            if pid and pid != os.getpid() and _pid_alive(pid):
                return False
            if pid == os.getpid() and self._lock_owned:
                return True
            if pid == os.getpid() and not self._lock_owned:
                # 同进程内的第二个 daemon 实例：视为已被占用（避免测试/调用方重入）
                return False
            try:
                self._lock_path.unlink()
            except FileNotFoundError:
                pass
            except Exception:  # noqa: BLE001
                return False
        try:
            fd = os.open(str(self._lock_path), os.O_CREAT | os.O_EXCL | os.O_WRONLY)
            with os.fdopen(fd, "w", encoding="utf-8") as fh:
                json.dump({"pid": os.getpid(), "ts": _now(), "state_dir": str(self.state_dir)}, fh)
            self._lock_owned = True
            return True
        except FileExistsError:
            return False

    def release_lock(self) -> None:
        if not self._lock_owned:
            return
        try:
            self._lock_path.unlink()
        except FileNotFoundError:
            pass
        self._lock_owned = False

    def __enter__(self) -> "SelfDaemon":
        if not self.acquire_lock():
            raise RuntimeError(f"self_daemon already running for {self.state_dir}")
        return self

    def __exit__(self, *exc: Any) -> None:
        self.release_lock()

    # ---- 状态读写/哈希链 ----
    def _load_state(self) -> SelfState:
        if self._state_path.exists():
            try:
                self.state = SelfState.from_dict(json.loads(self._state_path.read_text(encoding="utf-8")))
                return self.state
            except Exception:  # noqa: BLE001
                pass
        self.state = SelfState(session_id=self.session_id)
        if self.budget:
            self.state.budget = dict(self.budget)
        return self.state

    def _save_state(self) -> None:
        self.state.updated_at = _now()
        self.state.load = round(float(self.state.load), 4)
        self.state.pressure = round(float(self.state.pressure), 4)
        text = json.dumps(self.state.to_dict(), ensure_ascii=False, indent=2)
        _atomic_write_text(self._state_path, text)
        self._append_hash("state", text)

    def _append_hash(self, kind: str, text: str) -> None:
        prev = ""
        if self._hashes_path.exists():
            lines = self._hashes_path.read_text(encoding="utf-8").splitlines()
            if lines:
                try:
                    prev = str(json.loads(lines[-1]).get("sha256") or "")
                except Exception:  # noqa: BLE001
                    prev = ""
        self._seq += 1
        rec = {"seq": self._seq, "ts": _now(), "kind": kind,
               "sha256": _sha256_text(text), "prev": prev}
        self._hashes_path.parent.mkdir(parents=True, exist_ok=True)
        with self._hashes_path.open("a", encoding="utf-8") as fh:
            fh.write(json.dumps(rec, ensure_ascii=False) + "\n")

    def _append_event(self, event: Dict[str, Any]) -> None:
        rec = {"ts": _now(), "event": str(event.get("type") or event.get("kind") or "unknown"),
               "payload": dict(event)}
        with self._events_path.open("a", encoding="utf-8") as fh:
            fh.write(json.dumps(rec, ensure_ascii=False) + "\n")
        self._append_hash("event", json.dumps(rec, ensure_ascii=False, sort_keys=True))

    # ---- 事件 ----
    def on_event(self, event: Dict[str, Any]) -> None:
        """task_start/task_end/external_fail/conflict/seed_written/seed_expired/rollback/budget_low/timer"""
        ev = dict(event or {})
        typ = str(ev.get("type") or ev.get("event") or "unknown")
        self._append_event(ev)
        st = self.state
        if typ == "task_start":
            task_id = str(ev.get("task_id") or "")
            goal = str(ev.get("goal") or ev.get("current_goal") or "").strip()
            if goal and goal != (st.current_goal or st.goal):
                old = st.current_goal or st.goal
                if old:
                    st.parent_goal = old[:500]
                    if not any(str(g.get("goal") if isinstance(g, dict) else g) == old for g in st.goal_stack):
                        st.goal_stack.append({"goal": old, "status": "paused", "ts": _now()})
                        st.goal_stack = st.goal_stack[-8:]
                st.current_goal = goal[:500]
                st.goal = st.current_goal
                if not any(str(g.get("goal") if isinstance(g, dict) else g) == st.current_goal
                           for g in st.goal_stack):
                    st.goal_stack.append({"goal": st.current_goal, "status": "active", "ts": _now()})
                    st.goal_stack = st.goal_stack[-8:]
            if task_id:
                st.checkpoint = dict(st.checkpoint or {}, current_task_id=task_id)
            inc_c = list(dict.fromkeys(str(c)[:200] for c in (ev.get("commitments") or [])))
            if inc_c:
                # 本轮显式声明的承诺移到活跃尾部，确保落在 format_state_text 的 [-3:] 窗口
                st.commitments = [x for x in st.commitments if x not in inc_c] + inc_c
                st.commitments = st.commitments[-12:]
            inc_b = list(dict.fromkeys(str(b)[:200] for b in (ev.get("boundaries") or [])))
            if inc_b:
                # 本轮显式声明的边界移到活跃尾部，确保落在 format_state_text 的 [-4:] 窗口
                st.boundaries = [x for x in st.boundaries if x not in inc_b] + inc_b
                st.boundaries = st.boundaries[-12:]
        elif typ in ("task_end", "external_fail", "fail"):
            task_id = str(ev.get("task_id") or "")
            passed = bool(ev.get("passed", typ == "task_end" and ev.get("winner") == "pass"))
            if not passed:
                err = str(ev.get("error") or ev.get("failure_mode") or "")[:300]
                st.last_failures.append({"task_id": task_id, "error": err, "ts": _now()})
                st.last_failures = st.last_failures[-8:]
                if ev.get("failure_mode"):
                    fm = str(ev["failure_mode"])[:80]
                    if fm not in st.failure_hypotheses:
                        st.failure_hypotheses.append(fm)
                        st.failure_hypotheses = st.failure_hypotheses[-8:]
                self._recent_errors.append(err or "unknown")
                self._recent_errors = self._recent_errors[-8:]
                self._new_evidence += 1
        elif typ == "conflict":
            txt = str(ev.get("content") or ev.get("reason") or "conflict")[:200]
            if txt not in st.failure_hypotheses:
                st.failure_hypotheses.append("冲突:" + txt)
                st.failure_hypotheses = st.failure_hypotheses[-8:]
            self._new_evidence += 1
        elif typ in ("seed_written", "seed_expired", "rollback"):
            self._new_evidence += 1
        elif typ == "budget_low":
            st.pressure = min(1.0, max(st.pressure, 0.8))
        elif typ == "timer":
            pass
        self._recompute()
        self._save_state()

    def _recompute(self) -> None:
        st = self.state
        now = _now()
        n_recent = max(0, len(st.last_failures))
        repeated = 0
        if len(self._recent_errors) >= 2:
            seen: Dict[str, int] = {}
            for e in self._recent_errors:
                seen[e] = seen.get(e, 0) + 1
            repeated = max(seen.values())
        st.load = round(min(1.0, 0.1 * n_recent + 0.04 * len(self._recent_errors)), 4)
        deadline_p = 0.0
        if st.deadline is not None:
            left = float(st.deadline) - now
            if left <= 0:
                deadline_p = 1.0
            elif left < 300:
                deadline_p = 0.5
        budget_p = 0.0
        if st.budget:
            cur = float(st.budget.get("cloud_calls", 0) or 0)
            lim = float(st.budget.get("max_cloud_calls", 0) or 0)
            if lim > 0:
                budget_p = min(1.0, cur / lim)
        fail_p = min(1.0, 0.25 * n_recent + 0.2 * max(0, repeated - 1))
        st.pressure = round(min(1.0, max(st.pressure * 0.8, fail_p, deadline_p, budget_p)), 4)

    # ---- tick / wake ----
    def wake_policy(self) -> Dict[str, Any]:
        st = self.state
        now = _now()
        reason, kind = "", ""
        if len(self._recent_errors) >= 2:
            last2 = self._recent_errors[-2:]
            if last2[0] == last2[1]:
                kind, reason = "conflict", "连续2次同错，建议 ruminate/self_eval"
        if not kind and st.deadline is not None and float(st.deadline) <= now:
            kind, reason = "goal_drift", "deadline 到期"
        if not kind and st.budget:
            lim = float(st.budget.get("max_cloud_calls", 0) or 0)
            cur = float(st.budget.get("cloud_calls", 0) or 0)
            if lim > 0 and cur >= 0.8 * lim:
                kind, reason = "budget", "预算使用超过 80%"
        if not kind and st.pressure >= self.wake_threshold:
            kind, reason = "self_eval", f"pressure {st.pressure:.2f} >= {self.wake_threshold:.2f}"
        if not kind and self._new_evidence <= 0:
            reason = "无新证据"
        wake = bool(kind)
        out = {"wake": wake, "reason": reason or "无事件/无新证据", "kind": kind, "ts": now}
        self._last_wake = out
        return out

    def _verify_daemon_hashes(self) -> Dict[str, Any]:
        if not self._hashes_path.exists():
            return {"ok": True, "n": 0, "reason": "empty"}
        prev = ""
        n = 0
        for line in self._hashes_path.read_text(encoding="utf-8").splitlines():
            if not line.strip():
                continue
            n += 1
            try:
                rec = json.loads(line)
            except Exception:  # noqa: BLE001
                return {"ok": False, "n": n, "reason": "invalid_json"}
            if str(rec.get("prev") or "") != prev:
                return {"ok": False, "n": n, "reason": "prev_mismatch"}
            prev = str(rec.get("sha256") or "")
        return {"ok": True, "n": n, "head": prev}

    def five_heartbeats(self) -> Dict[str, Any]:
        """五颗心跳：状态/记忆/预算/权限/审计；只读 CPU 检查，不加载 7B。"""
        seed_path = self.state_dir / "seed_store.jsonl"
        usage_path = self.state_dir / "seed_usage.jsonl"
        seed_n = len([x for x in seed_path.read_text(encoding="utf-8").splitlines() if x.strip()]) \
            if seed_path.exists() else 0
        usage_n = len([x for x in usage_path.read_text(encoding="utf-8").splitlines() if x.strip()]) \
            if usage_path.exists() else 0
        bud = self.state.budget or {}
        lim = float(bud.get("max_cloud_calls", 0) or 0) if isinstance(bud, dict) else 0.0
        cur = float(bud.get("cloud_calls", 0) or 0) if isinstance(bud, dict) else 0.0
        budget_ok = not (lim > 0 and cur >= lim)
        const = self.verify_constitution()
        audit = self._verify_daemon_hashes()
        return {
            "state": {"ok": True, "state_version": self.state.state_version,
                      "goal_present": bool(self.state.goal),
                      "checkpoint_present": bool(self.state.checkpoint)},
            "memory": {"ok": True, "seed_lines": seed_n, "usage_lines": usage_n,
                       "store_present": seed_path.exists()},
            "budget": {"ok": bool(budget_ok), "cloud_calls": cur, "max_cloud_calls": lim,
                       "pressure": self.state.pressure, "load": self.state.load},
            "permission": {"ok": bool(const.get("ok")), "reason": const.get("reason", ""),
                           "constitution": "config/constitution.json"},
            "audit": {"ok": bool(audit.get("ok")), "n": audit.get("n", 0),
                      "reason": audit.get("reason", "")},
        }

    def tick(self) -> Dict[str, Any]:
        self._ticks += 1
        self._last_tick_at = _now()
        self._recompute()
        wp = self.wake_policy()
        hbs = self.five_heartbeats()
        hb = {"pid": os.getpid(), "ts": _now(), "seq": self._ticks, "heartbeat_s": self.heartbeat_s,
              "uptime_s": round(_now() - self._started_at, 3),
              "state_version": self.state.state_version, "pressure": self.state.pressure,
              "load": self.state.load, "wake": wp,
              "heartbeats": hbs,
              "events": self._count_events(), "state_dir": str(self.state_dir)}
        _atomic_write_text(self._heartbeat_path, json.dumps(hb, ensure_ascii=False, indent=2))
        self._save_state()
        return hb

    def _count_events(self) -> int:
        if not self._events_path.exists():
            return 0
        try:
            return sum(1 for line in self._events_path.read_text(encoding="utf-8").splitlines() if line.strip())
        except Exception:  # noqa: BLE001
            return 0

    # ---- 检查点/回滚 ----
    def checkpoint(self, ref: Optional[Dict[str, Any]] = None, name: str = "") -> Dict[str, Any]:
        self._recompute()
        self._save_state()
        cp_dir = self.state_dir / "checkpoints"
        cp_dir.mkdir(parents=True, exist_ok=True)
        cid = name or f"cp_{int(_now() * 1000)}"
        cp_path = cp_dir / f"{_stem(cid)}.json"
        snapshot = {"ts": _now(), "ref": dict(ref or {}), "state": self.state.to_dict()}
        if (self.state_dir / "seed_store.jsonl").exists():
            snapshot["seed_store_sha"] = _sha256_text(
                (self.state_dir / "seed_store.jsonl").read_text(encoding="utf-8"))
        text = json.dumps(snapshot, ensure_ascii=False, indent=2)
        _atomic_write_text(cp_path, text)
        self._append_hash("checkpoint", text)
        self.state.checkpoint = dict(self.state.checkpoint or {}, last_checkpoint=cp_path.name,
                                     ref=dict(ref or {}), ts=_now())
        self._save_state()
        return {"ok": True, "checkpoint": str(cp_path), "name": cp_path.name, "ts": snapshot["ts"]}

    def rollback(self, checkpoint: Dict[str, Any] | str) -> Dict[str, Any]:
        name = checkpoint.get("name") or checkpoint.get("checkpoint") if isinstance(checkpoint, dict) else str(checkpoint)
        cp_path = Path(str(name))
        if not cp_path.is_absolute():
            cp_path = self.state_dir / "checkpoints" / cp_path.name
        if not cp_path.exists():
            return {"ok": False, "reason": "checkpoint_not_found"}
        try:
            snap = json.loads(cp_path.read_text(encoding="utf-8"))
            st = SelfState.from_dict(snap.get("state") or {})
        except Exception as exc:  # noqa: BLE001
            return {"ok": False, "reason": f"bad_checkpoint:{type(exc).__name__}"}
        self.state = st
        self.state.checkpoint = dict(self.state.checkpoint or {}, rolled_back_to=cp_path.name, ts=_now())
        self._save_state()
        return {"ok": True, "restored_from": cp_path.name, "state_version": self.state.state_version}

    def load_state(self) -> Dict[str, Any]:
        self._load_state()
        return self.state.to_dict()

    def verify_constitution(self) -> Dict[str, Any]:
        """只读宪法副本哈希校验（不做 TPM/数据防篡改夸称）。"""
        cfg = self.state_dir.parent / "config" / "runtime.json"
        con = self.state_dir.parent / "config" / "constitution.json"
        if not cfg.exists() or not con.exists():
            return {"ok": False, "reason": "config_missing"}
        try:
            rt = json.loads(cfg.read_text(encoding="utf-8"))
            want = str(rt.get("constitution_sha256") or "")
            got = hashlib.sha256(con.read_bytes()).hexdigest()
            return {"ok": bool(want and got == want), "expected": want, "actual": got}
        except Exception as exc:  # noqa: BLE001
            return {"ok": False, "reason": f"constitution_error:{type(exc).__name__}"}

    def health(self) -> Dict[str, Any]:
        hb: Dict[str, Any] = {}
        if self._heartbeat_path.exists():
            try:
                hb = json.loads(self._heartbeat_path.read_text(encoding="utf-8"))
            except Exception:  # noqa: BLE001
                hb = {}
        lock_alive = False
        if self._lock_path.exists():
            try:
                lock_alive = _pid_alive(int(json.loads(self._lock_path.read_text(encoding="utf-8")).get("pid") or 0))
            except Exception:  # noqa: BLE001
                lock_alive = False
        return {"ok": True, "pid": os.getpid(), "lock_owned": self._lock_owned, "lock_alive": lock_alive,
                "state_dir": str(self.state_dir), "ticks": self._ticks,
                "heartbeat_age_s": round(_now() - float(hb.get("ts") or 0), 2) if hb else None,
                "state_version": self.state.state_version, "pressure": self.state.pressure,
                "load": self.state.load, "last_wake": self._last_wake,
                "constitution": self.verify_constitution(),
                "heartbeats": self.five_heartbeats(),
                "events": self._count_events(), "checkpoints": len(list((self.state_dir / "checkpoints").glob("*.json")))}

    def run_forever(self, stop_event: Any = None, *, max_ticks: Optional[int] = None,
                    sleep_s: Optional[float] = None) -> Dict[str, Any]:
        if not self._lock_owned and not self.acquire_lock():
            raise RuntimeError(f"self_daemon already running for {self.state_dir}")
        interval = self.heartbeat_s if sleep_s is None else max(0.0, float(sleep_s))
        try:
            while True:
                hb = self.tick()
                if max_ticks is not None and self._ticks >= int(max_ticks):
                    return hb
                if stop_event is not None and getattr(stop_event, "is_set", lambda: False)():
                    return hb
                time.sleep(interval)
        finally:
            self.release_lock()


def main(argv: Optional[list[str]] = None) -> int:
    ap = argparse.ArgumentParser(description="小袁末那识 CPU 守护（不加载 7B）")
    ap.add_argument("--state-dir", default=str(DEFAULT_STATE_DIR))
    ap.add_argument("--heartbeat", type=float, default=10.0)
    ap.add_argument("--wake-threshold", type=float, default=0.6)
    ap.add_argument("--session", default="default")
    ap.add_argument("--once", action="store_true")
    ap.add_argument("--max-ticks", type=int, default=0)
    args = ap.parse_args(argv)
    d = SelfDaemon(args.state_dir, heartbeat_s=args.heartbeat, wake_threshold=args.wake_threshold,
                   session_id=args.session)
    if not d.acquire_lock():
        print(json.dumps({"ok": False, "error": "already_running"}, ensure_ascii=False))
        return 2
    try:
        if args.once:
            print(json.dumps(d.tick(), ensure_ascii=False, indent=2))
            return 0
        mt = args.max_ticks if args.max_ticks > 0 else None
        hb = d.run_forever(max_ticks=mt)
        print(json.dumps(hb, ensure_ascii=False, indent=2))
        return 0
    finally:
        d.release_lock()


if __name__ == "__main__":
    raise SystemExit(main())