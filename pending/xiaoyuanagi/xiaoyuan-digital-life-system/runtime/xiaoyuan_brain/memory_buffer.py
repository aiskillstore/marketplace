# -*- coding: utf-8 -*-
"""memory_buffer.py —— RAM 工作记忆缓冲（容量/优先级/脱敏/用完即散）。

不是第二套长期记忆：长期记忆只在 SeedStore/SelfState；本模块只保存当前任务的
短摘要/候选/证据引用，任务结束可 clear() 或不落盘。
"""
from __future__ import annotations

import re
import time
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional

_SECRET_PATTERNS = [
    re.compile(r"sk-[A-Za-z0-9_\-]{8,}"),
    re.compile(r"(?i)(api[_-]?key|token|password|secret)\s*[:=]\s*[^\s,;]+"),
]
# v7.4 器官合同修复（O5/O16 隐私 0 泄露）：工作记忆脱敏此前只挡密钥，手机号/邮箱/身份证会原样落进 digest。
_PII_PATTERNS = [
    re.compile(r"(?<!\d)\d{17}[\dXx](?!\d)"),                       # 18 位身份证
    re.compile(r"(?<!\d)1[3-9]\d{9}(?!\d)"),                        # 大陆手机号
    re.compile(r"[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}"),  # 邮箱
]


def sanitize_text(text: str, max_chars: int = 800) -> str:
    s = str(text or "")
    for p in _SECRET_PATTERNS:
        s = p.sub("[REDACTED]", s)
    for p in _PII_PATTERNS:
        s = p.sub("[REDACTED]", s)
    return s.replace("\n", " ").strip()[:max_chars]


@dataclass
class MemoryItem:
    role: str
    content: str
    priority: float = 0.5
    ts: float = field(default_factory=time.time)
    meta: Dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> Dict[str, Any]:
        return {"role": self.role, "content": self.content, "priority": self.priority,
                "ts": self.ts, "meta": dict(self.meta)}


class WorkingMemory:
    """固定容量工作记忆：满了先淘汰低优先级/最旧，保留结构化摘要。"""

    def __init__(self, capacity: int = 8, max_item_chars: int = 800) -> None:
        self.capacity = max(1, int(capacity))
        self.max_item_chars = max(80, int(max_item_chars))
        self._items: List[MemoryItem] = []

    def add(self, role: str, content: str, *, priority: float = 0.5,
            meta: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
        item = MemoryItem(role=str(role or "note"), content=sanitize_text(content, self.max_item_chars),
                          priority=float(priority), meta=dict(meta or {}))
        self._items.append(item)
        evicted = []
        while len(self._items) > self.capacity:
            # 低优先级先走；同优先级最旧先走
            victim = min(self._items, key=lambda x: (x.priority, x.ts))
            self._items.remove(victim)
            evicted.append(victim.role)
        return {"ok": True, "n": len(self._items), "evicted": evicted}

    def digest(self, k: int = 4) -> str:
        items = sorted(self._items, key=lambda x: (x.priority, x.ts), reverse=True)[:max(1, int(k))]
        ordered = sorted(items, key=lambda x: x.ts)
        return "；".join(f"[{x.role}] {x.content[:160]}" for x in ordered) if ordered else "无"

    def snapshot(self) -> List[Dict[str, Any]]:
        return [x.to_dict() for x in self._items]

    def clear(self) -> int:
        n = len(self._items)
        self._items.clear()
        return n

    def __len__(self) -> int:
        return len(self._items)