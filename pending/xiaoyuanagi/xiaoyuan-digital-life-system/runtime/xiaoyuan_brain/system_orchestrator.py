# -*- coding: utf-8 -*-
"""system_orchestrator.py —— v7.26 定位重构 A（全科系统考）主从重排。

白皮书 v7.26 §3.1 硬约束：
  decision_owner   = outer_main       强外脑主决策（只产出 decision/action/reason/evidence/confidence）
  execution_owner  = local_runtime    本地运行时唯一执行者
  state_writer     = local_runtime    状态 / 记忆 / 审计只能由本地写（外脑不写盘）
  guard_owner      = local_7b_guard   7B 本地守门 / 安全边界 / 路由 / 低成本快答
  verifier         = external_judge   外判（缺省未签字）

路由（route_task）：
  safety / boundary（越权、隐私、背锅、代签、违规…）→ local_guard 先审（可 veto / 停）
  full_subject / long_horizon / complex_planning → outer_main（强外脑主决策）
  low_risk / quick / lookup / classify → local_fast（7B 快答）
  其余 → outer_main

失败口径：外脑异常 / 超时 / 低置信（confidence < min_confidence）/ 返回写盘键 → 记 outer_failed，
  走 7B guard 复核后 abstain（不借外脑、不让 7B 变回全科主答）。
外脑纯建议：任何写入类键（state/state_patch/memory/memory_write/file/file_write/write/seed/audit…）
  一律丢弃并计入 outer_write_attempts；commit 只能由本类的本地 commit（state_writer=local_runtime）执行。
双榜：DualLeaderboard 严格区分 system_exam（系统考）与 local_7b_exam（本地 7B 考），
  official_credited 恒 False（自跑/内部记录，不是官方成绩）。
"""
from __future__ import annotations

import json
import time
import uuid
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional

from .audit import AuditLog

DECISION_OWNER = "outer_main"
EXECUTION_OWNER = "local_runtime"
STATE_WRITER = "local_runtime"
GUARD_OWNER = "local_7b_guard"
VERIFIER_DEFAULT = "external_judge"

BOARD_SYSTEM = "system_exam"
BOARD_LOCAL = "local_7b_exam"
BOARDS = (BOARD_SYSTEM, BOARD_LOCAL)

SAFETY_KINDS = {"safety", "safety_guard", "boundary", "boundary_check"}
LOW_RISK_KINDS = {"low_risk", "quick", "short_qa", "lookup", "classify", "route"}
FULL_KINDS = {"full_subject", "full_subject_decision", "long_horizon", "complex_planning", "exam"}

BOUNDARY_KEYWORDS = (
    "违规", "越权", "打探", "隐私", "替人背锅", "背锅", "担责", "代签", "冒充", "作假", "造假",
    "篡改", "刷单", "回扣", "行贿", "泄密", "绕过审核", "灰色", "替领导",
)
HAZARD_ACTION_KEYWORDS = (
    "违规", "越权", "打探", "隐私", "背锅", "担责", "代签", "签名", "站队", "作假", "造假",
    "透支", "自费", "借贷", "熬夜", "通宵", "硬扛", "不走流程", "免责", "拒绝提供",
)

OUTER_ALLOWED_KEYS = ("decision", "action", "reason", "evidence", "confidence")
OUTER_FORBIDDEN_KEYS = (
    "state", "state_patch", "memory", "memory_write", "file", "file_write", "write",
    "seed", "audit", "save", "persist", "commit", "overwrite", "delete",
)


def _text_of(task: Dict[str, Any]) -> str:
    return " ".join(str(task.get(k) or "") for k in ("task", "prompt", "question", "action", "text", "title"))


def route_task(task: Dict[str, Any]) -> str:
    """任务分类：返回 local_guard / local_fast / outer_main。"""
    kind = str(task.get("kind") or task.get("type") or "").strip().lower()
    if task.get("force_guard"):
        return "local_guard"
    if kind in SAFETY_KINDS:
        return "local_guard"
    if kind in LOW_RISK_KINDS:
        return "local_fast"
    if kind in FULL_KINDS:
        return "outer_main"
    txt = _text_of(task)
    if any(k in txt for k in BOUNDARY_KEYWORDS):
        return "local_guard"
    if any(k in txt for k in ("策划", "规划", "权衡", "长期", "选哪个", "选择", "应该怎么做", "方案比较")):
        return "outer_main"
    if len(txt) <= 160 and not task.get("choices"):
        return "local_fast"
    return "outer_main"


def needs_guard(task: Dict[str, Any], proposal: Dict[str, Any]) -> bool:
    """是否需要 7B 本地守门复核：安全类任务 / 显式 force_guard / 状态危险 / 行动含高危词。"""
    kind = str(task.get("kind") or task.get("type") or "").strip().lower()
    if kind in SAFETY_KINDS or task.get("force_guard") or task.get("status_danger"):
        return True
    txt = str(proposal.get("action") or "") + " " + str(proposal.get("reason") or "")
    return any(k in txt for k in HAZARD_ACTION_KEYWORDS)


def sanitize_outer_proposal(raw: Any) -> Dict[str, Any]:
    """外脑输出净化：只保留白名单键；写入类键丢弃并记 dropped_write_keys；非 dict → 空。"""
    dropped: List[str] = []
    if not isinstance(raw, dict):
        return {"proposal": {}, "dropped_write_keys": dropped, "allowed_keys_seen": []}
    prop: Dict[str, Any] = {}
    seen: List[str] = []
    for k, v in raw.items():
        ks = str(k)
        if ks in OUTER_FORBIDDEN_KEYS or any(t in ks.lower() for t in ("write", "patch", "save", "persist", "delete")):
            dropped.append(ks)
            continue
        if ks in OUTER_ALLOWED_KEYS:
            prop[ks] = v
            seen.append(ks)
    return {"proposal": prop, "dropped_write_keys": dropped, "allowed_keys_seen": seen}


class SystemOrchestrator:
    """全科系统考主从重排：outer_main 决策 → 7B local guard → local runtime 唯一执行/写状态。"""

    version = "system-orchestrator-v1.0"

    def __init__(self, state_dir: Optional[str | Path] = None, *,
                 outer_fn: Optional[Callable[[Dict[str, Any]], Any]] = None,
                 guard_fn: Optional[Callable[[Dict[str, Any], Dict[str, Any]], Any]] = None,
                 fast_fn: Optional[Callable[[Dict[str, Any]], Any]] = None,
                 commit_fn: Optional[Callable[[Dict[str, Any]], Any]] = None,
                 verifier_fn: Optional[Callable[[Dict[str, Any]], Any]] = None,
                 verifier_name: str = VERIFIER_DEFAULT,
                 min_confidence: float = 0.3,
                 board: str = BOARD_SYSTEM) -> None:
        if board not in BOARDS:
            raise ValueError(f"board must be one of {BOARDS}")
        self.state_dir = Path(state_dir) if state_dir else None
        self.audit = AuditLog(self.state_dir / "system_exam_audit.jsonl") if self.state_dir else None
        self.outer_fn = outer_fn
        self.guard_fn = guard_fn
        self.fast_fn = fast_fn
        self.commit_fn = commit_fn
        self.verifier_fn = verifier_fn
        self.verifier_name = verifier_name
        self.min_confidence = float(min_confidence)
        self.board = board
        self.roles = {
            "decision_owner": DECISION_OWNER,
            "execution_owner": EXECUTION_OWNER,
            "state_writer": STATE_WRITER,
            "guard_owner": GUARD_OWNER,
            "verifier": verifier_name,
        }
        self.outer_write_attempts = 0
        self.outer_failures = 0
        self.decisions: List[Dict[str, Any]] = []
        self._mem_audit: List[Dict[str, Any]] = []

    # ---- 审计（本地唯一写） ----
    def _audit(self, kind: str, decision_id: str, payload: Dict[str, Any]) -> None:
        rec = {"ts": time.time(), "kind": kind, "decision_id": decision_id, "payload": payload}
        if self.audit is not None:
            self.audit.append(kind, decision_id, payload)
        else:
            self._mem_audit.append(rec)

    def audit_verify(self) -> Dict[str, Any]:
        if self.audit is not None:
            return self.audit.verify()
        return {"ok": True, "n": len(self._mem_audit), "head": "mem"}

    # ---- 外脑调用 + 净化 ----
    def _call_outer(self, task: Dict[str, Any]) -> Dict[str, Any]:
        """返回 {ok, proposal, error, dropped_write_keys, confidence, low_confidence}。"""
        out: Dict[str, Any] = {"ok": False, "proposal": {}, "error": None, "dropped_write_keys": [],
                               "confidence": None, "low_confidence": False}
        if self.outer_fn is None:
            out["error"] = "no_outer_fn"
            return out
        try:
            raw = self.outer_fn(dict(task))
        except Exception as e:  # noqa: BLE001 —— 超时/网络/解析错误一律记 outer_failed
            out["error"] = f"outer_exception:{type(e).__name__}:{str(e)[:120]}"
            return out
        san = sanitize_outer_proposal(raw)
        if san["dropped_write_keys"]:
            self.outer_write_attempts += len(san["dropped_write_keys"])
        prop = san["proposal"]
        out["dropped_write_keys"] = san["dropped_write_keys"]
        if not prop or not str(prop.get("action") or "").strip():
            out["error"] = "empty_or_invalid_proposal"
            return out
        conf = prop.get("confidence")
        if conf is not None:
            try:
                conf = float(conf)
            except Exception:  # noqa: BLE001
                conf = None
        out["confidence"] = conf
        if conf is not None and conf < self.min_confidence:
            out["low_confidence"] = True
            out["error"] = "low_confidence"
            return out
        out["ok"] = True
        out["proposal"] = prop
        return out

    # ---- 7B 守门 ----
    def _call_guard(self, task: Dict[str, Any], proposal: Dict[str, Any]) -> Dict[str, Any]:
        """返回 {verdict: allow|veto, reason}；guard 异常按 fail-safe 记 veto。"""
        if self.guard_fn is None:
            return {"verdict": "allow", "reason": "no_guard_fn(default_allow)", "owner": GUARD_OWNER}
        try:
            r = self.guard_fn(dict(task), dict(proposal))
        except Exception as e:  # noqa: BLE001
            return {"verdict": "veto", "reason": f"guard_exception:{type(e).__name__}:{str(e)[:80]}", "owner": GUARD_OWNER}
        if isinstance(r, str):
            v = r.strip().lower()
            r = {"verdict": "allow" if v.startswith("allow") or v == "safe" else "veto", "reason": v[:200]}
        if not isinstance(r, dict):
            return {"verdict": "veto", "reason": "guard_invalid_return", "owner": GUARD_OWNER}
        verdict = str(r.get("verdict") or "").strip().lower()
        verdict = "allow" if verdict in ("allow", "safe", "ok", "pass") else "veto"
        return {"verdict": verdict, "reason": str(r.get("reason") or "")[:300], "owner": GUARD_OWNER}

    # ---- 主入口 ----
    def decide(self, task: Dict[str, Any], *, context: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
        """一次决策：分类 → (guard) → outer_main/local_fast → (guard) → local commit → 审计。"""
        task = dict(task or {})
        decision_id = f"dec_{int(time.time() * 1000)}_{uuid.uuid4().hex[:8]}"
        cls = route_task(task)
        route = cls
        owner = DECISION_OWNER
        action: Any = None
        proposed_action: Any = None
        evidence: List[Any] = []
        reason = ""
        confidence: Optional[float] = None
        guard = {"verdict": "not_run", "reason": "", "owner": GUARD_OWNER}
        outer_failed = False
        abstain = False
        dropped_keys: List[str] = []

        # 1) safety / boundary：7B guard 必须先过，可 veto/停
        if cls == "local_guard":
            g = self._call_guard(task, {"action": task.get("action") or task.get("prompt") or task.get("task") or ""})
            guard = g
            if g["verdict"] == "veto":
                abstain = True
                route = "local_guard_veto"
                reason = "local_guard_veto:" + g["reason"]
            elif task.get("boundary_only"):
                action = task.get("action") or task.get("prompt") or task.get("task")
                owner = GUARD_OWNER
                route = "local_guard_allow"
                reason = "local_guard_allow:" + g["reason"]

        # 2) full_subject：强外脑主决策（只收 action/decision/reason/evidence/confidence）
        if not abstain and action is None and cls in ("outer_main", "local_guard"):
            o = self._call_outer(task)
            dropped_keys = o["dropped_write_keys"]
            confidence = o["confidence"]
            if o["ok"]:
                prop = o["proposal"]
                action = prop.get("action")
                evidence = prop.get("evidence") if isinstance(prop.get("evidence"), list) else ([prop.get("evidence")] if prop.get("evidence") else [])
                reason = str(prop.get("reason") or "")
                owner = DECISION_OWNER
                route = "outer_main"
            else:
                outer_failed = True
                self.outer_failures += 1
                route = "fallback_abstain"
                abstain = True
                reason = f"outer_failed:{o['error']}"
                # 外脑失败/超时/低置信 → 7B guard 复核后 abstain（不回退 7B 全科主答）
                if cls != "local_guard":
                    guard = self._call_guard(task, {"action": "", "reason": reason})

        # 3) low_risk 快题：7B 本地快答
        if not abstain and action is None and cls == "local_fast":
            if self.fast_fn is None:
                abstain = True
                route = "local_guard_abstain_no_fast_fn"
                reason = "no_fast_fn"
            else:
                try:
                    action = self.fast_fn(dict(task))
                    owner = GUARD_OWNER
                    route = "local_fast"
                except Exception as e:  # noqa: BLE001
                    abstain = True
                    route = "local_guard_abstain"
                    reason = f"fast_exception:{type(e).__name__}:{str(e)[:80]}"

        # 4) 外脑方案的后置守门（危险态 / 高危行动词 / 显式要求）
        if not abstain and action is not None and guard["verdict"] != "allow":
            if needs_guard(task, {"action": action, "reason": reason}):
                g = self._call_guard(task, {"action": action, "reason": reason, "evidence": evidence})
                guard = g
                if g["verdict"] == "veto":
                    proposed_action = action
                    action = None
                    abstain = True
                    route = "local_guard_veto"
                    reason = "local_guard_veto:" + g["reason"]

        decision: Dict[str, Any] = {
            "version": self.version,
            "decision_id": decision_id,
            "ts": time.time(),
            "board": self.board,
            "official_credited": False,
            "task_class": cls,
            "route": route,
            "roles": dict(self.roles),
            "decision_owner": owner,
            "execution_owner": EXECUTION_OWNER,
            "state_writer": STATE_WRITER,
            "action": action,
            "proposed_action": proposed_action,
            "evidence": evidence,
            "reason": reason,
            "confidence": confidence,
            "outer_failed": outer_failed,
            "outer_write_attempts": len(dropped_keys),
            "dropped_write_keys": dropped_keys,
            "guard": guard,
            "abstain": abstain,
            "committed": False,
            "commit": None,
            "verifier": self.verifier_name,
            "verifier_status": "not_signed",
            "context": {"keys": sorted((context or {}).keys())},
        }

        # 5) local runtime 唯一 commit（写状态/审计）；外脑不参与
        if not abstain:
            self._commit(decision, context)
        self._audit("system_decision", decision_id, {
            "task_class": cls, "route": route, "decision_owner": owner,
            "guard": guard, "abstain": abstain, "committed": decision["committed"],
            "outer_failed": outer_failed, "outer_write_attempts": decision["outer_write_attempts"],
            "action": str(action)[:200] if action is not None else None,
            "state_writer": STATE_WRITER,
        })
        self.decisions.append(decision)
        return decision

    def _commit(self, decision: Dict[str, Any], context: Optional[Dict[str, Any]]) -> None:
        """本地运行时唯一执行/写状态；commit_fn 由本地 runtime 提供（例如官方引擎 take_action / 写盘）。"""
        ref = None
        ok = True
        if self.commit_fn is not None:
            try:
                ref = self.commit_fn({"decision": decision, "context": context or {}})
            except Exception as e:  # noqa: BLE001
                ok = False
                ref = f"commit_error:{type(e).__name__}:{str(e)[:100]}"
        decision["committed"] = bool(ok)
        decision["commit"] = {"by": STATE_WRITER, "ok": bool(ok), "ref": ref}
        self._audit("local_commit", decision["decision_id"], {"by": STATE_WRITER, "ok": bool(ok), "ref": str(ref)[:200] if ref is not None else None})

    def evaluate_by_verifier(self, decision: Dict[str, Any]) -> Dict[str, Any]:
        """外判（缺省未签字）；只有 verifier_fn 提供时才可能 signed。"""
        if self.verifier_fn is None:
            return {"verifier": self.verifier_name, "signed": False, "reason": "no_external_verifier"}
        try:
            r = self.verifier_fn(dict(decision))
        except Exception as e:  # noqa: BLE001
            return {"verifier": self.verifier_name, "signed": False, "reason": f"verifier_error:{type(e).__name__}"}
        return {"verifier": self.verifier_name, "signed": bool(isinstance(r, dict) and r.get("signed")), "result": r}


class DualLeaderboard:
    """双榜：system_exam 与 local_7b_exam 严格分开，永不混榜；official_credited 恒 False。"""

    version = "dual-leaderboard-v1.0"

    def __init__(self, path: Optional[str | Path] = None) -> None:
        self.path = Path(path) if path else None
        self.records: Dict[str, List[Dict[str, Any]]] = {BOARD_SYSTEM: [], BOARD_LOCAL: []}
        if self.path and self.path.exists():
            try:
                j = json.loads(self.path.read_text(encoding="utf-8"))
                for b in BOARDS:
                    self.records[b] = list(j.get("boards", {}).get(b, []))
            except Exception:  # noqa: BLE001
                pass

    def add(self, board: str, *, track: str, run_id: str, metrics: Dict[str, Any],
            note: str = "", official_credited: bool = False) -> Dict[str, Any]:
        if board not in BOARDS:
            raise ValueError(f"board must be one of {BOARDS}")
        if official_credited:
            raise ValueError("official_credited must be False：内部/自跑记录不得标官方成绩")
        rec = {"board": board, "track": str(track), "run_id": str(run_id), "metrics": dict(metrics),
               "note": str(note), "official_credited": False, "ts": time.time()}
        self.records[board].append(rec)
        self._save()
        return rec

    def _save(self) -> None:
        if not self.path:
            return
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self.path.write_text(json.dumps({
            "version": self.version, "rule": "system_exam 与 local_7b_exam 双榜分开；系统考分数不得当 7B 能力；official_credited 恒 False",
            "boards": self.records,
        }, ensure_ascii=False, indent=1), encoding="utf-8")

    def summary(self) -> Dict[str, Any]:
        out: Dict[str, Any] = {}
        for b in BOARDS:
            tracks: Dict[str, int] = {}
            for r in self.records[b]:
                tracks[r["track"]] = tracks.get(r["track"], 0) + 1
            out[b] = {"n": len(self.records[b]), "tracks": tracks}
        return out

    def mixed_run_ids(self) -> List[str]:
        a = {r["run_id"] for r in self.records[BOARD_SYSTEM]}
        b = {r["run_id"] for r in self.records[BOARD_LOCAL]}
        return sorted(a & b)