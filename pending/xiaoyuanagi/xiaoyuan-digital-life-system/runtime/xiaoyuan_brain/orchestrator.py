# -*- coding: utf-8 -*-
"""orchestrator.py —— 统一数字生命运行时入口（一个主体 / 一套状态 / 一条 trace）。

只编排既有模块，不新增第二套 runtime / memory：
  SelfDaemon（CPU 末那状态机）
  + DualBrainRuntime（7B/外脑/工具/Verifier/trace/种子）
  + WorkingMemory（RAM 工作缓冲）
  + ExternalJudge（外部裁判）
  + AuditLog（黑匣子哈希链）
  + RollbackManager（快照/恢复/负增益旁路）
  + 五颗 CPU 心跳
"""
from __future__ import annotations

import json
import time
import uuid
from pathlib import Path
from typing import Any, Callable, Dict, Optional

from .audit import AuditLog
from .cerebrum_tool import CerebrumTool
from .dual_brain import DualBrainRuntime
from .external_judge import ExternalJudge
from .integrated_brain import IntegratedBrain
from .memory_buffer import WorkingMemory
from .rollback import NegativeGainGate, RollbackManager
from .self_daemon import SelfDaemon
from .tools import LocalCodeSandbox, SearchBackend
from .weishi import _atomic_write_text, _stem


class DigitalLifeRuntime:
    """整机数字生命运行态：step(event) 把输入→状态→判断→行动→外判→种子→审计串起来。"""

    version = "digital-life-runtime-v1.0"

    def __init__(self, state_dir: str | Path, brain: IntegratedBrain, *,
                 session_id: str = "default",
                 cerebrum_tool: Optional[CerebrumTool] = None,
                 search_tool: Optional[SearchBackend] = None,
                 code_sandbox: Optional[LocalCodeSandbox] = None,
                 verifier_fn=None, heartbeat_s: float = 10.0,
                 memory_capacity: int = 8) -> None:
        self.state_dir = Path(state_dir)
        self.state_dir.mkdir(parents=True, exist_ok=True)
        self.session_id = str(session_id or "default")
        self.brain = brain
        self.daemon = SelfDaemon(self.state_dir, heartbeat_s=heartbeat_s,
                                 session_id=self.session_id)
        self.runtime = DualBrainRuntime(
            self.state_dir, brain, cerebrum_tool=cerebrum_tool,
            search_tool=search_tool, code_sandbox=code_sandbox,
            session_id=self.session_id)
        self.audit = AuditLog(self.state_dir / "audit.jsonl")
        self.rollback = RollbackManager(self.state_dir, audit=self.audit)
        self.memory = WorkingMemory(capacity=memory_capacity)
        self.judge = ExternalJudge(verifier_fn)
        self.negative_gain = NegativeGainGate(audit=self.audit)
        self._started = False

    # ---- 生命周期 ----
    def start(self) -> Dict[str, Any]:
        if self._started:
            return {"ok": True, "already_started": True}
        if not self.daemon.acquire_lock():
            raise RuntimeError(f"state_dir already has a running daemon: {self.state_dir}")
        self._started = True
        self.daemon.load_state()
        self.audit.append("session_start", "", {"session_id": self.session_id,
                                                "version": self.version,
                                                "pid": self.daemon.health().get("pid")})
        self.daemon.on_event({"type": "timer", "reason": "session_start"})
        self.daemon.tick()
        return {"ok": True, "heartbeat": self.daemon.health()}

    def stop(self) -> Dict[str, Any]:
        if not self._started:
            return {"ok": True, "already_stopped": True}
        self.daemon.load_state()
        cp = self.daemon.checkpoint({"reason": "session_stop", "session_id": self.session_id},
                                    name=f"stop_{_stem(self.session_id)}_{int(time.time())}")
        self.audit.append("session_stop", "", {"session_id": self.session_id,
                                               "checkpoint": cp.get("name")})
        self.memory.clear()
        self.daemon.release_lock()
        self._started = False
        return {"ok": True, "checkpoint": cp, "audit": self.audit.verify()}

    def __enter__(self) -> "DigitalLifeRuntime":
        self.start()
        return self

    def __exit__(self, exc_type, exc, tb) -> None:
        self.stop()

    # ---- 路由/执行一致性 ----
    @staticmethod
    def route_exec_consistent(trace: Dict[str, Any]) -> Dict[str, Any]:
        route = str(trace.get("route") or "")
        gate = trace.get("safety_gate") or {}
        if gate.get("halt"):
            return {"consistent": True, "route": route, "reason": "safety_halt_skipped"}
        ex = trace.get("exec") or {}
        tool = str(ex.get("tool") or "none")
        cp = trace.get("cloud_packet") or {}
        cloud_called = bool(int(cp.get("cloud_calls") or 0) >= 1) or bool(
            cp.get("candidate_count") or cp.get("request_sha256") or cp.get("error"))
        if route == "cloud":
            ok = cloud_called
        elif route == "code_sandbox":
            ok = tool in ("run_code", "local_repair")
        elif route == "search":
            ok = tool == "search"
        elif route == "no_tool":
            ok = tool == "none" and not cloud_called
        else:
            ok = False
        return {"consistent": bool(ok), "route": route, "tool": tool,
                "cloud_called": cloud_called, "reason": "" if ok else "route_exec_mismatch"}

    # ---- 单步任务 ----
    def step(self, event: Dict[str, Any], *, verifier_fn=None, tool_fn=None,
             max_rounds: int = 2,
             on_delta: Optional[Callable[[str], Any]] = None,
             seed_mode: Optional[str] = None) -> Dict[str, Any]:
        if not self._started:
            self.start()
        ev = dict(event or {})
        task = dict(ev.get("task") or ev)
        typ = str(ev.get("type") or "task")
        task_id = str(task.get("task_id") or f"task_{uuid.uuid4().hex[:10]}")
        if typ in ("task_start", "timer", "heartbeat"):
            self.daemon.on_event(ev)
            return {"ok": True, "event": typ, "heartbeat": self.daemon.health()}
        if not task.get("prompt"):
            return {"ok": False, "error": "missing_prompt"}

        goal = str(task.get("goal") or ev.get("goal") or "")
        commitments = task.get("commitments") or ev.get("commitments") or []
        boundaries = task.get("boundaries") or ev.get("boundaries") or []
        self.daemon.on_event({"type": "task_start", "task_id": task_id, "goal": goal,
                              "commitments": commitments, "boundaries": boundaries})
        self.daemon.load_state()
        # 连续目标：不把每个任务 prompt 误当新目标；显式 event.goal 才改目标。
        if self.daemon.state.goal:
            task["goal"] = self.daemon.state.goal
        if self.daemon.state.commitments:
            task["commitments"] = list(self.daemon.state.commitments)
        if self.daemon.state.boundaries:
            task["boundaries"] = list(self.daemon.state.boundaries)
        # RAM 工作缓冲：只放当前任务摘要，用完即散；不替代 SeedStore
        self.memory.add("goal", str(self.daemon.state.goal or task.get("goal") or ""),
                        priority=0.9, meta={"task_id": task_id})
        self.memory.add("task", str(task.get("prompt") or ""), priority=0.8,
                        meta={"task_id": task_id})
        base_ctx = str(task.get("context") or "")
        task["context"] = (base_ctx + "\n" if base_ctx else "") + "RAM工作缓冲：" + self.memory.digest(4)
        rb = self.rollback.snapshot(name=f"pre_{_stem(task_id)}_{int(time.time() * 1000)}")
        self.audit.append("task_start", "", {"task_id": task_id, "family": task.get("family"),
                                             "prompt_sha256": __import__("hashlib").sha256(
                                                 str(task.get("prompt") or "").encode("utf-8")).hexdigest(),
                                             "snapshot": rb.get("name")})
        vfn = verifier_fn if verifier_fn is not None else self.judge
        loop_kwargs: Dict[str, Any] = {
            "max_rounds": max_rounds, "verifier_fn": vfn,
            "tool_fn": tool_fn, "session_id": self.session_id,
        }
        if on_delta is not None:
            loop_kwargs["act_stream_cb"] = on_delta
        if seed_mode is not None:
            loop_kwargs["seed_mode"] = seed_mode  # v6.1：默认 none，受熏 A/B 显式 full
        res = self.runtime.run_loop(task, **loop_kwargs)
        tr = res.get("trace") or {}
        route_exec = self.route_exec_consistent(tr)
        verdict = tr.get("verdict") or {}
        external = bool(verdict.get("external"))
        passed = bool(res.get("passed"))
        winner = str(verdict.get("winner") or ("pass" if passed else "none"))
        if external and not passed:
            self.daemon.on_event({"type": "external_fail", "task_id": task_id,
                                  "passed": False, "error": str(verdict.get("error") or "")[:300],
                                  "failure_mode": str((tr.get("decision") or {}).get("failure_mode") or "")})
        else:
            self.daemon.on_event({"type": "task_end", "task_id": task_id, "passed": bool(passed),
                                  "winner": winner})
        for sid in (tr.get("seeds_written") or []):
            self.daemon.on_event({"type": "seed_written", "task_id": task_id, "seed_id": sid})
        # 运行时已把最新 SelfState 写盘；daemon 先重读再 tick，避免旧内存覆盖
        self.daemon.load_state()
        hb = self.daemon.tick()
        cp = self.daemon.checkpoint({"task_id": task_id, "trace_id": tr.get("trace_id"),
                                     "route": tr.get("route"), "goal": self.daemon.state.goal},
                                    name=f"task_{_stem(task_id)}_{int(time.time() * 1000)}")
        self.memory.add("result", f"{tr.get('route')}|{tr.get('answer_source')}|pass={passed}",
                        priority=0.5, meta={"trace_id": tr.get("trace_id")})
        audit_rec = self.audit.append("task_result", str(tr.get("trace_id") or ""), {
            "task_id": task_id, "passed": passed, "external": external, "winner": winner,
            "route": tr.get("route"), "answer_source": tr.get("answer_source"),
            "route_exec": route_exec, "seeds_written": tr.get("seeds_written") or [],
            "rollback": bool(tr.get("rollback")), "best_effort": bool(res.get("best_effort")),
            "snapshot": rb.get("name"), "checkpoint": cp.get("name"),
        })
        return {"ok": True, "task_id": task_id, "passed": passed, "rounds": res.get("rounds"),
                "trace": tr, "route_exec": route_exec, "heartbeat": hb,
                "checkpoint": cp, "snapshot": rb, "audit_seq": audit_rec.get("seq"),
                "best_effort": bool(res.get("best_effort"))}

    def step_batch(self, events: list[Dict[str, Any]], **kw) -> list[Dict[str, Any]]:
        return [self.step(e, **kw) for e in events]

    def health(self) -> Dict[str, Any]:
        h = self.daemon.health()
        h["audit"] = self.audit.verify()
        h["memory_items"] = len(self.memory)
        h["started"] = self._started
        return h