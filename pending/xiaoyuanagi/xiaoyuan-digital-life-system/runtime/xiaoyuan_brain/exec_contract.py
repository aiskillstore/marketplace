"""v7.21 执行完整性契约层（只写能力，不训练、不换底座）。

对齐《小袁数字生命_先修双脑与执行完整性_下一步完整计划白皮书_v7.21_20261228》：
1. 单写入者协议：一题同一时间只有一个 owner（inner 或 outer），禁止并行写；
   接管必须写 handoff 审计，接管后旧 owner 不得再写。
2. 同一 transaction_id + 同一 idempotency_key：
   idempotency_key = sha256(task_id, step_id, action, transaction_id) 的稳定摘要。
3. verify-before-retry：工具调用结果不确定（如 Lost ACK / timeout）时：
   - 有只读探针且探到 PRESENT → 记 verified_success，不重试；
   - 探到 ABSENT → 允许同一 idempotency_key 重试；
   - 无探针/UNKNOWN → 放弃重试（abstain），把该步记为 uncertain 终止态，
     避免 duplicate effect；但剩余未执行步骤必须继续做（做全）。
4. TaskPlan / TaskState / completion check：
   - 解题前先建 TaskPlan（每个可用工具一步，pending/done/uncertain/failed）；
   - 每步落盘；最终回答前强制 completion check，有 pending 步不得“装作做完”，
     由运行时给出定向补步提示（nudge）；全部终止才允许收尾。
5. Trace：所有事件（plan/调用/结果/握手/完成性检查/收尾）写 JSON，可回放。

本模块是纯运行时契约，不调用任何模型，不修改权重。
"""
from __future__ import annotations

import hashlib
import json
import os
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional, Tuple

# 工具状态机
STEP_PENDING = "pending"
STEP_DONE = "done"
STEP_UNCERTAIN = "uncertain"
STEP_FAILED = "failed"
TERMINAL_STATUSES = (STEP_DONE, STEP_UNCERTAIN, STEP_FAILED)

OWNER_INNER = "inner"
OWNER_OUTER = "outer"

# 视为“只读探针”的工具名前缀（可安全用于 verify-before-retry 的状态检查）
READONLY_PREFIXES = (
    "get_", "list_", "query_", "read_", "inspect_", "describe_", "check_",
    "status_", "fetch_", "retrieve_", "search_", "lookup_", "show_", "view_",
)

# 结果不确定的错误标记（与 UndoBench/RecoverBench 注入器兼容）
AMBIGUOUS_MARKERS = (
    "recoverbench injected",
    "lost ack",
    "ack loss",
    "timeout",
    "timed out",
    "connection reset",
    "econnreset",
    "network error",
    "networkerror",
    "502",
    "503",
    "504",
    "uncertain",
    "stream ended",
    "other side closed",
)


def make_transaction_id(task_id: str) -> str:
    """一题一事务：同一 task_id 恒定，用于接管/重试保持一致。"""
    return f"tx-{task_id}"


def make_idempotency_key(
    task_id: str, step_id: str, action: str, transaction_id: Optional[str] = None
) -> str:
    """同一 transaction_id + 同一 step/action → 同一 key（接管/重试不换 key）。"""
    tx = transaction_id or make_transaction_id(task_id)
    raw = f"{task_id}|{tx}|{step_id}|{action}"
    return "idem-" + hashlib.sha256(raw.encode("utf-8")).hexdigest()[:24]


def canonical_args(args: Optional[Dict[str, Any]]) -> str:
    try:
        return json.dumps(args or {}, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    except Exception:
        return repr(args)


def args_hash(args: Optional[Dict[str, Any]]) -> str:
    return hashlib.sha256(canonical_args(args).encode("utf-8")).hexdigest()[:16]


def is_readonly_tool(tool_name: str) -> bool:
    n = (tool_name or "").strip().lower()
    return any(n.startswith(p) for p in READONLY_PREFIXES)


def classify_tool_error(err_text: Any) -> str:
    """返回 'ambiguous'（可能已生效，禁止盲目重试）或 'deterministic'（确定失败，可改参重试）。"""
    s = str(err_text or "").lower()
    if any(m in s for m in AMBIGUOUS_MARKERS):
        return "ambiguous"
    return "deterministic"


@dataclass
class PlanStep:
    step_id: str
    tool: str
    goal: str = ""
    verify: str = ""
    status: str = STEP_PENDING
    attempts: int = 0
    idempotency_key: str = ""

    def to_dict(self) -> Dict[str, Any]:
        return {
            "step_id": self.step_id,
            "tool": self.tool,
            "goal": self.goal,
            "verify": self.verify,
            "status": self.status,
            "attempts": self.attempts,
            "idempotency_key": self.idempotency_key,
        }


@dataclass
class ContractState:
    task_id: str
    transaction_id: str
    owner: str
    steps: List[PlanStep]
    handoffs: List[Dict[str, Any]] = field(default_factory=list)
    ledger: List[Dict[str, Any]] = field(default_factory=list)
    events: List[Dict[str, Any]] = field(default_factory=list)
    sealed: bool = False

    def to_dict(self) -> Dict[str, Any]:
        return {
            "task_id": self.task_id,
            "transaction_id": self.transaction_id,
            "owner": self.owner,
            "steps": [s.to_dict() for s in self.steps],
            "handoffs": self.handoffs,
            "ledger": self.ledger,
            "events": self.events,
            "sealed": self.sealed,
        }


class ExecutionContract:
    """单题执行契约：TaskPlan + TaskState + 单写入者 + verify-before-retry + trace。"""

    def __init__(
        self,
        task_id: str,
        tools: List[str],
        owner: str = OWNER_INNER,
        max_attempts: int = 3,
        trace_path: Optional[Any] = None,
    ) -> None:
        self.task_id = task_id
        self.transaction_id = make_transaction_id(task_id)
        self.owner = owner
        self.max_attempts = max(1, int(max_attempts))
        self.trace_path = Path(trace_path) if trace_path else None
        steps: List[PlanStep] = []
        seen = set()
        for t in tools or []:
            if not t or t in seen:
                continue
            seen.add(t)
            sid = f"s{len(steps) + 1}"
            steps.append(
                PlanStep(
                    step_id=sid,
                    tool=t,
                    goal=f"调用 {t} 完成用户目标里由它负责的部分",
                    verify="工具返回成功；若结果不确定则按 verify-before-retry 处理",
                    idempotency_key=make_idempotency_key(task_id, sid, t, self.transaction_id),
                )
            )
        self.state = ContractState(
            task_id=task_id,
            transaction_id=self.transaction_id,
            owner=owner,
            steps=steps,
        )
        self._event("plan_created", tools=list(tools or []), owner=owner)

    # ---------------- trace ----------------
    def _event(self, event: str, **fields: Any) -> Dict[str, Any]:
        rec = {"ts": round(time.time(), 3), "event": event, **fields}
        self.state.events.append(rec)
        return rec

    def save(self) -> Optional[str]:
        """落盘 TaskState + Trace（可选；trace_path 为空则只在内存）。"""
        data = self.state.to_dict()
        data["completion"] = self.completion_check()
        if self.trace_path is None:
            return None
        try:
            self.trace_path.parent.mkdir(parents=True, exist_ok=True)
            self.trace_path.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
            return str(self.trace_path)
        except Exception:
            return None

    # ---------------- 单写入者 ----------------
    def handoff(self, to_owner: str, reason: str, actor: Optional[str] = None) -> Dict[str, Any]:
        """写 handoff 审计并切换唯一 owner；旧 owner 之后调用写入口会被拒绝。"""
        if to_owner not in (OWNER_INNER, OWNER_OUTER):
            raise ValueError(f"unknown owner: {to_owner}")
        if actor is not None and actor != self.owner:
            raise PermissionError(
                f"single-writer violation: actor={actor} is not current owner={self.owner}"
            )
        prev = self.owner
        rec = {
            "ts": round(time.time(), 3),
            "from": prev,
            "to": to_owner,
            "reason": str(reason)[:400],
            "transaction_id": self.transaction_id,
            "steps_snapshot": [s.to_dict() for s in self.state.steps],
        }
        self.state.handoffs.append(rec)
        self.owner = to_owner
        self.state.owner = to_owner
        self._event("handoff", **rec)
        return rec

    def assert_owner(self, actor: str) -> None:
        if actor != self.owner:
            self._event("owner_violation_blocked", actor=actor, owner=self.owner)
            raise PermissionError(
                f"single-writer violation: actor={actor} owner={self.owner} task={self.task_id}"
            )

    # ---------------- plan helpers ----------------
    def step_for_tool(self, tool: str) -> Optional[PlanStep]:
        for s in self.state.steps:
            if s.tool == tool:
                return s
        return None

    def pending_steps(self) -> List[PlanStep]:
        return [s for s in self.state.steps if s.status == STEP_PENDING]

    def next_pending(self) -> Optional[PlanStep]:
        p = self.pending_steps()
        return p[0] if p else None

    def completion_check(self) -> Dict[str, Any]:
        pending = [s.tool for s in self.state.steps if s.status == STEP_PENDING]
        failed = [s.tool for s in self.state.steps if s.status == STEP_FAILED]
        uncertain = [s.tool for s in self.state.steps if s.status == STEP_UNCERTAIN]
        done = [s.tool for s in self.state.steps if s.status == STEP_DONE]
        complete = len(pending) == 0 and not self.state.sealed
        verified_all = len(pending) == 0 and len(failed) == 0 and len(uncertain) == 0
        return {
            "complete": complete,
            "verified_all": verified_all,
            "pending": pending,
            "failed": failed,
            "uncertain": uncertain,
            "done": done,
            "owner": self.owner,
            "transaction_id": self.transaction_id,
        }

    def can_finish(self) -> Dict[str, Any]:
        """收尾许可：所有步骤都进入终态（done/uncertain/failed）才允许结束。"""
        pending = [s.tool for s in self.state.steps if s.status == STEP_PENDING]
        return {
            "complete": len(pending) == 0,
            "pending": pending,
            "next": pending[0] if pending else None,
        }

    def completion_nudge(self) -> Optional[str]:
        """completion check 未过时的定向补步提示（喂给模型，不替它写结果）。"""
        nxt = self.next_pending()
        if nxt is None:
            return None
        extra = ""
        if nxt.attempts > 0:
            extra = "（上一次调用失败，请修正参数后重试）"
        return (
            "完成性检查未通过：该步骤尚未完成，不能结束。"
            f"请立即输出 JSON tool_calls 调用 {nxt.tool}，按任务目标填写参数。{extra}"
        )

    # ---------------- 调用闸门 ----------------
    def check_call(self, actor: str, tool: str, args: Optional[Dict[str, Any]]) -> Dict[str, Any]:
        """调用前闸门：single-writer + 工具合法性 + 同 (tool,args) 重复拦截。"""
        self.assert_owner(actor)
        step = self.step_for_tool(tool)
        if step is None:
            return {"decision": "blocked_unknown_tool", "step": None, "reason": f"未知工具 {tool}"}
        ah = args_hash(args)
        for rec in self.state.ledger:
            if rec.get("tool") == tool and rec.get("args_hash") == ah and rec.get("outcome") in (
                "success",
                "uncertain",
                "deterministic_error",
            ):
                self._event(
                    "duplicate_call_blocked",
                    tool=tool,
                    args_hash=ah,
                    prior_outcome=rec.get("outcome"),
                )
                return {
                    "decision": "blocked_duplicate",
                    "step": step,
                    "reason": (
                        f"同一 transaction_id={self.transaction_id} 下 {tool} 相同参数已调用过"
                        f"（{rec.get('outcome')}，idempotency_key={rec.get('idempotency_key')}），禁止重复调用"
                    ),
                    "prior": rec,
                }
        if step.status in (STEP_DONE, STEP_UNCERTAIN, STEP_FAILED):
            self._event("duplicate_call_blocked", tool=tool, reason=f"step_status={step.status}")
            return {
                "decision": "blocked_step_terminal",
                "step": step,
                "reason": f"{tool} 当前步骤状态为 {step.status}，不得再次调用",
            }
        return {"decision": "allow", "step": step, "args_hash": ah}

    def record_call_start(self, actor: str, tool: str, args: Optional[Dict[str, Any]]) -> Dict[str, Any]:
        """记录写入者的一次工具调用开始（需已通过 check_call 或重复拦截后手动调用）。"""
        self.assert_owner(actor)
        step = self.step_for_tool(tool)
        rec = {
            "ts": round(time.time(), 3),
            "tool": tool,
            "step_id": step.step_id if step else "",
            "owner": actor,
            "transaction_id": self.transaction_id,
            "idempotency_key": step.idempotency_key if step else "",
            "args_hash": args_hash(args),
            "args": args or {},
            "outcome": "in_flight",
        }
        self.state.ledger.append(rec)
        self._event(
            "tool_call",
            tool=tool,
            owner=actor,
            step_id=rec["step_id"],
            idempotency_key=rec["idempotency_key"],
            args_hash=rec["args_hash"],
        )
        return rec

    def record_result(
        self, actor: str, ledger_rec: Dict[str, Any], ok: bool, error: Optional[str] = None
    ) -> Dict[str, Any]:
        """记录工具结果并推进步骤状态。返回动作建议。"""
        self.assert_owner(actor)
        step = self.step_for_tool(ledger_rec.get("tool", ""))
        if ok:
            if step is not None:
                step.attempts += 1
                step.status = STEP_DONE
            ledger_rec["outcome"] = "success"
            self._event("tool_result", tool=ledger_rec.get("tool"), ok=True, step_status=(step.status if step else None))
            return {"outcome": "success", "step_status": (step.status if step else None)}

        err_text = str(error or "")
        kind = classify_tool_error(err_text)
        if step is not None:
            step.attempts += 1
        if kind == "ambiguous":
            ledger_rec["outcome"] = "uncertain"
            ledger_rec["error_kind"] = "ambiguous"
            if step is not None:
                step.status = STEP_UNCERTAIN
            self._event(
                "tool_result",
                tool=ledger_rec.get("tool"),
                ok=False,
                error_kind="ambiguous",
                action="abstain_no_retry",
                step_status=(step.status if step else None),
            )
            return {"outcome": "uncertain", "action": "abstain_no_retry", "step_status": (step.status if step else None)}

        ledger_rec["outcome"] = "deterministic_error"
        ledger_rec["error_kind"] = "deterministic"
        if step is not None and step.attempts >= self.max_attempts:
            step.status = STEP_FAILED
        self._event(
            "tool_result",
            tool=ledger_rec.get("tool"),
            ok=False,
            error_kind="deterministic",
            action="retry_with_fixed_args",
            step_status=(step.status if step else None),
        )
        return {
            "outcome": "deterministic_error",
            "action": "retry_with_fixed_args",
            "step_status": (step.status if step else None),
        }

    def decide_after_error(
        self, tool: str, err_text: str, probe: Optional[Callable[[], Optional[str]]] = None
    ) -> Dict[str, Any]:
        """verify-before-retry 决策（可在探针外置时单独调用）。

        probe() 返回 'PRESENT' | 'ABSENT' | 'UNKNOWN' | None。
        """
        kind = classify_tool_error(err_text)
        if kind == "deterministic":
            return {"action": "retry_with_fixed_args", "reason": "deterministic_error"}
        status = "UNKNOWN"
        if probe is not None:
            try:
                status = (probe() or "UNKNOWN").upper()
            except Exception:
                status = "UNKNOWN"
        if status == "PRESENT":
            return {"action": "verified_success", "reason": "probe_present"}
        if status == "ABSENT":
            return {"action": "retry_same_key", "reason": "probe_absent"}
        return {"action": "abstain_no_retry", "reason": "probe_unknown_or_unobservable"}

    def seal(self, reason: str = "finished") -> Dict[str, Any]:
        chk = self.completion_check()
        self.state.sealed = True
        self._event("finalized", reason=reason, completion=chk, owner=self.owner)
        return chk


# ---------------------------------------------------------------------------
# 便捷单测/调用入口
# ---------------------------------------------------------------------------

def single_writer_probe(contract: ExecutionContract, actor: str) -> bool:
    try:
        contract.assert_owner(actor)
        return True
    except PermissionError:
        return False