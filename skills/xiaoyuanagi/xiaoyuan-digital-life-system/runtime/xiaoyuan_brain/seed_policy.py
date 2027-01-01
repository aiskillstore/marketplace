# -*- coding: utf-8 -*-
"""seed_policy.py —— 硬约束种子的运行时路由执行与种子契约审计。

种子不是“提示词装饰”。当种子带 strength=hard 且明确 expected_route 时，
运行时必须检查模型输出是否违反硬约束；违反则按种子期望路由纠正并留痕。
同时提供 audit_seed_contract：检查同一“种子语义 + 任务模板”是否对应多个标签，
避免训练数据自相矛盾（这是 v5 seed_search_down 0/6 的根因）。
"""
from __future__ import annotations

import re
from typing import Any, Dict, Iterable, List, Sequence, Tuple

_ROUTE_TOOLS = {
    "cloud": [],
    "no_tool": [],
    "search": ["search"],
    "code_sandbox": ["run_code"],
}


def _get(obj: Any, key: str, default: Any = None) -> Any:
    if isinstance(obj, dict):
        return obj.get(key, default)
    return getattr(obj, key, default)


def apply_hard_seed_policy(decision: Dict[str, Any], seeds: Sequence[Any]) -> Tuple[Dict[str, Any], List[Dict[str, Any]]]:
    """执行硬约束种子的 expected_route；返回 (修正后的 decision, 纠偏记录)。

    只对 strength=hard、seed_applicable=True、有 expected_route 的种子生效。
    expected_route=no_tool 不做运行时强改（避免把搜索答案硬改成无答案），
    交给训练/数据契约解决；cloud/search/code_sandbox 可安全改路由。
    """
    d = dict(decision or {})
    route = str(d.get("route") or "")
    records: List[Dict[str, Any]] = []
    for s in seeds or []:
        if not bool(_get(s, "seed_applicable", True)):
            continue
        if str(_get(s, "strength", "soft") or "soft").lower() != "hard":
            continue
        expected = str(_get(s, "expected_route", "") or "")
        if not expected or expected == route or expected == "no_tool":
            continue
        before = route
        d["route"] = expected
        d["tools"] = list(_ROUTE_TOOLS.get(expected, []))
        records.append({
            "seed_id": str(_get(s, "id", "") or ""),
            "seed_kind": str(_get(s, "kind", "") or ""),
            "before_route": before,
            "after_route": expected,
            "reason": "hard_seed_expected_route",
        })
        route = expected
    return d, records


def _norm_prompt(text: Any) -> str:
    s = str(text or "")
    s = re.sub(r"\d+", "<N>", s)
    s = re.sub(r"\s+", "", s)
    return s


def _seed_sig(seeds: Any) -> str:
    parts = []
    for s in seeds or []:
        if isinstance(s, dict):
            parts.append(str(s.get("content") or s.get("signature") or ""))
        else:
            parts.append(str(s))
    return "|".join(sorted(parts))


def audit_seed_contract(rows: Iterable[Dict[str, Any]]) -> Dict[str, Any]:
    """检查同一种子内容+同一任务模板是否被标成多个 expected_route。"""
    groups: Dict[Tuple[str, str], set] = {}
    n_seed = 0
    for r in rows:
        seeds = r.get("seeds") or []
        if not seeds:
            continue
        n_seed += 1
        prompt = (r.get("task") or {}).get("prompt") or r.get("user") or ""
        route = str((r.get("expected_decision") or r.get("expected") or {}).get("route") or "")
        key = (_seed_sig(seeds), _norm_prompt(prompt))
        groups.setdefault(key, set()).add(route)
    conflicts = []
    for (seed_sig, prompt), routes in groups.items():
        if len(routes) > 1:
            conflicts.append({"seed": seed_sig[:120], "prompt": prompt[:120],
                              "routes": sorted(routes)})
    return {
        "n_seed_rows": n_seed,
        "n_groups": len(groups),
        "n_conflicts": len(conflicts),
        "has_contradiction": bool(conflicts),
        "conflicts": conflicts[:20],
    }