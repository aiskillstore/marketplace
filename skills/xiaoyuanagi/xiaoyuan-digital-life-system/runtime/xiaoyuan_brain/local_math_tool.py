# -*- coding: utf-8 -*-
"""local_math_tool.py —— v7.37 本地数学词题确定性工具（S1）。

只根据题面显式数字与运算关系列式，使用 Decimal + AST 白名单求值；
不读取 gold_answer，不调用外脑。未覆盖题型可交给 7B 只输出算术表达式，
再由本地 safe_calc 执行；仍失败则返回 ok=False，由调用方回退普通路径。
"""
from __future__ import annotations

import ast
import re
from decimal import Decimal, InvalidOperation, getcontext
from typing import Any, Callable, Dict, Optional

getcontext().prec = 28

_CN_DIGIT = {"零": 0, "一": 1, "二": 2, "两": 2, "三": 3, "四": 4,
             "五": 5, "六": 6, "七": 7, "八": 8, "九": 9}


def _fmt_decimal(v: Decimal) -> str:
    if v == v.to_integral_value():
        return str(int(v))
    s = format(v.normalize(), "f")
    return s.rstrip("0").rstrip(".") if "." in s else s


def _eval_decimal_ast(node: ast.AST) -> Decimal:
    if isinstance(node, ast.Expression):
        return _eval_decimal_ast(node.body)
    if isinstance(node, ast.Constant) and isinstance(node.value, (int, float)):
        return Decimal(str(node.value))
    if isinstance(node, ast.UnaryOp) and isinstance(node.op, ast.USub):
        return -_eval_decimal_ast(node.operand)
    if isinstance(node, ast.UnaryOp) and isinstance(node.op, ast.UAdd):
        return _eval_decimal_ast(node.operand)
    if isinstance(node, ast.BinOp):
        a = _eval_decimal_ast(node.left)
        b = _eval_decimal_ast(node.right)
        if isinstance(node.op, ast.Add):
            return a + b
        if isinstance(node.op, ast.Sub):
            return a - b
        if isinstance(node.op, ast.Mult):
            return a * b
        if isinstance(node.op, ast.Div):
            if b == 0:
                raise ZeroDivisionError("division by zero")
            return a / b
        if isinstance(node.op, ast.Pow):
            if b != b.to_integral_value() or abs(int(b)) > 100:
                raise ValueError("unsupported exponent")
            if abs(a) > Decimal("1000000") and abs(int(b)) > 20:
                raise ValueError("base/exponent too large")
            return a ** int(b)
    raise ValueError("unsafe expression")


def safe_calc_decimal(expr: str) -> Optional[str]:
    s = str(expr or "").strip().strip("`")
    if not s:
        return None
    # 只允许数字、四则运算、幂、括号、空白；防止属性/变量/函数调用
    if not re.fullmatch(r"[0-9\.\+\-\*/\(\)\s\*]+", s):
        return None
    try:
        val = _eval_decimal_ast(ast.parse(s, mode="eval"))
        return _fmt_decimal(val)
    except (SyntaxError, ValueError, ZeroDivisionError, InvalidOperation, OverflowError):
        return None


def chinese_discount_to_decimal(token: str) -> Optional[Decimal]:
    token = str(token or "").strip().replace("折", "")
    if not token:
        return None
    if re.fullmatch(r"\d+(?:\.\d+)?", token):
        x = Decimal(token)
        return x / Decimal(100) if x > 10 else x / Decimal(10)
    if all(ch in _CN_DIGIT for ch in token):
        if len(token) == 1:
            return Decimal(_CN_DIGIT[token]) / Decimal(10)
        if len(token) == 2:
            return Decimal(_CN_DIGIT[token[0]]) / Decimal(10) + Decimal(_CN_DIGIT[token[1]]) / Decimal(100)
    return None


def _num(token: str) -> Decimal:
    return Decimal(str(token).strip())


def extract_arithmetic_expression(prompt: str) -> Optional[str]:
    """从题面抽取可直接求值的纯算术表达式（含中文幂次）。"""
    s = str(prompt or "")
    s = re.sub(r"(\d+(?:\.\d+)?)\s*的\s*(\d+(?:\.\d+)?)\s*次方", r"\1**\2", s)
    s = re.sub(r"(\d+(?:\.\d+)?)\s*的\s*平方", r"\1**2", s)
    s = re.sub(r"(\d+(?:\.\d+)?)\s*的\s*立方", r"\1**3", s)
    patterns = [
        r"(?<![A-Za-z0-9_])[\(]?\s*-?\d+(?:\.\d+)?(?:\s*(?:\*\*|[\+\-\*/])"
        r"\s*[\(]?\s*-?\d+(?:\.\d+)?\s*[\)]?)+\s*[\)]?",
        r"[\(]?\s*-?\d+(?:\.\d+)?(?:\s*(?:\*\*|[\+\-\*/])\s*[\(]?\s*-?\d+(?:\.\d+)?\s*[\)]?)+\s*[\)]?",
    ]
    valid = []
    for pat in patterns:
        for c in re.findall(pat, s):
            c = c.strip()
            if not any(op in c for op in ("+", "-", "*", "/")):
                continue
            v = safe_calc_decimal(c)
            if v is not None:
                valid.append((len(c), c, v))
    if not valid:
        return None
    valid.sort(key=lambda x: x[0], reverse=True)
    return valid[0][1]


def _res(answer: str, expr: str, method: str, **extra: Any) -> Dict[str, Any]:
    return {"ok": True, "answer": _fmt_decimal(_num(answer)), "expr": expr,
            "method": method, **extra}


def _solve_discount(p: str) -> Optional[Dict[str, Any]]:
    m = re.search(r"原价\s*(\d+(?:\.\d+)?)\s*元.*?打\s*([一二两三四五六七八九\d\.]+)\s*折", p)
    if not m:
        return None
    price = _num(m.group(1))
    disc = chinese_discount_to_decimal(m.group(2))
    if disc is None:
        return None
    val = price * disc
    expr = f"{price}*{_fmt_decimal(disc)}"
    # 可能还有“再打 X 折”
    m2 = re.search(r"再打\s*([一二两三四五六七八九\d\.]+)\s*折", p)
    if m2:
        d2 = chinese_discount_to_decimal(m2.group(1))
        if d2 is None:
            return None
        val *= d2
        expr += f"*{_fmt_decimal(d2)}"
    m3 = re.search(r"再减\s*(\d+(?:\.\d+)?)\s*元", p)
    if m3:
        val -= _num(m3.group(1))
        expr += f"-{_fmt_decimal(_num(m3.group(1)))}"
    return _res(val, expr, "discount")


def _solve_reading(p: str) -> Optional[Dict[str, Any]]:
    m = re.search(r"每天读\s*(\d+(?:\.\d+)?)\s*页.*?读了\s*(\d+(?:\.\d+)?)\s*天.*?还差\s*(\d+(?:\.\d+)?)\s*页", p)
    if not m:
        return None
    a, b, c = map(_num, m.groups())
    return _res(a * b + c, f"{a}*{b}+{c}", "reading_total")


def _solve_travel(p: str) -> Optional[Dict[str, Any]]:
    m = re.search(r"每小时行\s*(\d+(?:\.\d+)?)\s*千米.*?行驶\s*(\d+(?:\.\d+)?)\s*小时.*?还剩\s*(\d+(?:\.\d+)?)\s*千米", p)
    if not m:
        return None
    a, b, c = map(_num, m.groups())
    return _res(a * b + c, f"{a}*{b}+{c}", "travel_total")


def _solve_percentage(p: str) -> Optional[Dict[str, Any]]:
    m = re.search(r"某数的\s*(\d+(?:\.\d+)?)\s*%\s*是\s*(\d+(?:\.\d+)?)", p)
    if m:
        pct, part = map(_num, m.groups())
        if pct == 0:
            return None
        return _res(part / (pct / Decimal(100)), f"{part}/({pct}/100)", "percentage_base")
    m = re.search(r"(\d+(?:\.\d+)?)\s*的\s*(\d+(?:\.\d+)?)\s*%\s*是多少", p)
    if m:
        base, pct = map(_num, m.groups())
        return _res(base * pct / Decimal(100), f"{base}*{pct}/100", "percentage_part")
    return None


def _solve_rect_perimeter(p: str) -> Optional[Dict[str, Any]]:
    m = re.search(r"长方形长\s*(\d+(?:\.\d+)?)\s*厘米.*?宽\s*(\d+(?:\.\d+)?)\s*厘米.*?周长", p)
    if not m:
        return None
    l, w = map(_num, m.groups())
    return _res((l + w) * 2, f"({l}+{w})*2", "rect_perimeter")


def _solve_square_perimeter(p: str) -> Optional[Dict[str, Any]]:
    m = re.search(r"正方形.*?边长\s*(\d+(?:\.\d+)?)\s*厘米.*?周长", p)
    if not m:
        return None
    a = _num(m.group(1))
    return _res(a * 4, f"{a}*4", "square_perimeter")


def _solve_work_rate(p: str) -> Optional[Dict[str, Any]]:
    m = re.search(r"(\d+)\s*人\s*(\d+)\s*天.*?(\d+(?:\.\d+)?)\s*米.*?(\d+)\s*人\s*(\d+)\s*天", p)
    if not m:
        return None
    a, b, c, d, e = map(_num, m.groups())
    if a * b == 0:
        return None
    val = c / (a * b) * d * e
    return _res(val, f"{c}/({a}*{b})*{d}*{e}", "work_rate")


def _solve_km_to_m(p: str) -> Optional[Dict[str, Any]]:
    m = re.search(r"(\d+(?:\.\d+)?)\s*千米换算成米", p)
    if not m:
        return None
    a = _num(m.group(1))
    return _res(a * 1000, f"{a}*1000", "unit_km_m")


def _solve_consecutive(p: str) -> Optional[Dict[str, Any]]:
    m = re.search(r"连续三个整数的和是\s*(\d+)", p)
    if not m:
        return None
    s = int(m.group(1))
    if s % 3 != 0:
        return None
    return _res(_num(str(s // 3 + 1)), f"{s}/3+1", "consecutive_max")


def _solve_purchase_remainder(p: str) -> Optional[Dict[str, Any]]:
    m = re.search(r"用\s*(\d+(?:\.\d+)?)\s*元买\s*(\d+)\s*本单价\s*(\d+(?:\.\d+)?)\s*元", p)
    if not m:
        return None
    cash, n, price = map(_num, m.groups())
    return _res(cash - n * price, f"{cash}-{n}*{price}", "purchase_remaining")


def _solve_average(p: str) -> Optional[Dict[str, Any]]:
    m = re.search(r"(\d+(?:\.\d+)?)\s*[、,，]\s*(\d+(?:\.\d+)?)\s*[、,，]\s*(\d+(?:\.\d+)?)\s*三个数的平均数", p)
    if not m:
        return None
    a, b, c = map(_num, m.groups())
    return _res((a + b + c) / 3, f"({a}+{b}+{c})/3", "average3")


def _solve_unit_price(p: str) -> Optional[Dict[str, Any]]:
    m = re.search(r"(\d+)\s*件(?:商品)?共\s*(\d+(?:\.\d+)?)\s*元.*?每件多少元", p)
    if not m:
        return None
    n, total = map(_num, m.groups())
    if n == 0:
        return None
    return _res(total / n, f"{total}/{n}", "unit_price")


_PATTERNS = [
    _solve_discount, _solve_reading, _solve_travel, _solve_percentage,
    _solve_rect_perimeter, _solve_square_perimeter, _solve_work_rate,
    _solve_km_to_m, _solve_consecutive, _solve_purchase_remainder,
    _solve_average, _solve_unit_price,
]


def solve_math_word(prompt: str, *, plan_fn: Optional[Callable[[str], str]] = None,
                    allow_llm_plan: bool = False) -> Dict[str, Any]:
    p = str(prompt or "")
    expr = extract_arithmetic_expression(p)
    if expr:
        v = safe_calc_decimal(expr)
        if v is not None:
            return {"ok": True, "answer": v, "expr": expr, "method": "direct_expr"}
    for fn in _PATTERNS:
        r = fn(p)
        if r:
            return r
    if allow_llm_plan and plan_fn is not None:
        q = ("请把下面的应用题只转换成一个 Python 算术表达式，不要计算，不要解释，"
             "不要输出代码块，只输出表达式。遇到百分数写成 /100，遇到折写成小数乘法。题目：\n" + p)
        last_err = ""
        for attempt in range(2):
            try:
                raw = str(plan_fn(q if attempt == 0 else q + "\n上次错误：" + last_err) or "")
            except Exception as exc:  # noqa: BLE001
                raw = ""
                last_err = f"{type(exc).__name__}: {exc}"
            m = re.search(r"[-+*/().\d\s\*]+", raw)
            cand = m.group(0).strip() if m else ""
            if cand:
                v = safe_calc_decimal(cand)
                if v is not None:
                    return {"ok": True, "answer": v, "expr": cand,
                            "method": f"llm_plan_attempt{attempt + 1}"}
                last_err = "表达式无法安全求值"
            else:
                last_err = "没有输出可解析的表达式"
        return {"ok": False, "answer": "", "expr": "", "method": "llm_plan_failed",
                "error": last_err}
    return {"ok": False, "answer": "", "expr": "", "method": "no_pattern"}