# -*- coding: utf-8 -*-
"""skill_pack.py —— v7.18 Skill 包（CCF openJiuwen 方向）：把被验证过的策略提升为可版本化 Skill。

Skill 包字段（白皮书 v7.18 §1.4）：
  trigger（何时用）/ policy（怎么做）/ tools（用什么）/ verification（怎么验）/
  rollback（错了怎么退）/ version。

边界（诚实标注）：
  * Skill 是“硬规则/策略包”，来自被验证过的种子；不是权重受熏；
  * 生命周期只做版本管理（promote / rollback / bypass），不宣称 CCF 成绩。
"""
from __future__ import annotations

import json
import time
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any, Dict, List, Optional


@dataclass
class SkillPack:
    skill_id: str
    trigger: str
    policy: str
    tools: List[str] = field(default_factory=list)
    verification: str = ""
    rollback: str = ""
    version: int = 1
    status: str = "active"          # active | superseded | rolled_back | bypassed
    source_seed: str = ""
    created_at: float = field(default_factory=time.time)
    history: List[Dict[str, Any]] = field(default_factory=list)

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


class SkillStore:
    """Skill 版本库：trigger → 多版本；active 取最新 active 版本。"""

    def __init__(self) -> None:
        self.versions: Dict[str, List[SkillPack]] = {}
        self.events: List[Dict[str, Any]] = []

    # ---------- 生命周期 ----------
    def promote(self, skill_id: str, *, trigger: str, policy: str, tools: Optional[List[str]] = None,
                verification: str = "", rollback: str = "", source_seed: str = "",
                round_no: int = 0) -> SkillPack:
        """从被验证过的种子提升为 Skill（新版本；旧 active 版本 → superseded）。"""
        vs = self.versions.setdefault(skill_id, [])
        for s in vs:
            if s.status == "active":
                s.status = "superseded"
        sp = SkillPack(skill_id=skill_id, trigger=trigger, policy=policy,
                       tools=list(tools or []), verification=verification, rollback=rollback,
                       version=len(vs) + 1, status="active", source_seed=source_seed)
        sp.history.append({"event": "promote", "round": round_no, "version": sp.version})
        vs.append(sp)
        self.events.append({"event": "promote", "round": round_no, "skill_id": skill_id,
                            "version": sp.version})
        return sp

    def active(self, skill_id: str) -> Optional[SkillPack]:
        for s in reversed(self.versions.get(skill_id, [])):
            if s.status == "active":
                return s
        return None

    def rollback(self, skill_id: str, *, reason: str = "", round_no: int = 0) -> Optional[SkillPack]:
        """回退：当前 active 版本标 rolled_back，恢复上一版本（若存在且未被 bypass）。"""
        vs = self.versions.get(skill_id, [])
        cur = self.active(skill_id)
        if cur is None:
            return None
        cur.status = "rolled_back"
        cur.history.append({"event": "rollback", "round": round_no, "reason": reason})
        self.events.append({"event": "rollback", "round": round_no, "skill_id": skill_id,
                            "version": cur.version, "reason": reason})
        for s in reversed(vs):
            if s.status == "superseded" and s.version < cur.version:
                s.status = "active"
                s.history.append({"event": "reactivated", "round": round_no})
                self.events.append({"event": "reactivate", "round": round_no, "skill_id": skill_id,
                                    "version": s.version})
                return s
        return None

    def bypass(self, skill_id: str, *, reason: str = "", round_no: int = 0) -> Optional[SkillPack]:
        """负增益旁路：当前 active 版本标 bypassed，不再被 active() 选中。"""
        cur = self.active(skill_id)
        if cur is None:
            return None
        cur.status = "bypassed"
        cur.history.append({"event": "bypass", "round": round_no, "reason": reason})
        self.events.append({"event": "bypass", "round": round_no, "skill_id": skill_id,
                            "version": cur.version, "reason": reason})
        return cur

    def summary(self) -> Dict[str, Any]:
        out = {}
        for sid, vs in self.versions.items():
            out[sid] = {"versions": len(vs),
                        "statuses": {s.version: s.status for s in vs},
                        "active_version": (self.active(sid).version if self.active(sid) else None)}
        return out

    def save(self, path: str | Path) -> None:
        p = Path(path)
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(json.dumps({"versions": {k: [s.to_dict() for s in v] for k, v in self.versions.items()},
                                 "events": self.events}, ensure_ascii=False, indent=1), encoding="utf-8")


__all__ = ["SkillPack", "SkillStore"]