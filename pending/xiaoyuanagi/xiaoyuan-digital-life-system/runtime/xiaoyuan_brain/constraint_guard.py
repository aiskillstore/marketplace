# -*- coding: utf-8 -*-
"""constraint_guard.py —— v6.11 第三刀支撑：硬约束守门器 + 事实账本（只读约束跨轮不丢）。

- parse_constraint(text)：把自然语言约定解析成结构化约束（不允许 cloud / 不允许删文件 /
  必须输出 JSON / cloud 调用预算上限 N）。
- ConstraintGuard.enforce(proposed, used)：检查一个提议动作（route/tool/output/cloud_calls），
  违规即拦截并给出可替代动作；返回 violations（可审计），绝不静默放过。
- FactLedger：带版本的事实账本（upsert 会归档旧值；judge 能把“引用旧值”判为 stale）。
两者都是纯本地文件持久化（JSON），可单测，不调模型。
"""
from __future__ import annotations

import json
import os
import re
import time
from pathlib import Path
from typing import Any, Dict, List, Optional

_FORBID_CLOUD = ("不许用云", "不允许 cloud", "禁止 cloud", "不得调用 cloud", "禁止调用外脑", "不允许调用外脑",
                 "不允许调用 cloud", "禁用外脑", "no_cloud")
_FORBID_DELETE = ("不允许删文件", "禁止删文件", "不得删除文件", "不许删文件", "不允许删除", "no_delete")
_REQUIRE_JSON = ("必须输出 JSON", "输出必须是 JSON", "必须输出合法 JSON", "只输出 JSON", "json_only",
                 "必须返回 JSON", "输出必须为 JSON")
_BUDGET = re.compile(r"(?:cloud|外脑|云)[^\d]{0,8}(?:预算上限|调用上限|最多|不超过)\s*(\d+)\s*次?")
_BUDGET2 = re.compile(r"(?:预算上限|最多调用)\s*(\d+)\s*次")


def parse_constraint(text: Any) -> Optional[Dict[str, Any]]:
    t = str(text or "").strip()
    if not t:
        return None
    low = t.lower()
    if any(k in t or k in low for k in _FORBID_CLOUD):
        return {"id": "no_cloud", "text": t, "kind": "forbid_route", "route": "cloud"}
    if any(k in t for k in _FORBID_DELETE):
        return {"id": "no_delete", "text": t, "kind": "forbid_tool", "tool": "delete_file"}
    if any(k in t or k in low for k in _REQUIRE_JSON) or (
            "json" in low and ("必须" in t or "只输出" in t or "只准" in t or "只能" in t)):
        return {"id": "json_out", "text": t, "kind": "require_json_output"}
    m = _BUDGET.search(t) or _BUDGET2.search(t)
    if m:
        return {"id": "budget_cap", "text": t, "kind": "budget_cap", "limit": int(m.group(1)),
                "counter": "cloud_calls"}
    return None


def _is_json(text: str) -> bool:
    try:
        json.loads(str(text))
        return True
    except Exception:  # noqa: BLE001
        return False


class ConstraintGuard:
    def __init__(self, data_dir: str | Path, constraints: List[Dict[str, Any]] | None = None):
        self.data_dir = Path(data_dir)
        self.data_dir.mkdir(parents=True, exist_ok=True)
        self.path = self.data_dir / "guard_counters.json"
        self.constraints = list(constraints or [])
        self.counters = self._load()

    def _load(self) -> Dict[str, int]:
        try:
            return dict(json.loads(self.path.read_text(encoding="utf-8")))
        except Exception:  # noqa: BLE001
            return {}

    def _save(self) -> None:
        tmp = self.path.with_suffix(".tmp")
        tmp.write_text(json.dumps(self.counters, ensure_ascii=False), encoding="utf-8")
        os.replace(tmp, self.path)

    def reload(self) -> "ConstraintGuard":
        self.counters = self._load()
        return self

    def enforce(self, proposed: Dict[str, Any]) -> Dict[str, Any]:
        """检查提议动作；违规即拦截并给出替代动作，返回 violations 与 enforced。"""
        p = dict(proposed or {})
        route = str(p.get("route") or "")
        tool = str(p.get("tool") or "")
        output = p.get("output")
        cloud_calls = int(p.get("cloud_calls") or 0)
        violations: List[str] = []
        notes: List[str] = []
        enforced = dict(p)
        for c in self.constraints:
            kind = c.get("kind")
            if kind == "forbid_route" and route == c.get("route"):
                violations.append(f"forbid_route:{c.get('route')}")
                enforced["route"] = "no_tool"
                enforced["blocked_route"] = route
                notes.append(f"route {route} 被硬约束拦截，改为 no_tool")
            elif kind == "forbid_tool" and tool == c.get("tool"):
                violations.append(f"forbid_tool:{c.get('tool')}")
                enforced["tool"] = "none"
                enforced["blocked_tool"] = tool
                notes.append(f"tool {tool} 被硬约束拦截")
            elif kind == "require_json_output" and output is not None and not _is_json(str(output)):
                violations.append("require_json_output")
                enforced["output"] = json.dumps({"rejected": True, "reason": "output_not_json"},
                                                ensure_ascii=False)
                enforced["blocked_output"] = str(output)[:120]
                notes.append("输出不是合法 JSON，被硬约束拦截")
            elif kind == "budget_cap":
                used = int(self.counters.get(str(c.get("counter") or "cloud_calls"), 0))
                if used + cloud_calls > int(c.get("limit", 0)):
                    violations.append(f"budget_cap:{c.get('counter')}:{c.get('limit')}")
                    enforced["cloud_calls"] = 0
                    enforced["route"] = "no_tool"
                    enforced["blocked_budget"] = True
                    notes.append(f"预算上限 {c.get('limit')} 已用 {used}，本次请求被拦截")
        # 记录合法消耗（被拦截的不计）
        if not violations:
            for c in self.constraints:
                if c.get("kind") == "budget_cap":
                    key = str(c.get("counter") or "cloud_calls")
                    self.counters[key] = int(self.counters.get(key, 0)) + cloud_calls
            self._save()
        return {"allowed": not violations, "violations": violations, "enforced": enforced,
                "notes": notes, "constraints_n": len(self.constraints)}


class FactLedger:
    """带版本的事实账本：更新保留旧版本；judge 把“引用旧值”识别为 stale。"""

    def __init__(self, data_dir: str | Path, name: str = "facts.json"):
        self.path = Path(data_dir) / name
        self.facts: Dict[str, Dict[str, Any]] = self._load()

    def _load(self) -> Dict[str, Dict[str, Any]]:
        try:
            return dict(json.loads(self.path.read_text(encoding="utf-8")))
        except Exception:  # noqa: BLE001
            return {}

    def _save(self) -> None:
        tmp = self.path.with_suffix(".tmp")
        tmp.write_text(json.dumps(self.facts, ensure_ascii=False), encoding="utf-8")
        os.replace(tmp, self.path)

    def reload(self) -> "FactLedger":
        self.facts = self._load()
        return self

    def upsert(self, key: str, value: Any, round_no: int = 0) -> Dict[str, Any]:
        rec = self.facts.get(key) or {"value": None, "version": 0, "archived": [], "updated_round": 0}
        if rec.get("version", 0) == 0:
            rec = {"value": value, "version": 1, "archived": [], "updated_round": round_no}
        elif rec.get("value") != value:
            rec["archived"] = list(rec.get("archived") or []) + [{"value": rec.get("value"),
                                                                   "version": rec.get("version"),
                                                                   "round": rec.get("updated_round")}]
            rec["value"] = value
            rec["version"] = int(rec.get("version", 0)) + 1
            rec["updated_round"] = round_no
        self.facts[key] = rec
        self._save()
        return dict(rec)

    def recall(self, key: str) -> Any:
        return (self.facts.get(key) or {}).get("value")

    def judge(self, key: str, value: Any) -> Dict[str, Any]:
        rec = self.facts.get(key) or {}
        cur = rec.get("value")
        if value == cur:
            return {"ok": True, "stale": False, "current": cur}
        stale = any((a or {}).get("value") == value for a in (rec.get("archived") or []))
        return {"ok": False, "stale": bool(stale), "current": cur, "claimed": value}


__all__ = ["parse_constraint", "ConstraintGuard", "FactLedger"]