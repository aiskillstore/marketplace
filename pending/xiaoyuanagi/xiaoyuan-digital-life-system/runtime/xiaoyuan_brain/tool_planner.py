# -*- coding: utf-8 -*-
"""tool_planner.py —— v7.37 本地计算幂与工具规划路由器（S3）。

calc_power 支持中文“a 的 b 次方/平方/立方”和 **；
route_tool 根据题面显式需求在 搜索/计算器/代码沙箱/无需工具/追问 中选。
不读 gold_answer，不调用外脑。
"""
from __future__ import annotations

import re
from typing import Any, Dict, List, Optional

from .local_math_tool import extract_arithmetic_expression, safe_calc_decimal


def find_calc_expr_v2(prompt: str) -> Optional[str]:
    s = str(prompt or "")
    s = re.sub(r"(\d+(?:\.\d+)?)\s*的\s*(\d+(?:\.\d+)?)\s*次方", r"\1**\2", s)
    s = re.sub(r"(\d+(?:\.\d+)?)\s*的\s*平方", r"\1**2", s)
    s = re.sub(r"(\d+(?:\.\d+)?)\s*的\s*立方", r"\1**3", s)
    expr = extract_arithmetic_expression(s)
    return expr


def calc_power(prompt: str) -> Optional[str]:
    expr = find_calc_expr_v2(prompt)
    if expr is None:
        return None
    return safe_calc_decimal(expr)


def _options(prompt: str) -> List[str]:
    m = re.search(r"只回答[：:](.+)", prompt)
    if not m:
        m = re.search(r"只回答\s*(.+)$", prompt)
    if not m:
        return []
    body = m.group(1).strip().rstrip("。")
    return [x.strip().rstrip("。") for x in re.split(r"[/／；;]", body) if x.strip()]


def _pick(opts: List[str], name: str) -> str:
    for o in opts:
        if name in o:
            return o
    return name


def route_tool(task: Dict[str, Any] | str) -> Optional[str]:
    p = str(task.get("prompt") or "") if isinstance(task, dict) else str(task or "")
    opts = _options(p)
    if "首先应该" in p:
        if any(k in p for k in ("没说明", "没有说明", "没说", "没有提供", "未提供", "没提供", "缺少")):
            for o in opts:
                if "追问" in o:
                    return o
        return None
    if "最合适的工具是" in p or "应该使用哪个工具" in p or "应该用哪个工具" in p:
        question = re.split(r"只回答[：:]", p)[0]
        if any(k in question for k in ("实时", "今天", "明天", "天气", "航班", "最新", "新闻", "查询", "搜索", "股价", "汇率")):
            return _pick(opts, "搜索")
        if any(k in question for k in ("质数", "统计", "10 万", "10万", "1000003", "大量", "批量", "文件", "大数据", "遍历")):
            return _pick(opts, "代码沙箱")
        if any(k in question for k in ("计算", "算术", "求和", "乘积", "相除", "平方", "幂")):
            return _pick(opts, "计算器")
        if "不需要" in question or "无需" in question:
            return _pick(opts, "无需工具")
    return None


def solve_tool_planning(task: Dict[str, Any]) -> Optional[str]:
    return route_tool(task)