# -*- coding: utf-8 -*-
"""local_logic_tool.py —— v7.37 本地逻辑规则工具（S2）。

在 v7.36 的 solve_logic 基础上补常见题型：日期推算、两队计数、握手/组合、
简单真假话。只依据题面显式条件推理，返回 None 表示不处理（交给 7B）。
"""
from __future__ import annotations

import re
from typing import Any, Dict, List, Optional

from .flex_tools_v736 import solve_logic as _base_solve_logic

_WEEK = ["星期一", "星期二", "星期三", "星期四", "星期五", "星期六", "星期日"]
_CN_DAY = {"一": 1, "二": 2, "三": 3, "四": 4, "五": 5, "六": 6, "日": 7, "天": 7}


def _day_name(idx: int) -> str:
    return _WEEK[idx % 7]


def _solve_day_offset_v1(p: str) -> Optional[str]:
    """v7.37 旧口径：今天+再过N天 / 昨天→今天。"""
    m = re.search(r"(?:今天|如果今天是)\s*星期([一二三四五六日天]).*?再过\s*(\d+)\s*天.*?星期几", p)
    if m:
        idx = _CN_DAY[m.group(1)] - 1
        return _day_name(idx + int(m.group(2)))
    m = re.search(r"(?:今天|如果今天是)\s*星期([一二三四五六日天]).*?(\d+)\s*天后.*?星期几", p)
    if m:
        idx = _CN_DAY[m.group(1)] - 1
        return _day_name(idx + int(m.group(2)))
    m = re.search(r"昨天是星期([一二三四五六日天]).*?今天是星期几", p)
    if m:
        return _day_name(_CN_DAY[m.group(1)])
    return None


def _solve_day_offset(p: str) -> Optional[str]:
    """v7.38 覆盖今天/昨天/前天/明天/后天 + 目标日/再过N天 的星期推算。"""
    m = re.search(r"(今天|昨天|前天|明天|后天)(?:是)?星期([一二三四五六日天])", p)
    if not m:
        return None
    base_word, day_ch = m.group(1), m.group(2)
    idx = _CN_DAY[day_ch] - 1
    # 先把已知日换算成“今天”的星期下标
    today_idx = {
        "今天": idx,
        "昨天": idx + 1,
        "前天": idx + 2,
        "明天": idx - 1,
        "后天": idx - 2,
    }[base_word]
    rest = p[m.end():]
    # 目标：今天/昨天/前天/明天/后天 是星期几（允许省略“是”）
    mt = re.search(r"(今天|昨天|前天|明天|后天)(?:是)?星期几", rest)
    if mt:
        off = {"今天": 0, "昨天": -1, "前天": -2, "明天": 1, "后天": 2}[mt.group(1)]
        return _day_name(today_idx + off)
    # 目标：再过 N 天 / N 天后 是星期几
    mn = re.search(r"(?:再过|过)\s*(\d+)\s*天.*?星期几", rest)
    if not mn:
        mn = re.search(r"(\d+)\s*天后.*?星期几", rest)
    if mn:
        return _day_name(today_idx + int(mn.group(1)))
    return None


def _solve_queue_both_ends_v1(p: str) -> Optional[str]:
    return _solve_queue_both_ends_core(p, allow_front_back=False)


def _solve_queue_both_ends(p: str, allow_front_back: bool = True) -> Optional[str]:
    if allow_front_back:
        m = re.search(r"(\d+)\s*个人排成一(?:队|排|行|列).*?小明前面有\s*(\d+)\s*人.*?后面有(?:几|多少)人", p)
        if m:
            n, front = int(m.group(1)), int(m.group(2))
            if 0 <= front < n:
                return str(n - front - 1)
    return _solve_queue_both_ends_core(p, allow_front_back=False)


def _solve_queue_both_ends_core(p: str, allow_front_back: bool = False) -> Optional[str]:
    m = re.search(r"(\d+)\s*个人排成一排.*?从左(?:边|往右)?数.*?第\s*(\d+).*?从右.*?第\s*(\d+)", p)
    if m:
        n, left, right = map(int, m.groups())
        return str(n - left + 1) if right == n - left + 1 and False else None
    # 给左位置和右位置，求总人数
    m = re.search(r"从左(?:边|往右)?数.*?第\s*(\d+).*?从右(?:边|往左)?数.*?第\s*(\d+).*?一共(?:有)?几人", p)
    if m:
        return str(int(m.group(1)) + int(m.group(2)) - 1)
    # 给总人数和左位置，求右位置
    m = re.search(r"(\d+)\s*个人排成一排.*?从左(?:边|往右)?数.*?第\s*(\d+).*?从右(?:边|往左)?数.*?第几", p)
    if m:
        n, left = int(m.group(1)), int(m.group(2))
        return str(n - left + 1)
    # 给总人数和右位置，求左位置
    m = re.search(r"(\d+)\s*个人排成一排.*?从右(?:边|往左)?数.*?第\s*(\d+).*?从左(?:边|往右)?数.*?第几", p)
    if m:
        n, right = int(m.group(1)), int(m.group(2))
        return str(n - right + 1)
    return None


def _solve_handshake(p: str) -> Optional[str]:
    m = re.search(r"(\d+)\s*(?:个人|人).*?每两人(?:之间)?握一次手", p)
    if m:
        n = int(m.group(1))
        return str(n * (n - 1) // 2)
    m = re.search(r"(\d+)\s*(?:个人|人).*?每两人(?:之间)?比赛一场", p)
    if m:
        n = int(m.group(1))
        return str(n * (n - 1) // 2)
    return None


def _solve_same_color_guarantee(p: str, extended: bool = True) -> Optional[str]:
    m = re.search(r"袋中有\s*(\d+)\s*个红球和\s*(\d+)\s*个蓝球.*?保证(?:摸出)?(?:有)?两个(?:球)?颜色相同", p)
    if m:
        # 两种颜色，最坏先各摸 1 个，再摸 1 个必同色
        return "3"
    m = re.search(r"袋中有\s*(\d+)\s*个红球和\s*(\d+)\s*个蓝球.*?保证有红球", p)
    if m:
        return str(int(m.group(2)) + 1)
    if extended:
        m = re.search(r"袋中有\s*(\d+)\s*个红球和\s*(\d+)\s*个蓝球.*?保证有蓝球", p)
        if m:
            return str(int(m.group(1)) + 1)
    return None


def _solve_truth_general(p: str) -> Optional[str]:
    if "只有一人说真话" not in p and "只有一个人说真话" not in p and "只有一人说假话" not in p:
        return None
    people = []
    for ch in re.findall(r"[甲乙丙丁]", p):
        if ch not in people:
            people.append(ch)
    quotes = re.findall(r"“([^”]+)”", p)
    speakers = re.findall(r"([甲乙丙丁])说", p)
    if len(people) < 2 or len(quotes) < len(people):
        return None
    people = people[:len(quotes)] if len(quotes) <= 4 else people[:4]
    stmts = []
    if len(speakers) >= len(quotes):
        stmts = list(zip(speakers, quotes))[:len(people)]
    else:
        stmts = [(people[i], quotes[i]) for i in range(min(len(people), len(quotes)))]
    want_true = "只有一人说真话" in p or "只有一个人说真话" in p
    want_false = "只有一人说假话" in p
    if not (want_true or want_false):
        return None

    def eval_stmt(q: str, truth: Dict[str, bool], culprit: Optional[str]) -> Optional[bool]:
        q = q.strip()
        if "在说谎" in q and "都" not in q:
            m = re.match(r"(.+?)在说谎", q)
            if not m:
                return None
            a = m.group(1).strip()[-1]
            return not truth.get(a, False)
        if "都在说谎" in q:
            m = re.match(r"(.+?)和(.+?)都?在说谎", q)
            if not m:
                return None
            a, b = m.group(1).strip()[-1], m.group(2).strip()[-1]
            return (not truth.get(a, False)) and (not truth.get(b, False))
        if "是说谎" in q or "说假话" in q:
            m = re.match(r"(.+?)(?:是)?(?:在)?说(?:谎|假话)", q)
            if m:
                a = m.group(1).strip()[-1]
                return not truth.get(a, False)
        if "说真话" in q:
            a = q.strip()[0]
            if a in truth:
                return truth[a]
        if culprit is not None:
            if q.endswith("做的") or q.endswith("干的"):
                m = re.match(r"是?(.+?)做的$", q) or re.match(r"是?(.+?)干的$", q)
                if m:
                    return culprit == m.group(1).strip()[-1]
            if q == "是我做的" or q == "是我干的":
                return None  # 需按说话人处理，下面特判
        return None

    # 优先处理“谁做的”类型
    if "谁做的" in p or "是谁做的" in p:
        for culprit in people:
            vals = []
            ok = True
            for sp, q in stmts:
                if q.strip() in ("是我做的", "是我干的"):
                    v = culprit == sp
                elif q.strip() in ("不是我做的", "不是我干的"):
                    v = culprit != sp
                elif re.match(r"是(.+?)(?:做的|干的)$", q.strip()):
                    v = culprit == re.match(r"是(.+?)(?:做的|干的)$", q.strip()).group(1).strip()[-1]
                else:
                    v = eval_stmt(q, {x: True for x in people}, culprit)
                if v is None:
                    ok = False
                    break
                vals.append((sp, bool(v)))
            if not ok:
                continue
            if want_true and sum(1 for _, v in vals if v) == 1:
                return culprit
            if want_false and sum(1 for _, v in vals if not v) == 1:
                return culprit
        return None

    # 谁真谁假
    sols = []
    for truth in people:
        truth_map = {x: (x == truth) if want_true else (x != truth) for x in people}
        ok = True
        for sp, q in stmts:
            v = eval_stmt(q, truth_map, None)
            if v is None or bool(v) != truth_map.get(sp, False):
                ok = False
                break
        if ok:
            sols.append(truth)
    if len(sols) == 1:
        if "谁说真话" in p or "谁说的是真话" in p:
            return sols[0]
        if "谁说假话" in p or "谁说的是假话" in p:
            return sols[0]
    return None


def solve_logic(task: Dict[str, Any], prompt: Optional[str] = None,
                extended: bool = True) -> Optional[str]:
    p = str(prompt if prompt is not None else (task.get("prompt") or ""))
    v = _base_solve_logic(task)
    if v is not None:
        return v
    day_fn = _solve_day_offset if extended else _solve_day_offset_v1
    queue_fn = _solve_queue_both_ends if extended else _solve_queue_both_ends_v1
    for fn in (day_fn, queue_fn, _solve_handshake,
               lambda q: _solve_same_color_guarantee(q, extended=extended),
               _solve_truth_general):
        r = fn(p)
        if r is not None:
            return r
    return None