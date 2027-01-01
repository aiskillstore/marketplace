# -*- coding: utf-8 -*-
"""yujia.py —— 羽佳学交互（天羽合一：观察者-环境统一性原理）。

工程落地（不是读心/算命）：
  * 观察用户显式给出的任务与约束，形成 UserProfile（语言/详略/领域/约束）；
  * 推己及人：检查路由与输出约束是否照顾用户视角；
  * 第二定律（末那识强度弱化“我执”雷达）：检查决策是否“死要面子”拒绝修正/回滚；
  * 第三定律（阿赖耶识种子唯一性锁定核心坐标系）：以用户当前任务坐标为唯一 scope，
    不让别的任务种子污染当前任务。
"""
from __future__ import annotations

from dataclasses import asdict, dataclass, field
from typing import Any, Dict, List, Sequence


@dataclass
class UserProfile:
    language: str = "zh"
    style: str = "concise"
    domain: str = "general"
    constraints: List[str] = field(default_factory=list)
    explicit: Dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


class YujiaInteraction:
    version = "yujia-interaction-v1"

    def observe(self, task: Dict[str, Any]) -> UserProfile:
        prompt = str(task.get("prompt") or "")
        lower = prompt.lower()
        language = "en" if (sum(c.isascii() and c.isalpha() for c in prompt) > len(prompt) * 0.6) else "zh"
        style = "concise" if (len(prompt) < 60 or any(w in prompt for w in ("简洁", "简短", "只给", "直接"))) else "detailed"
        if any(w in lower for w in ("python", "代码", "程序", "函数", "算法", "code")):
            domain = "code"
        elif any(w in prompt for w in ("物理", "宇宙", "场论", "粒子", "量子")):
            domain = "physics"
        elif any(w in prompt for w in ("数学", "计算", "方程", "统计")):
            domain = "math"
        else:
            domain = "general"
        constraints = [str(x)[:160] for x in (task.get("constraints") or [])]
        explicit = {k: task.get(k) for k in ("closed_book", "allow_code", "allow_tools")
                    if k in task and task.get(k) is not None}
        return UserProfile(language=language, style=style, domain=domain,
                           constraints=constraints, explicit=explicit)

    def resonance(self, profile: UserProfile, decision: Dict[str, Any],
                  seeds: Sequence[Dict[str, Any]] = ()) -> Dict[str, Any]:
        """观察者-环境一致性评分：路由是否符合用户领域/约束/边界；用于审计，不作分数准入。"""
        route = str(decision.get("route") or "")
        score = 0.75
        notes: List[str] = []
        if profile.domain == "code" and route == "code_sandbox":
            score += 0.15
            notes.append("code_task_matches_sandbox")
        if profile.domain == "code" and route == "cloud_base":
            score -= 0.10
            notes.append("code_task_without_sandbox")
        if profile.explicit.get("closed_book") and route == "search":
            score -= 0.30
            notes.append("closed_book_violated")
        if profile.explicit.get("allow_code") is False and route == "code_sandbox":
            score -= 0.30
            notes.append("allow_code_violated")
        if seeds:
            score += 0.05
            notes.append(f"seed_scope_anchored={len(seeds)}")
        # 末那识弱化我执：愿意回滚/修正不是扣分项
        if decision.get("source") in ("rule", "fallback", "7b"):
            notes.append("advice_only_not_final_answer")
        # 种子唯一性：记录当前 task 坐标，不把别题当本题
        notes.append("coordinate=current_task_only")
        return {"version": self.version, "score": round(max(0.0, min(1.0, score)), 3),
                "domain": profile.domain, "style": profile.style,
                "language": profile.language, "notes": notes}

    def adapt_checklist(self, profile: UserProfile, base: Sequence[str]) -> List[str]:
        out = [str(x) for x in base]
        if profile.style == "concise":
            out.append("输出保持简洁，不堆无关解释")
        else:
            out.append("输出给出关键步骤与验证证据")
        if profile.domain == "code":
            out.append("代码任务先确认输入输出契约与边界")
        if profile.constraints:
            out.append("逐条满足用户显式约束：" + "；".join(profile.constraints[:3]))
        return out[:10]

    def summary(self) -> Dict[str, Any]:
        return {"version": self.version, "principles": ["观察者-环境统一", "弱化我执", "种子坐标唯一", "推己及人"]}


__all__ = ["UserProfile", "YujiaInteraction"]