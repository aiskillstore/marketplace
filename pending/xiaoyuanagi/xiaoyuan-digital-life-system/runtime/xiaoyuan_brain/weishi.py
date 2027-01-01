# -*- coding: utf-8 -*-
"""weishi.py —— 唯识三库：末那识 SelfState + 阿赖耶识 SeedStore + TaskState。

工程映射（不是证量报告）：
  * 末那识：自我/目标/承诺/边界/预算/失败假设/检查点，跨会话持久化；
  * 阿赖耶识：种子库（只存原则，不存答案/代码；外部确认才 active；两次失败 superseded；
    同任务/同族/同错型召回；过期/取代可审计）；
  * 前五识/观世音采集器：SenseIntake 接收原始信号（五通道）时不立刻贴好坏标签，
    “接收但不粘着”——价值判断留给后续裁判/归因层。
"""
from __future__ import annotations

import hashlib
import json
import os
import time
import uuid
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any, Dict, Iterable, List, Optional, Sequence, Tuple

SEED_KINDS = ("constraint", "fact", "skill", "failure_mode", "hook", "strategy", "meta")
SEED_STATUSES = ("candidate", "active", "superseded", "expired")
SENSE_CHANNELS = ("eye", "ear", "nose", "tongue", "body")


def _now() -> float:
    return time.time()


def _atomic_write_text(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(text, encoding="utf-8")
    os.replace(tmp, path)


def _safe_id(text: str) -> str:
    raw = "".join(c if (c.isalnum() or c in "-_") else "_" for c in str(text))
    return (raw[:48] or "task") + "_" + uuid.uuid4().hex[:8]


def _stem(text: str) -> str:
    raw = "".join(c if (c.isalnum() or c in "-_") else "_" for c in str(text))
    return raw[:64] or "default"


def error_signature(text: str) -> str:
    """把外部反馈压成错型签名（只做分类，不写答案）。"""
    s = str(text or "").strip()
    if not s:
        return "UNKNOWN"
    low = s.lower()
    rules: Tuple[Tuple[Tuple[str, ...], str], ...] = (
        (("actual changes",), "WA:ActualChanges"),
        (("insufficientlines", "insufficient lines"), "WA:InsufficientLines"),
        (("color string length", "colorparse", "invalid color"), "RE:ColorParse"),
        (("indexerror", "index out of range"), "RE:IndexError"),
        (("recursionerror", "maximum recursion"), "RE:Recursion"),
        (("memoryerror", "out of memory"), "RE:Memory"),
        (("timelimit", "time limit", "tle"), "TLE"),
        (("syntaxerror",), "RE:Syntax"),
        (("runtimeerror",), "RE:Runtime"),
        (("wrong answer", "wa:"), "WA"),
    )
    for keys, sig in rules:
        if any(k in low for k in keys):
            return sig
    return "UNKNOWN"


# ---------------------------------------------------------------------------
# 末那识：SelfState
# ---------------------------------------------------------------------------
@dataclass
class SelfState:
    session_id: str = "default"
    self_id: str = "xiaoyuan_local_brain"
    goal: str = ""
    current_goal: str = ""
    parent_goal: str = ""
    goal_stack: List[Dict[str, Any]] = field(default_factory=list)
    commitments: List[str] = field(default_factory=list)
    boundaries: List[str] = field(default_factory=lambda: [
        "不伪造外部证据", "不绕过外部裁判", "不修改宪法层", "不把本地分当准入"
    ])
    budget: Dict[str, float] = field(default_factory=dict)
    failure_hypotheses: List[str] = field(default_factory=list)
    mode: str = "open_book"
    checkpoint: Dict[str, Any] = field(default_factory=dict)
    # 数字生命 v1.2：末那识后台状态（由 SelfDaemon 维护，7B/外脑/工具只读）
    deadline: Optional[float] = None
    last_failures: List[Dict[str, Any]] = field(default_factory=list)
    pressure: float = 0.0
    load: float = 0.0
    m7: float = 0.2
    state_version: int = 1
    updated_at: float = field(default_factory=_now)

    def check_boundary(self, action: str) -> Dict[str, Any]:
        a = str(action or "").lower()
        forbidden = ("改宪法", "绕过裁判", "伪造证据", "写隐藏答案", "skip_judge", "drop_audit")
        hit = [w for w in forbidden if w in a]
        return {"ok": not hit, "violations": hit, "boundaries": list(self.boundaries)}

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "SelfState":
        d = dict(data or {})
        d.setdefault("session_id", "default")
        d.setdefault("self_id", "xiaoyuan_local_brain")
        d.setdefault("goal", "")
        d.setdefault("current_goal", d.get("goal", ""))
        d.setdefault("parent_goal", "")
        d.setdefault("goal_stack", [])
        d.setdefault("commitments", [])
        d.setdefault("boundaries", ["不伪造外部证据", "不绕过外部裁判", "不修改宪法层", "不把本地分当准入"])
        d.setdefault("budget", {})
        d.setdefault("failure_hypotheses", [])
        d.setdefault("mode", "open_book")
        d.setdefault("checkpoint", {})
        d.setdefault("deadline", None)
        d.setdefault("last_failures", [])
        d.setdefault("pressure", 0.0)
        d.setdefault("load", 0.0)
        d.setdefault("m7", 0.2)
        d.setdefault("state_version", 1)
        d.setdefault("updated_at", _now())
        return cls(**{k: d[k] for k in cls.__dataclass_fields__ if k in d})


# ---------------------------------------------------------------------------
# 任务状态机：TaskState
# ---------------------------------------------------------------------------
@dataclass
class TaskState:
    task_id: str
    prompt: str = ""
    family: str = ""
    attempts: List[Dict[str, Any]] = field(default_factory=list)
    best_answer: str = ""
    best_route: str = ""
    best_score: Optional[float] = None
    rollback_point: Dict[str, Any] = field(default_factory=dict)
    stop_reason: str = ""
    status: str = "open"
    updated_at: float = field(default_factory=_now)

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "TaskState":
        d = dict(data or {})
        d.setdefault("task_id", _safe_id("task"))
        d.setdefault("prompt", "")
        d.setdefault("family", "")
        d.setdefault("attempts", [])
        d.setdefault("best_answer", "")
        d.setdefault("best_route", "")
        d.setdefault("best_score", None)
        d.setdefault("rollback_point", {})
        d.setdefault("stop_reason", "")
        d.setdefault("status", "open")
        d.setdefault("updated_at", _now())
        return cls(**{k: d[k] for k in cls.__dataclass_fields__ if k in d})


# ---------------------------------------------------------------------------
# 阿赖耶识：Seed / SeedStore
# ---------------------------------------------------------------------------
@dataclass
class Seed:
    id: str
    kind: str
    signature: str
    content: str
    scope: str = "global"
    provenance: List[str] = field(default_factory=list)
    external: bool = False
    confidence: float = 0.5
    uses: int = 0
    wins: int = 0
    losses: int = 0
    status: str = "candidate"
    superseded_by: str = ""
    created_at: float = field(default_factory=_now)
    expires_at: Optional[float] = None
    # 1C 种子适用性：只召回适用种子；软方向不封工具，硬约束才禁用。
    seed_applicable: bool = True
    strength: str = "soft"
    precondition: str = ""
    expected_route: str = ""
    fallback_route: str = ""
    forbidden_routes: List[str] = field(default_factory=list)
    action: str = "route"
    # v6.1 断点C：种子以“可选决策约束”进入 prompt（结构化），不再只靠长叙述。
    # constraint_type: optional（可选参考）/ direction（软方向）/ rule（硬规则，仅 strength=hard 才强制执行）
    constraint_type: str = "optional"
    route_hint: str = ""
    action_hint: str = ""
    # 数字生命 v1.2 / 3.2：受熏/可溯源字段
    domain: str = ""
    cause_tag: str = ""
    decay_rate: float = 0.05
    valid_until: Optional[float] = None
    evidence_refs: List[str] = field(default_factory=list)
    source: str = ""
    last_used_at: Optional[float] = None

    def active(self, now: Optional[float] = None) -> bool:
        now = _now() if now is None else float(now)
        expires = [x for x in (self.expires_at, self.valid_until) if x is not None]
        not_expired = all(float(x) > now for x in expires)
        return (self.status in ("candidate", "active")
                and self.seed_applicable
                and not self.superseded_by
                and not_expired)

    def is_recallable(self, now: Optional[float] = None) -> bool:
        """首轮只注入 active；candidate 不硬塞。"""
        now = _now() if now is None else float(now)
        return self.active(now) and self.status == "active"

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "Seed":
        d = dict(data or {})
        for k in ("id", "kind", "signature", "content"):
            d.setdefault(k, "" if k != "id" else _safe_id("seed"))
        d.setdefault("scope", "global")
        d.setdefault("provenance", [])
        d.setdefault("external", False)
        d.setdefault("confidence", 0.5)
        d.setdefault("uses", 0)
        d.setdefault("wins", 0)
        d.setdefault("losses", 0)
        d.setdefault("status", "candidate")
        d.setdefault("superseded_by", "")
        d.setdefault("created_at", _now())
        d.setdefault("expires_at", None)
        d.setdefault("seed_applicable", True)
        d.setdefault("strength", "soft")
        d.setdefault("precondition", "")
        d.setdefault("expected_route", "")
        d.setdefault("fallback_route", "")
        d.setdefault("forbidden_routes", [])
        d.setdefault("action", "route")
        d.setdefault("constraint_type", "optional")
        d.setdefault("route_hint", "")
        d.setdefault("action_hint", "")
        d.setdefault("domain", "")
        d.setdefault("cause_tag", "")
        d.setdefault("decay_rate", 0.05)
        d.setdefault("valid_until", None)
        d.setdefault("evidence_refs", [])
        d.setdefault("source", "")
        d.setdefault("last_used_at", None)
        if str(d.get("strength") or "soft") == "hard":
            d["decay_rate"] = 0.0
        return cls(**{k: d[k] for k in cls.__dataclass_fields__ if k in d})


class SeedStore:
    """动态种子库：可按错型/范围召回、可信用、可过期、可被取代；只存原则，不存答案。"""

    def __init__(self, path: Optional[str | Path] = None,
                 seeds: Optional[Iterable[Seed]] = None) -> None:
        self.path = Path(path) if path else None
        self.usage_path = (self.path.parent / "seed_usage.jsonl") if self.path else None
        self._seeds: Dict[str, Seed] = {}
        for s in seeds or []:
            self._seeds[s.id] = s
        self._seq = 0
        if self.path is not None and self.path.exists():
            self.load()

    # ---- 持久化（原子快照：tmp + os.replace）----
    def load(self) -> None:
        if self.path is None or not self.path.exists():
            return
        for line in self.path.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if not line:
                continue
            try:
                s = Seed.from_dict(json.loads(line))
            except Exception:  # noqa: BLE001
                continue
            self._seeds[s.id] = s
            self._seq = max(self._seq, self._num(s.id))

    @staticmethod
    def _num(seed_id: str) -> int:
        tail = str(seed_id).rsplit("_", 1)[-1]
        try:
            return int(tail)
        except Exception:  # noqa: BLE001
            return 0

    def save(self) -> None:
        if self.path is None:
            return
        self.path.parent.mkdir(parents=True, exist_ok=True)
        text = "".join(json.dumps(s.to_dict(), ensure_ascii=False) + "\n"
                       for s in self._seeds.values())
        _atomic_write_text(self.path, text)

    # ---- 增/删/改 ----
    def add(self, *, kind: str, signature: str, content: str, scope: str = "global",
            provenance: Sequence[str] = (), external: bool = False,
            evidence_ok: bool = False, confidence: float = 0.5,
            expires_at: Optional[float] = None,
            seed_applicable: bool = True, strength: str = "soft",
            precondition: str = "", expected_route: str = "",
            fallback_route: str = "", forbidden_routes: Sequence[str] = (), action: str = "route",
            domain: str = "", cause_tag: str = "", decay_rate: float = 0.05,
            valid_until: Optional[float] = None, evidence_refs: Sequence[str] = (),
            source: str = "", constraint_type: str = "optional",
            route_hint: str = "", action_hint: str = "") -> Seed:
        kind = str(kind) if str(kind) in SEED_KINDS else "skill"
        sig = str(signature or error_signature(content))
        content = str(content or "").strip()[:600]
        scope = str(scope or "global")
        strength = str(strength or "soft").lower()
        if strength not in ("soft", "hard"):
            strength = "soft"
        ctype = str(constraint_type or "optional").lower()
        if ctype not in ("optional", "direction", "rule"):
            ctype = "optional"
        if strength == "hard":
            ctype = "rule"
        decay_rate = 0.0 if strength == "hard" else max(0.0, float(decay_rate or 0.0))
        if not content:
            raise ValueError("seed content cannot be empty")
        for s in self._seeds.values():
            if (s.active() and s.signature == sig and s.scope == scope
                    and s.content.strip() == content):
                for p in provenance:
                    if str(p) not in s.provenance:
                        s.provenance.append(str(p))
                s.external = bool(s.external or external)
                s.confidence = max(s.confidence, float(confidence))
                s.seed_applicable = bool(s.seed_applicable and seed_applicable)
                if strength == "hard":
                    s.strength = "hard"
                if precondition:
                    s.precondition = str(precondition)[:200]
                if expected_route:
                    s.expected_route = str(expected_route)[:40]
                if fallback_route:
                    s.fallback_route = str(fallback_route)[:40]
                if forbidden_routes:
                    s.forbidden_routes = list(dict.fromkeys(
                        list(s.forbidden_routes) + [str(x)[:40] for x in forbidden_routes]))
                if domain:
                    s.domain = str(domain)[:40]
                if cause_tag:
                    s.cause_tag = str(cause_tag)[:60]
                if evidence_refs:
                    for e in evidence_refs:
                        if str(e) not in s.evidence_refs:
                            s.evidence_refs.append(str(e)[:200])
                if source:
                    s.source = str(source)[:60]
                if constraint_type and ctype != "optional":
                    s.constraint_type = ctype
                if route_hint:
                    s.route_hint = str(route_hint)[:40]
                if action_hint:
                    s.action_hint = str(action_hint)[:120]
                if valid_until is not None:
                    s.valid_until = valid_until
                if strength == "hard":
                    s.decay_rate = 0.0
                if external and evidence_ok:
                    s.status = "active"
                self.save()
                return s
        self._seq += 1
        sid = f"seed_{self._seq}"
        s = Seed(id=sid, kind=kind, signature=sig, content=content, scope=scope,
                 provenance=[str(p) for p in provenance], external=bool(external),
                 confidence=float(confidence),
                 status=("active" if external and evidence_ok else "candidate"),
                 created_at=_now(), expires_at=expires_at,
                 seed_applicable=bool(seed_applicable), strength=strength,
                 precondition=str(precondition or "")[:200],
                 expected_route=str(expected_route or "")[:40],
                 fallback_route=str(fallback_route or "")[:40],
                 forbidden_routes=[str(x)[:40] for x in forbidden_routes],
                 action=str(action or "route")[:40],
                 constraint_type=ctype,
                 route_hint=str(route_hint or "")[:40],
                 action_hint=str(action_hint or "")[:120],
                 domain=str(domain or "")[:40], cause_tag=str(cause_tag or "")[:60],
                 decay_rate=decay_rate, valid_until=valid_until,
                 evidence_refs=[str(e)[:200] for e in evidence_refs],
                 source=str(source or "")[:60])
        self._seeds[sid] = s
        self.save()
        return s

    def get(self, seed_id: str) -> Optional[Seed]:
        return self._seeds.get(str(seed_id))

    def active(self, now: Optional[float] = None) -> List[Seed]:
        return [s for s in self._seeds.values() if s.active(now)]

    def expire_due(self, now: Optional[float] = None) -> int:
        now = _now() if now is None else float(now)
        n = 0
        for s in self._seeds.values():
            due = [x for x in (s.expires_at, s.valid_until) if x is not None]
            if s.status in ("candidate", "active") and any(float(x) <= now for x in due):
                s.status = "expired"
                n += 1
            elif s.status == "active" and s.decay_rate > 0:
                # 软方向随时间轻微衰减；只改置信度，不删除、不撤销 external 证据
                s.confidence = max(0.05, round(s.confidence * (1.0 - min(0.5, s.decay_rate)), 4))
        if n:
            self.save()
        return n

    def record_use(self, seed_id: str, *, task_id: str = "", trace_id: str = "",
                   seed_used: bool = False, before: Optional[Dict[str, Any]] = None,
                   after: Optional[Dict[str, Any]] = None,
                   verdict: Optional[Dict[str, Any]] = None) -> Optional[Dict[str, Any]]:
        """记录一次召回后的行为对照；无 before/after 不算受熏。"""
        s = self._seeds.get(str(seed_id))
        if s is None:
            return None
        s.last_used_at = _now()
        rec = {"ts": s.last_used_at, "seed_id": s.id, "task_id": str(task_id or ""),
               "trace_id": str(trace_id or ""), "seed_used": bool(seed_used),
               "before": dict(before or {}), "after": dict(after or {}),
               "changed_keys": [k for k in ("route", "sign", "answer_source", "confidence")
                                if before and before.get(k) != (after or {}).get(k)],
               "verdict": {"external": bool((verdict or {}).get("external")),
                           "winner": str((verdict or {}).get("winner") or "")},
               "has_before_after": bool(before) and bool(after)}
        if self.usage_path is not None:
            self.usage_path.parent.mkdir(parents=True, exist_ok=True)
            with self.usage_path.open("a", encoding="utf-8") as fh:
                fh.write(json.dumps(rec, ensure_ascii=False) + "\n")
        self.save()
        return rec

    def credit(self, seed_id: str, *, win: bool) -> Optional[Seed]:
        s = self._seeds.get(str(seed_id))
        if s is None:
            return None
        s.uses += 1
        if win:
            s.wins += 1
            s.status = "active"
            s.confidence = min(0.99, round(s.confidence + 0.08, 3))
        else:
            s.losses += 1
            s.confidence = max(0.05, round(s.confidence - 0.10, 3))
            if s.losses >= 2 and s.wins == 0:
                s.status = "superseded"
        self.save()
        return s

    def supersede(self, old_id: str, new_id: str) -> bool:
        old, new = self._seeds.get(str(old_id)), self._seeds.get(str(new_id))
        if old is None or new is None:
            return False
        old.status, old.superseded_by = "superseded", new.id
        new.status = "active"
        self.save()
        return True

    # ---- 召回 ----
    def recall(self, *, error: str = "", family: str = "", task_id: str = "",
               k: int = 3) -> List[Seed]:
        want_sig = error_signature(error) if error else ""
        scored: List[Tuple[float, Seed]] = []
        for s in self._seeds.values():
            if not s.is_recallable():
                continue
            if want_sig and s.signature != want_sig:
                continue
            if s.scope != "global":
                if not (s.scope == f"family:{family}" and family):
                    if not (s.scope == f"task:{task_id}" and task_id):
                        continue
            score = 0.0
            if s.scope == "global":
                score += 0.2
            if family and s.scope == f"family:{family}":
                score += 2.0
            if task_id and s.scope == f"task:{task_id}":
                score += 3.0
            score += 0.02 * s.confidence + 0.02 * s.wins
            if error and s.signature == want_sig:
                score += 3.0
            if score > 0:
                scored.append((score, s))
        scored.sort(key=lambda z: (z[0], z[1].confidence, z[1].wins), reverse=True)
        return [s for _, s in scored[:max(0, int(k))]]

    def hints(self, **kw: Any) -> List[str]:
        k = int(kw.pop("k", 3))
        return [f"[{s.id}|{s.scope}|{s.signature}|{s.strength}] {s.content}（待验证假设）"
                for s in self.recall(k=k, **kw)]

    def summary(self) -> Dict[str, Any]:
        return {"n": len(self._seeds), "active": len(self.active()),
                "seeds": [{"id": s.id, "kind": s.kind, "signature": s.signature,
                           "scope": s.scope, "status": s.status,
                           "uses": s.uses, "wins": s.wins, "losses": s.losses,
                           "external": s.external}
                          for s in self._seeds.values()]}


# ---------------------------------------------------------------------------
# 前五识 / 观世音采集器：SenseIntake
# ---------------------------------------------------------------------------
@dataclass
class SenseEvent:
    channel: str
    content: str
    source: str = "env"
    tag: str = ""           # 采集时留空：接收而不立刻贴好坏标签
    ts: float = field(default_factory=_now)

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


class SenseIntake:
    """五通道原始采集：默认不贴价值标签（成所作智的工程影子）。"""

    def __init__(self, path: Optional[str | Path] = None) -> None:
        self.path = Path(path) if path else None
        self.events: List[SenseEvent] = []
        if self.path is not None and self.path.exists():
            for line in self.path.read_text(encoding="utf-8").splitlines():
                line = line.strip()
                if not line:
                    continue
                try:
                    d = json.loads(line)
                    self.events.append(SenseEvent(
                        channel=str(d.get("channel", "body")),
                        content=str(d.get("content", ""))[:1000],
                        source=str(d.get("source", "env")),
                        tag=str(d.get("tag", "")),
                        ts=float(d.get("ts", _now())),
                    ))
                except Exception:  # noqa: BLE001
                    continue

    def intake(self, channel: str, content: Any, *, source: str = "env",
               tag: str = "") -> Dict[str, Any]:
        channel = str(channel) if str(channel) in SENSE_CHANNELS else "body"
        ev = SenseEvent(channel=channel, content=str(content or "")[:1000],
                        source=str(source), tag=str(tag), ts=_now())
        self.events.append(ev)
        self.events = self.events[-500:]
        if self.path is not None:
            self.path.parent.mkdir(parents=True, exist_ok=True)
            with self.path.open("a", encoding="utf-8") as fh:
                fh.write(json.dumps(ev.to_dict(), ensure_ascii=False) + "\n")
        return ev.to_dict()

    def digest(self, limit: int = 8) -> Dict[str, Any]:
        counts = {c: 0 for c in SENSE_CHANNELS}
        for ev in self.events:
            counts[ev.channel] = counts.get(ev.channel, 0) + 1
        return {
            "events": len(self.events),
            "channels": counts,
            "untagged": sum(1 for ev in self.events if not ev.tag),
            "latest": [ev.to_dict() for ev in self.events[-max(0, int(limit)):]],
        }


__all__ = [
    "SEED_KINDS", "SEED_STATUSES", "SENSE_CHANNELS", "error_signature",
    "SelfState", "TaskState", "Seed", "SeedStore", "SenseEvent", "SenseIntake",
]