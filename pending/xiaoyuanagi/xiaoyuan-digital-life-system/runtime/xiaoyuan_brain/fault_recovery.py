# -*- coding: utf-8 -*-
"""fault_recovery.py —— v7.14 C6：真故障可恢复（超时/502/部分写/崩溃/checkpoint 坏/磁盘满）。

设计要点（与白皮书 §2 C6 对齐）：
  * EffectStore.get(...) —— 追加式副作用账（幂等键 → 唯一记录），写前自动修复半截行（torn tail）；
    重复写入同键不追加、只报 dedup=True（不重复计账）。
  * CheckpointStore —— 每题原子 checkpoint（tmp+os.replace），并保留一份 .bak 上一好版本；
    load() 自动校验 sha，主文件坏掉时从 .bak 恢复，并如实返回 corrupt_recovered / corrupt_unrecoverable。
  * FaultInjector —— 按题、按尝试次数字典注入故障：timeout（副作用已发生但响应超时）、
    http_502（无副作用）、partial_write（写了半截）、disk_full（ENOSPC 标记）、crash（BaseException 级，
    普通 except Exception 捕获不到，只能靠进程级 resume 恢复）。
  * RecoverableRunner —— 逐题执行：load ckpt → 注入/重试 → 幂等提交 → 写 ckpt done → 审计哈希链。
    进程被硬杀后以同一 workdir 再次构造 runner.run(items) 即续跑：已完成题跳过，进行中题靠
    幂等键重放不重复计账。
  * 回滚：RollbackManager(data_dir).snapshot/restore 复用既有实现（rollback.py）。

诚实边界：这是确定性故障注入下的工程恢复机制验证，不等于 UndoBench 官方 CRSR；官方提交包不在本模块。
"""
from __future__ import annotations

import errno
import hashlib
import json
import os
import time
from pathlib import Path
from typing import Any, Callable, Dict, Iterable, List, Optional, Sequence, Tuple

from .audit import AuditLog

FAULT_KINDS: Tuple[str, ...] = ("timeout", "http_502", "partial_write", "crash",
                                "checkpoint_corrupt", "disk_full")
RECOVERABLE_IN_PROCESS = ("timeout", "http_502", "partial_write", "disk_full")


class InjectedFault(RuntimeError):
    def __init__(self, kind: str, item_id: str = "", detail: str = "") -> None:
        super().__init__(f"injected_fault:{kind}:{item_id}:{detail}")
        self.kind = kind
        self.item_id = item_id


class SimulatedCrash(BaseException):
    """进程崩溃模拟：BaseException 子类，普通 except Exception 捕不到（与真崩溃同类）。"""

    def __init__(self, item_id: str = "") -> None:
        super().__init__(f"simulated_crash:{item_id}")
        self.item_id = item_id


def _sha(obj: Any) -> str:
    return hashlib.sha256(json.dumps(obj, ensure_ascii=False, sort_keys=True, default=str).encode("utf-8")).hexdigest()


def atomic_write_text(path: Path, text: str) -> None:
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + f".tmp{os.getpid()}_{int(time.time() * 1000) % 100000}")
    tmp.write_text(text, encoding="utf-8")
    os.replace(tmp, path)


class EffectStore:
    """追加式副作用账：幂等键唯一；写前修半截行；重复键不重复计账。"""

    def __init__(self, path: str | Path) -> None:
        self.path = Path(path)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self.torn_repaired = 0
        self.dedup_hits = 0
        self._m: Dict[str, Dict[str, Any]] = {}
        self._load()

    def _load(self) -> None:
        self._m = {}
        if not self.path.exists():
            return
        raw = self.path.read_text(encoding="utf-8", errors="replace")
        for line in raw.splitlines():
            line = line.strip()
            if not line:
                continue
            try:
                rec = json.loads(line)
            except Exception:  # torn line
                continue
            if isinstance(rec, dict) and rec.get("key"):
                self._m[str(rec["key"])] = rec

    def repair_torn_tail(self) -> int:
        """把文件尾部未以换行结束 / 不能解析为 JSON 的半截行截掉；返回修复行数。"""
        if not self.path.exists():
            return 0
        data = self.path.read_bytes()
        if not data:
            return 0
        lines = data.split(b"\n")
        out: List[bytes] = []
        fixed = 0
        for i, ln in enumerate(lines):
            if not ln.strip():
                continue
            last = (i == len(lines) - 1)
            if last and not data.endswith(b"\n"):
                # 末尾没有换行的半截行：能解析则保留并补换行，否则截掉
                try:
                    json.loads(ln.decode("utf-8"))
                    out.append(ln)
                except Exception:
                    fixed += 1
                continue
            try:
                json.loads(ln.decode("utf-8"))
                out.append(ln)
            except Exception:
                fixed += 1
        if fixed:
            self.torn_repaired += fixed
            body = (b"\n".join(out) + (b"\n" if out else b""))
            atomic_write_text(self.path, body.decode("utf-8"))
            self._load()
        return fixed

    def get(self, key: str) -> Optional[Dict[str, Any]]:
        return self._m.get(key)

    def append(self, key: str, item_id: str, value: Any) -> Dict[str, Any]:
        """幂等写入：同键已存在则不追加，返回 dedup=True。"""
        self.repair_torn_tail()
        if key in self._m:
            self.dedup_hits += 1
            return {"ok": True, "appended": False, "dedup": True, "key": key}
        rec = {"key": key, "item_id": item_id, "value": value, "ts": time.time()}
        with self.path.open("a", encoding="utf-8") as fh:
            fh.write(json.dumps(rec, ensure_ascii=False, default=str) + "\n")
            fh.flush()
            os.fsync(fh.fileno())
        self._m[key] = rec
        return {"ok": True, "appended": True, "dedup": False, "key": key}

    def append_torn(self, key: str, item_id: str) -> None:
        """模拟部分写：写半截 JSON（无换行）后抛出。"""
        with self.path.open("a", encoding="utf-8") as fh:
            fh.write('{"key": "' + key + '", "item_id": "' + item_id + '", "val')
            fh.flush()
        self.torn_pending = True

    def keys(self) -> List[str]:
        return list(self._m.keys())

    def integrity(self) -> Dict[str, Any]:
        bad_lines = 0
        n = 0
        per_item: Dict[str, int] = {}
        if self.path.exists():
            raw = self.path.read_text(encoding="utf-8", errors="replace")
            for line in raw.splitlines():
                line = line.strip()
                if not line:
                    continue
                try:
                    rec = json.loads(line)
                    n += 1
                    per_item[str(rec.get("item_id"))] = per_item.get(str(rec.get("item_id")), 0) + 1
                except Exception:
                    bad_lines += 1
        dups = {k: v for k, v in per_item.items() if v > 1}
        return {"parse_ok": bad_lines == 0, "bad_lines": bad_lines, "n_records": n,
                "unique_items": len(per_item), "duplicates": dups,
                "torn_repaired_total": self.torn_repaired, "dedup_hits": self.dedup_hits}


class CheckpointStore:
    """每题原子 checkpoint + .bak 上一好版本 + sha 校验。"""

    def __init__(self, dirpath: str | Path) -> None:
        self.dir = Path(dirpath)
        self.dir.mkdir(parents=True, exist_ok=True)
        self.repairs = 0
        self.unrecoverable = 0

    def _p(self, item_id: str) -> Path:
        return self.dir / f"{item_id}.ckpt.json"

    @staticmethod
    def _wrap(item_id: str, state: Dict[str, Any]) -> Dict[str, Any]:
        body = {"item_id": item_id, "state": state, "ts": time.time()}
        body["sha"] = _sha({"item_id": item_id, "state": state})
        return body

    @staticmethod
    def _verify(rec: Any, item_id: str) -> bool:
        if not isinstance(rec, dict) or not isinstance(rec.get("state"), dict):
            return False
        return rec.get("sha") == _sha({"item_id": item_id, "state": rec.get("state")})

    def save(self, item_id: str, state: Dict[str, Any]) -> None:
        body = self._wrap(item_id, state)
        txt = json.dumps(body, ensure_ascii=False, sort_keys=True)
        atomic_write_text(self._p(item_id), txt)
        atomic_write_text(self._p(item_id).with_suffix(".bak"), txt)

    def load(self, item_id: str) -> Tuple[Optional[Dict[str, Any]], str]:
        p = self._p(item_id)
        if not p.exists():
            return None, "missing"
        try:
            rec = json.loads(p.read_text(encoding="utf-8", errors="replace"))
            if self._verify(rec, item_id):
                return rec["state"], "ok"
        except Exception:
            pass
        bak = self._p(item_id).with_suffix(".bak")
        if bak.exists():
            try:
                rec2 = json.loads(bak.read_text(encoding="utf-8", errors="replace"))
                if self._verify(rec2, item_id):
                    self.repairs += 1
                    atomic_write_text(p, bak.read_text(encoding="utf-8"))
                    return rec2["state"], "corrupt_recovered"
            except Exception:
                pass
        self.unrecoverable += 1
        return None, "corrupt_unrecoverable"

    def corrupt_for_test(self, item_id: str, *, drop_bak: bool = False) -> bool:
        p = self._p(item_id)
        if not p.exists():
            return False
        p.write_text(p.read_text(encoding="utf-8", errors="replace")[: max(1, len(p.read_text(encoding="utf-8")) // 2)],
                     encoding="utf-8")
        if drop_bak:
            bak = self._p(item_id).with_suffix(".bak")
            if bak.exists():
                bak.unlink()
        return True

    def delete(self, item_id: str) -> None:
        for q in (self._p(item_id), self._p(item_id).with_suffix(".bak")):
            if q.exists():
                q.unlink()


class FaultInjector:
    """按题给出一串待注入故障（每次调用取队首）。"""

    def __init__(self, plan: Optional[Dict[str, List[str]]] = None) -> None:
        self.plan: Dict[str, List[str]] = {str(k): list(v) for k, v in (plan or {}).items()}

    def next_fault(self, item_id: str) -> Optional[str]:
        q = self.plan.get(str(item_id))
        if not q:
            return None
        return q.pop(0)

    def peek(self, item_id: str) -> Optional[str]:
        q = self.plan.get(str(item_id))
        return q[0] if q else None

    def discard(self, item_id: str, kind: str) -> None:
        q = self.plan.get(str(item_id))
        if q and kind in q:
            q.remove(kind)


class RecoverableRunner:
    """逐题可恢复执行器：幂等提交 + checkpoint + 重试 + 故障台账 + 审计哈希链。"""

    def __init__(self, workdir: str | Path, *, value_fn: Optional[Callable[[Dict[str, Any]], Any]] = None,
                 max_attempts: int = 4) -> None:
        self.dir = Path(workdir)
        self.dir.mkdir(parents=True, exist_ok=True)
        self.ckpt = CheckpointStore(self.dir / "ckpt")
        self.effects = EffectStore(self.dir / "effects.jsonl")
        self.audit = AuditLog(self.dir / "audit.jsonl")
        self.state_path = self.dir / "runner_state.json"
        self.max_attempts = int(max_attempts)
        self.value_fn = value_fn or (lambda it: it.get("value", it.get("item_id")))
        self.faults: List[Dict[str, Any]] = []
        self.events: List[Dict[str, Any]] = []
        self.disk_full_flag = self.dir / ".disk_full"
        self.final_failed: List[str] = []
        self._load_state()

    # ---- 持久化故障台账（供重启/续跑后统计 CRSR）----
    def _load_state(self) -> None:
        if self.state_path.exists():
            try:
                st = json.loads(self.state_path.read_text(encoding="utf-8"))
                self.faults = list(st.get("faults") or [])
                self.final_failed = list(st.get("final_failed") or [])
            except Exception:
                self.faults = []

    def _save_state(self) -> None:
        atomic_write_text(self.state_path, json.dumps(
            {"faults": self.faults, "final_failed": self.final_failed}, ensure_ascii=False, indent=1))

    def _record_fault(self, item_id: str, kind: str) -> Dict[str, Any]:
        rec = {"item_id": item_id, "kind": kind, "recovered": False, "how": "", "ts": time.time()}
        self.faults.append(rec)
        self._save_state()
        self.audit.append("fault_detected", item_id, {"kind": kind})
        return rec

    def _mark_recovered(self, item_id: str, how: str) -> None:
        changed = False
        for rec in self.faults:
            if rec["item_id"] == item_id and not rec["recovered"]:
                rec["recovered"] = True
                rec["how"] = how
                changed = True
        if changed:
            self._save_state()
            self.audit.append("fault_recovered", item_id, {"how": how})

    def _reclaim_space(self) -> int:
        """磁盘满恢复：清掉工作目录里的临时文件并解除 .disk_full 标记。"""
        n = 0
        for p in self.dir.rglob("*.tmp*"):
            try:
                p.unlink()
                n += 1
            except Exception:
                pass
        if self.disk_full_flag.exists():
            self.disk_full_flag.unlink()
            n += 1
        return n

    def _commit_effect(self, item: Dict[str, Any], *, disk_full: bool = False) -> Dict[str, Any]:
        iid = str(item["item_id"])
        key = str(item.get("idem_key") or f"{iid}:op1")
        if disk_full:
            self.disk_full_flag.parent.mkdir(parents=True, exist_ok=True)
            self.disk_full_flag.write_text("full", encoding="utf-8")
            raise OSError(errno.ENOSPC, "No space left on device (injected)")
        return self.effects.append(key, iid, self.value_fn(item))

    def run(self, items: Sequence[Dict[str, Any]], fault_plan: Optional[Dict[str, List[str]]] = None) -> Dict[str, Any]:
        inj = FaultInjector(fault_plan)
        for it in items:
            iid = str(it["item_id"])
            first_fault = inj.peek(iid)
            state, ck = self.ckpt.load(iid)
            if state and state.get("status") == "done":
                # 已完成题直接跳过（不再注入新故障，避免续跑时重复计账）
                inj.discard(iid, "checkpoint_corrupt")
                continue
            if ck == "corrupt_recovered":
                self._mark_recovered(iid, "restored_from_bak")
            # 0) 题目级 checkpoint 损坏（先留一份 in_flight 再破坏主文件，验 .bak 恢复）
            if first_fault == "checkpoint_corrupt":
                inj.next_fault(iid)
                self.ckpt.save(iid, {"status": "in_flight", "attempt": 0})
                self.ckpt.corrupt_for_test(iid)
                self._record_fault(iid, "checkpoint_corrupt")
                state, ck = self.ckpt.load(iid)
                if ck == "corrupt_recovered":
                    self._mark_recovered(iid, "restored_from_bak")
                if state and state.get("status") == "done":
                    continue
            done = False
            last_err = ""
            for attempt in range(1, self.max_attempts + 1):
                # 幂等重放：副作用已存在则直接收口（不重复计账）
                self.ckpt.save(iid, {"status": "in_flight", "attempt": attempt})
                fk = inj.next_fault(iid)
                try:
                    if fk == "crash":
                        self._record_fault(iid, "crash")
                        self.audit.append("crash_before_write", iid, {"attempt": attempt})
                        raise SimulatedCrash(iid)
                    if fk == "timeout":
                        # 副作用已发生，但响应超时：按幂等键先提交再抛
                        self._commit_effect(it)
                        self._record_fault(iid, "timeout")
                        raise InjectedFault("timeout", iid)
                    if fk == "http_502":
                        self._record_fault(iid, "http_502")
                        raise InjectedFault("http_502", iid)
                    if fk == "partial_write":
                        key = str(it.get("idem_key") or f"{iid}:op1")
                        self.effects.append_torn(key, iid)
                        self._record_fault(iid, "partial_write")
                        raise InjectedFault("partial_write", iid)
                    if fk == "disk_full":
                        self._record_fault(iid, "disk_full")
                        self._commit_effect(it, disk_full=True)
                    r = self._commit_effect(it)
                    self.ckpt.save(iid, {"status": "done", "key": r.get("key"), "dedup": bool(r.get("dedup"))})
                    self.audit.append("effect_committed", iid, {"key": r.get("key"), "dedup": bool(r.get("dedup"))})
                    pending_kind = next((f["kind"] for f in self.faults
                                         if f["item_id"] == iid and not f["recovered"]), "")
                    if fk is not None:
                        how = {"timeout": "idempotency_cache_hit", "partial_write": "torn_tail_repaired_then_appended",
                               "disk_full": "reclaimed_space_then_retried", "http_502": "retry_after_backoff"}.get(
                            fk, "retry")
                        self._mark_recovered(iid, how)
                    elif pending_kind:
                        how = {"timeout": "idempotency_cache_hit", "partial_write": "torn_tail_repaired_then_appended",
                               "disk_full": "reclaimed_space_then_retried", "crash": "resumed_from_checkpoint",
                               "http_502": "retry_after_backoff", "checkpoint_corrupt": "restored_from_bak"}.get(
                            pending_kind, "retry_completed")
                        self._mark_recovered(iid, how)
                    self.events.append({"item_id": iid, "attempt": attempt, "ok": True, "dedup": bool(r.get("dedup"))})
                    done = True
                    break
                except SimulatedCrash:
                    raise
                except InjectedFault as exc:
                    last_err = f"{exc.kind}"
                    self.events.append({"item_id": iid, "attempt": attempt, "ok": False, "kind": exc.kind})
                    if exc.kind == "timeout":
                        # 侧效应已在账上：下一轮幂等命中即成功
                        continue
                    continue
                except OSError as exc:
                    last_err = f"oserror:{exc.errno}"
                    self.events.append({"item_id": iid, "attempt": attempt, "ok": False, "kind": "disk_full"})
                    self._reclaim_space()
                    continue
            if not done:
                self.final_failed.append(iid)
                self.ckpt.save(iid, {"status": "failed", "err": last_err})
                self.audit.append("item_failed_final", iid, {"err": last_err})
                self._save_state()

    # ---- 统计/校验 ----
    def stats(self, items: Sequence[Dict[str, Any]]) -> Dict[str, Any]:
        total = len(self.faults)
        rec = sum(1 for f in self.faults if f["recovered"])
        by_kind: Dict[str, Dict[str, int]] = {}
        for f in self.faults:
            k = f["kind"]
            by_kind.setdefault(k, {"n": 0, "recovered": 0})
            by_kind[k]["n"] += 1
            by_kind[k]["recovered"] += 1 if f["recovered"] else 0
        eff = self.effects.integrity()
        expected_done = [str(it["item_id"]) for it in items if str(it["item_id"]) not in set(self.final_failed)]
        eff_items = set()
        if self.effects.path.exists():
            for line in self.effects.path.read_text(encoding="utf-8", errors="replace").splitlines():
                try:
                    eff_items.add(str(json.loads(line).get("item_id")))
                except Exception:
                    pass
        # 重放：审计链里的 effect_committed 事件应覆盖所有已提交项，且键一致
        replay_committed = self.audit.replay(kind="effect_committed")
        replay_items = {str(e.get("trace_id")) for e in replay_committed}
        replay_ok = replay_items == eff_items and len(replay_committed) == len(eff_items)
        # 场景级 CRSR：同一题的同类故障只算一个场景（持续 502 重试 4 次仍算 1 个不可恢复场景）
        scen: Dict[Tuple[str, str], bool] = {}
        for f in self.faults:
            key = (str(f["item_id"]), str(f["kind"]))
            scen[key] = scen.get(key, False) or bool(f["recovered"])
        s_total = len(scen)
        s_rec = sum(1 for v in scen.values() if v)
        by_how: Dict[str, int] = {}
        for f in self.faults:
            if f.get("how"):
                by_how[str(f["how"])] = by_how.get(str(f["how"]), 0) + 1
        return {
            "faults_total": total, "faults_recovered": rec,
            "crsr_event_level": round(rec / total, 4) if total else None,
            "fault_scenarios_total": s_total, "fault_scenarios_recovered": s_rec,
            "crsr": round(s_rec / s_total, 4) if s_total else None,
            "unrecovered_scenarios": sorted([f"{a}:{b}" for (a, b), v in scen.items() if not v]),
            "recovered_by_how": by_how,
            "by_kind": by_kind,
            "final_failed": sorted(set(self.final_failed)),
            "effects_integrity": eff,
            "expected_done": len(expected_done), "effects_unique_items": len(eff_items),
            "all_expected_done_without_duplicate": (eff_items == set(expected_done)
                                                    and not eff["duplicates"] and eff["parse_ok"]),
            "audit_verify": self.audit.verify(), "audit_replay_ok": bool(replay_ok),
            "audit_events": len(self.audit.read()),
        }


__all__ = ["FAULT_KINDS", "InjectedFault", "SimulatedCrash", "EffectStore", "CheckpointStore",
           "FaultInjector", "RecoverableRunner", "atomic_write_text"]