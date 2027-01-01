# -*- coding: utf-8 -*-
"""three_posts.py —— v7.30 决策三岗（河图 / 瑜伽 / 进化）提案层（纯函数、无网络、无模型）。

背景：v7.13 五位一体 5/5 接线，但只有唯识/万物场影响决策；河图/瑜伽/进化是只读审计层。
本模块给三岗提供「可影响决策」的确定性提案接口，供 A/B 模拟题测试与单变量评估；默认不接线到主运行时
（XIAOYUAN_THREE_POSTS 开关另行预注册），避免未验证前扰动主链路。

口径：工程分类/规则/建议层，不宣称智能、觉悟、生命；所有输出带 reason 与 proposal_id，可审计可回滚。
"""
from __future__ import annotations

import hashlib
import re
from typing import Any, Dict, List, Sequence

ROUTES = ("code_sandbox", "search", "cloud_base", "no_tool")

_CODE = re.compile(r"(?i)(python|代码|函数|脚本|算法|实现|排序|bug|报错|单元测试|正则|sql|json|写一个|编程)")
_SEARCH = re.compile(r"(?i)(检索|搜索|查一下|查最新|官方文档|资料|新闻|政策|规定|依据|来源|引用|核实)")
_CLOUD = re.compile(r"(?i)(总结|归纳|计划|方案|分析|对比|评价|建议|写作|润色|翻译|提纲|复盘)")
_DIRECT = re.compile(r"^\s*(计算|算一下)?\s*[\d\s\+\-\*/×÷\(\)\.]+\s*([=＝?？]\s*)*$")


def _pid(*parts: str) -> str:
    return hashlib.sha256("|".join(parts).encode("utf-8")).hexdigest()[:12]


def hetu_propose(task_text: str, top_k: int = 3) -> List[Dict[str, Any]]:
    """河图 top-k 假设提案：给候选路由打分（不硬分类，允许后续改判）。

    返回按分数降序的 [{route, score, reason, proposal_id}]。
    """
    t = str(task_text or "")
    scores = []
    if _CODE.search(t):
        scores.append(("code_sandbox", 0.9, "code/math keyword"))
    if _SEARCH.search(t):
        scores.append(("search", 0.9, "retrieval keyword"))
    if _CLOUD.search(t):
        scores.append(("cloud_base", 0.75, "synthesis/plan keyword"))
    if _DIRECT.match(t):
        scores.append(("no_tool", 0.95, "pure arithmetic"))
    if not scores:
        scores.append(("cloud_base", 0.4, "default fallback"))
    # 次优候选（让决策层可改判/留退路）
    seen = {s[0] for s in scores}
    for r in ROUTES:
        if r not in seen:
            scores.append((r, 0.2, "secondary candidate"))
    scores.sort(key=lambda x: -x[1])
    out = [{"route": r, "score": s, "reason": why, "proposal_id": _pid("hetu", t[:32], r)}
           for r, s, why in scores[: max(1, top_k)]]
    return out


_POLICY_DEFAULT = {"clarify": False, "tool": "use", "style": "detailed", "switch_on_fail": False}


def yujia_policy(profile: Dict[str, Any] | None, task: Dict[str, Any] | None = None) -> Dict[str, Any]:
    """瑜伽应机策略：用户目标/约束/情绪/既往失败 → 改澄清、改工具、改话术、改换路。"""
    p = dict(profile or {})
    t = dict(task or {})
    constraints = [str(x) for x in (p.get("constraints") or t.get("constraints") or [])]
    pol = dict(_POLICY_DEFAULT)
    reasons = []
    if "must_clarify" in constraints or p.get("ambiguous"):
        pol["clarify"] = True
        reasons.append("ambiguous/must_clarify→先澄清")
    if "no_tool" in constraints or p.get("tool_forbidden"):
        pol["tool"] = "avoid"
        reasons.append("no_tool→不用工具")
    if "brief" in constraints or p.get("style") == "brief" or p.get("urgency") == "high":
        pol["style"] = "brief"
        reasons.append("brief/高紧急→简短")
    prior_fail = int(p.get("prior_failures") or t.get("prior_failures") or 0)
    if prior_fail >= 2:
        pol["switch_on_fail"] = True
        reasons.append("同策略失败≥2→换路")
    pol["reason"] = "；".join(reasons) if reasons else "无特殊约束→默认策略"
    pol["proposal_id"] = _pid("yujia", str(sorted(constraints)), str(p.get("style")), str(prior_fail))
    return pol


def evolution_decide(history: Sequence[Dict[str, Any]] | None, threshold: int = 2) -> Dict[str, Any]:
    """进化的可执行提案：同失败签名连续/累计 ≥ threshold → bypass/rollback/clear；成功 → keep。"""
    hist = list(history or [])
    if not hist:
        return {"action": "keep", "target": "", "reason": "无历史", "proposal_id": _pid("evo", "empty")}
    if hist[-1].get("ok"):
        return {"action": "keep", "target": str(hist[-1].get("signature") or ""),
                "reason": "最近一次成功→保持", "proposal_id": _pid("evo", "keep", str(hist[-1].get("signature")))}
    sig = str(hist[-1].get("signature") or "")
    same_fail = sum(1 for h in hist if (not h.get("ok")) and str(h.get("signature") or "") == sig)
    if sig and same_fail >= threshold:
        # 失败≥threshold：有过成功先例→rollback，否则 bypass 到 fallback
        had_success = any(h.get("ok") for h in hist if str(h.get("signature") or "") == sig)
        action = "rollback" if had_success else "bypass"
        return {"action": action, "target": sig,
                "reason": f"同签名失败 {same_fail}≥{threshold}→{action}",
                "proposal_id": _pid("evo", action, sig)}
    return {"action": "keep", "target": sig, "reason": f"同签名失败 {same_fail}<{threshold}→继续观察",
            "proposal_id": _pid("evo", "observe", sig)}


