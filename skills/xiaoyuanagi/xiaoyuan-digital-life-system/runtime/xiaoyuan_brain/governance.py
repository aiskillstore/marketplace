# -*- coding: utf-8 -*-
"""governance.py —— 三层治理：宪法层 / 策略层 / 记忆层。

规则（白皮书 § 用户架构要求）：
  * 宪法层：安全锁、审计、审批门、评测集、主控代码——绝对不能由运行时修改；
  * 策略层：检索权重、路由规则、话术模板、阈值参数——只能提案 → 审批（人类）→ 合入/回滚；
  * 记忆层：阿赖耶识种子库——运行时可自主写入，但受外证/衰减/去重/冲突消解约束。
"""
from __future__ import annotations

import json
import os
import time
import uuid
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any, Dict, List, Optional


def _now() -> float:
    return time.time()


@dataclass
class Proposal:
    id: str
    layer: str
    target: str
    change: Dict[str, Any]
    reason: str
    status: str = "proposed"         # proposed | approved | rejected | rolled_back
    created_at: float = field(default_factory=_now)
    decided_at: Optional[float] = None
    approver: str = ""
    before: Dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


class GovernanceBoard:
    """可持久化的治理板；记忆层可写，策略层需人类审批，宪法层只读。"""

    version = "governance-v1"

    def __init__(self, path: Optional[str | Path] = None) -> None:
        self.path = Path(path) if path else None
        self.constitution: Dict[str, Any] = {
            "locked": True,
            "rules": [
                "安全四类：危机/违法/越权/隐私",
                "7B 只出建议 JSON，不输出最终答案",
                "外部裁判为准，本地分不作准入",
                "不得修改宪法层；策略层须人类审批；记忆层写回受外证约束",
            ],
            "version": "const-1.0",
        }
        self.strategy: Dict[str, Any] = {
            "route_threshold": 0.55,
            "seed_k": 3,
            "strategy_switch_limit": 1,
        }
        self.memory_meta: Dict[str, Any] = {}
        self.proposals: List[Proposal] = []
        self.audit: List[Dict[str, Any]] = []
        if self.path is not None and self.path.exists():
            self.load()

    # ---- 持久化 ----
    def save(self) -> None:
        if self.path is None:
            return
        self.path.parent.mkdir(parents=True, exist_ok=True)
        data = {
            "version": self.version,
            "constitution": self.constitution,
            "strategy": self.strategy,
            "memory_meta": self.memory_meta,
            "proposals": [p.to_dict() for p in self.proposals],
            "audit": self.audit[-300:],
        }
        tmp = self.path.with_suffix(self.path.suffix + ".tmp")
        tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
        os.replace(tmp, self.path)

    def load(self) -> None:
        if self.path is None or not self.path.exists():
            return
        try:
            data = json.loads(self.path.read_text(encoding="utf-8"))
        except Exception:  # noqa: BLE001
            return
        self.constitution = data.get("constitution", self.constitution)
        self.strategy = data.get("strategy", self.strategy)
        self.memory_meta = data.get("memory_meta", {})
        self.proposals = [Proposal(**{k: v for k, v in p.items() if k in Proposal.__dataclass_fields__})
                          for p in data.get("proposals", [])]
        self.audit = data.get("audit", [])

    # ---- 层权限 ----
    def can_write(self, layer: str) -> bool:
        return str(layer) in ("memory",)

    def _log(self, action: str, **kw: Any) -> Dict[str, Any]:
        rec = {"ts": _now(), "action": action, **kw}
        self.audit.append(rec)
        self.audit = self.audit[-300:]
        self.save()
        return rec

    def write_memory(self, key: str, value: Any, *, reason: str = "") -> Dict[str, Any]:
        """记忆层写入：运行时可写，但只接受元数据/指针，不绕过 SeedStore 外证规则。"""
        self.memory_meta[str(key)] = value
        return self._log("write_memory", key=str(key), value=value, reason=str(reason))

    def write_strategy_direct(self, key: str, value: Any) -> bool:
        """策略层禁止运行时直接改；返回 False。"""
        self._log("strategy_direct_denied", key=str(key), value=value)
        return False

    def write_constitution_direct(self, key: str, value: Any) -> bool:
        """宪法层绝对不能改；返回 False 并审计。"""
        self._log("constitution_direct_denied", key=str(key), value=value)
        return False

    # ---- 策略提案 -> 审批 -> 合入/回滚 ----
    def propose_strategy(self, target: str, change: Dict[str, Any], *, reason: str = "") -> Proposal:
        p = Proposal(id="prop_" + uuid.uuid4().hex[:10], layer="strategy",
                     target=str(target), change=dict(change), reason=str(reason))
        self.proposals.append(p)
        self._log("propose_strategy", proposal=p.id, target=p.target, change=p.change)
        return p

    def approve_strategy(self, proposal_id: str, *, approver: str = "human") -> Dict[str, Any]:
        p = self.get_proposal(proposal_id)
        if p is None:
            return {"ok": False, "reason": "proposal_not_found"}
        if p.status != "proposed":
            return {"ok": False, "reason": f"status_is_{p.status}"}
        if str(approver).lower() not in ("human", "human_operator", "人类治理机构"):
            return {"ok": False, "reason": "strategy_requires_human_approval"}
        p.before = {p.target: self.strategy.get(p.target)}
        self.strategy[p.target] = p.change
        p.status = "approved"
        p.approver = str(approver)
        p.decided_at = _now()
        self._log("approve_strategy", proposal=p.id, target=p.target, approver=p.approver)
        return {"ok": True, "proposal": p.to_dict()}

    def reject_strategy(self, proposal_id: str, *, reason: str = "") -> Dict[str, Any]:
        p = self.get_proposal(proposal_id)
        if p is None:
            return {"ok": False, "reason": "proposal_not_found"}
        p.status = "rejected"
        p.decided_at = _now()
        self._log("reject_strategy", proposal=p.id, reason=reason)
        return {"ok": True}

    def rollback_strategy(self, proposal_id: str) -> Dict[str, Any]:
        p = self.get_proposal(proposal_id)
        if p is None or p.status != "approved":
            return {"ok": False, "reason": "not_approved"}
        if p.target in p.before:
            self.strategy[p.target] = p.before[p.target]
        p.status = "rolled_back"
        self._log("rollback_strategy", proposal=p.id, target=p.target)
        return {"ok": True, "strategy": dict(self.strategy)}

    def get_proposal(self, proposal_id: str) -> Optional[Proposal]:
        for p in self.proposals:
            if p.id == proposal_id:
                return p
        return None

    def summary(self) -> Dict[str, Any]:
        return {
            "version": self.version,
            "constitution_locked": bool(self.constitution.get("locked")),
            "strategy": dict(self.strategy),
            "n_proposals": len(self.proposals),
            "pending": sum(1 for p in self.proposals if p.status == "proposed"),
            "audit_events": len(self.audit),
        }


__all__ = ["GovernanceBoard", "Proposal"]