# -*- coding: utf-8 -*-
"""wanwu_field.py —— 万物场论 / 简易模型（工程版）。

把“空间粒子场”落成可复现的最小世界模型：
  * SpaceParticleField：空间粒子（位置/速度）演化、粒子数守恒、能量与熵；
  * WanwuFieldModel：外置因果法则场（来自《简易大一统宇宙模型》16 条法则）+ 事件记录
    + 决策校验（约束冲突/证据一致性/场相干度）。
它不预测宇宙、不替代裁判；只做世界模型的确定性地基与决策审计。
"""
from __future__ import annotations

import math
from dataclasses import asdict, dataclass
from typing import Any, Dict, List, Optional, Sequence, Tuple


@dataclass
class Particle:
    x: float
    y: float
    vx: float
    vy: float
    charge: float = 0.0


class SpaceParticleField:
    """二维空间粒子场最小模型：粒子数守恒，边界反弹，熵/相干度可计算。"""

    def __init__(self, n: int = 24, size: float = 10.0, seed: int = 42) -> None:
        self.n = int(n)
        self.size = float(size)
        self.seed = int(seed)
        self.particles: List[Particle] = []
        # 确定性初始化（不依赖 random 模块版本）
        x = (self.seed * 9301 + 49297) % 233280
        for i in range(self.n):
            vals = []
            for _ in range(4):
                x = (x * 9301 + 49297) % 233280
                vals.append(x / 233280.0)
            self.particles.append(
                Particle(
                    x=vals[0] * self.size,
                    y=vals[1] * self.size,
                    vx=(vals[2] - 0.5) * 2.0,
                    vy=(vals[3] - 0.5) * 2.0,
                    charge=1.0 if i % 2 == 0 else -1.0,
                )
            )
        self.steps = 0

    def count(self) -> int:
        return len(self.particles)

    def step(self, dt: float = 0.1) -> None:
        dt = float(dt)
        for p in self.particles:
            p.x += p.vx * dt
            p.y += p.vy * dt
            if p.x < 0:
                p.x = -p.x
                p.vx = abs(p.vx)
            elif p.x > self.size:
                p.x = 2 * self.size - p.x
                p.vx = -abs(p.vx)
            if p.y < 0:
                p.y = -p.y
                p.vy = abs(p.vy)
            elif p.y > self.size:
                p.y = 2 * self.size - p.y
                p.vy = -abs(p.vy)
            # 边界保护，防止数值越界
            p.x = min(max(p.x, 0.0), self.size)
            p.y = min(max(p.y, 0.0), self.size)
        self.steps += 1

    def energy(self) -> float:
        return round(sum(0.5 * (p.vx ** 2 + p.vy ** 2) for p in self.particles), 6)

    def entropy(self) -> float:
        """位置分布的归一化香农熵 ∈ [0,1]。"""
        bins = 4
        counts = [[0] * bins for _ in range(bins)]
        for p in self.particles:
            bx = min(bins - 1, max(0, int(p.x / self.size * bins)))
            by = min(bins - 1, max(0, int(p.y / self.size * bins)))
            counts[bx][by] += 1
        n = max(1, len(self.particles))
        h = 0.0
        for row in counts:
            for c in row:
                if c:
                    q = c / n
                    h -= q * math.log(q + 1e-12)
        return round(min(1.0, h / math.log(bins * bins)), 6)

    def coherence(self) -> float:
        return round(max(0.0, 1.0 - self.entropy()), 6)

    def snapshot(self) -> Dict[str, Any]:
        return {
            "particles": len(self.particles),
            "steps": self.steps,
            "energy": self.energy(),
            "entropy": self.entropy(),
            "coherence": self.coherence(),
            "size": self.size,
        }


# 《简易大一统宇宙模型》外置法则场（与旧项目 physics_organ 同源；只做因果校验，不做预测）
WANWU_LAWS: Tuple[Tuple[str, str, str], ...] = (
    ("空间的折叠", "物质", "空间的折叠形成物质"),
    ("空间的运动", "场", "空间的运动形成场"),
    ("空间的运动速度", "时间流速", "空间的运动速度是时间流速"),
    ("时间流速", "空间粒子速度", "时间流速和空间粒子速度成正比"),
    ("时间流速", "空间粒子密度", "时间流速和空间粒子密度成反比"),
    ("电子和反电子之间的空间粒子运动", "电磁引力", "电子和反电子之间空间粒子运动产生电磁引力"),
    ("电子与电子之间", "电磁斥力", "电子与电子之间产生电磁斥力"),
    ("电磁引力+电磁斥力", "引力", "引力是电磁引力和电磁斥力综合作用的结果"),
    ("电磁场", "强力场/弱力场/引力场", "强力场，弱力场，引力场是电磁场综合作用的结果"),
    ("空间粒子数守恒", "守恒定律", "守恒定律：空间粒子数守恒"),
    ("基本粒子对", "虫洞", "基本粒子对是连接空间的虫洞"),
    ("小黑洞", "电子", "小黑洞就是电子，白洞就是反电子"),
    ("空间粒子密度", "概率密度", "空间粒子密度=概率密度"),
    ("空间粒子速度", "概率流速度", "空间粒子速度=概率流速度"),
    ("质量与能量", "空间弯曲", "质量与能量导致空间弯曲"),
    ("观察者参考系空间粒子速度恒为c", "局域光速不变性",
     "观察者所在参考系的空间粒子速度恒为c，导致局域光速不变性"),
)


class WanwuFieldModel:
    """万物场论世界模型：粒子场 + 因果法则 + 决策审计。"""

    version = "wanwu-field-v1"

    def __init__(self, n_particles: int = 24) -> None:
        self.field = SpaceParticleField(n=n_particles)
        self.laws = list(WANWU_LAWS)
        self.events: List[Dict[str, Any]] = []
        self.initial_particles = self.field.count()

    def conservation_ok(self) -> bool:
        return self.field.count() == self.initial_particles

    def validate_decision(self, decision: Dict[str, Any], task: Dict[str, Any],
                          seeds: Sequence[Dict[str, Any]] = ()) -> Dict[str, Any]:
        """检查 7B/规则建议是否越过任务硬约束，并给出场相干度。"""
        route = str(decision.get("route") or "")
        notes: List[str] = []
        conflicts: List[str] = []
        if task.get("closed_book") and route == "search":
            conflicts.append("closed_book_forbids_search")
        if task.get("allow_code") is False and route == "code_sandbox":
            conflicts.append("allow_code_false_forbids_sandbox")
        if task.get("allow_tools") is False and route in ("code_sandbox", "search"):
            conflicts.append("allow_tools_false_forbids_tools")
        if task.get("allow_cloud") is False and route == "cloud":
            conflicts.append("allow_cloud_false_forbids_cloud")
        if seeds:
            notes.append(f"recalled_seeds={len(seeds)}")
        self.field.step(0.05)
        coh = self.field.coherence()
        valid = not conflicts
        if conflicts:
            notes.extend(conflicts)
        return {
            "model": self.version,
            "valid": valid,
            "conflict": bool(conflicts),
            "conflicts": conflicts,
            "coherence": coh,
            "entropy": self.field.entropy(),
            "energy": self.field.energy(),
            "particles": self.field.count(),
            "conservation_ok": self.conservation_ok(),
            "laws": len(self.laws),
            "notes": notes,
        }

    def observe(self, event: Dict[str, Any]) -> Dict[str, Any]:
        self.events.append(dict(event))
        self.events = self.events[-200:]
        self.field.step(0.05)
        return self.snapshot()

    def snapshot(self) -> Dict[str, Any]:
        snap = self.field.snapshot()
        snap.update({
            "model": self.version,
            "laws": len(self.laws),
            "events": len(self.events),
            "conservation_ok": self.conservation_ok(),
        })
        return snap

    def summary(self) -> Dict[str, Any]:
        return {
            "version": self.version,
            "field": self.snapshot(),
            "laws": [{"cause": a, "effect": b, "note": c} for a, b, c in self.laws],
            "last_events": self.events[-5:],
        }


__all__ = ["Particle", "SpaceParticleField", "WanwuFieldModel", "WANWU_LAWS"]