# -*- coding: utf-8 -*-
"""local_format_tool.py —— v7.37 严格格式与显式指令确定性工具（S5）。

只在题面明确要求格式/显式变换时工作：日期补零、括号字符序列、JSON 字段、
重复/倒序/替换；不读 gold_answer，不改写语义。返回 None 时由 7B 处理。
"""
from __future__ import annotations

import json
import re
from typing import Any, Dict, Optional

from .flex_tools_v736 import (
    format_compliant as _base_format_compliant,
    postprocess_answer as _base_postprocess_answer,
)
from .local_math_tool import safe_calc_decimal

_NUM_WORDS = {
    0: "zero", 1: "one", 2: "two", 3: "three", 4: "four", 5: "five",
    6: "six", 7: "seven", 8: "eight", 9: "nine", 10: "ten",
    11: "eleven", 12: "twelve", 13: "thirteen", 14: "fourteen",
    15: "fifteen", 16: "sixteen", 17: "seventeen", 18: "eighteen",
    19: "nineteen", 20: "twenty", 30: "thirty", 40: "forty",
    50: "fifty", 60: "sixty", 70: "seventy", 80: "eighty", 90: "ninety",
}

_CHAR_MAP = {
    "左方括号": "[", "右方括号": "]", "左中括号": "[", "右中括号": "]",
    "左圆括号": "(", "右圆括号": ")", "左括号": "(", "右括号": ")",
    "左花括号": "{", "右花括号": "}", "星号": "*", "小于号": "<",
    "等于号": "=", "大于号": ">", "井号": "#", "问号": "?", "感叹号": "!",
    "加号": "+", "减号": "-", "斜杠": "/", "反斜杠": "\\", "下划线": "_",
    "点号": ".", "句号": "。", "逗号": ",", "冒号": ":",
}


def _solve_json(prompt: str) -> Optional[str]:
    if "JSON" not in prompt and "json" not in prompt:
        return None
    if "不要代码块" not in prompt:
        return None
    pairs = re.findall(r"字段\s*([A-Za-z_][A-Za-z0-9_]*)\s*为\s*([^，。；;\n]+)", prompt)
    if not pairs:
        return None
    obj = {}
    for k, raw in pairs:
        v = raw.strip().strip("“”\"'`")
        if v in ("true", "false", "null"):
            obj[k] = {"true": True, "false": False, "null": None}[v]
        elif re.fullmatch(r"-?\d+", v):
            obj[k] = int(v)
        elif re.fullmatch(r"-?\d+\.\d+", v):
            obj[k] = float(v)
        else:
            obj[k] = v
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":"))


def _solve_date(prompt: str) -> Optional[str]:
    m = re.search(r"把\s*(\d{4})-(\d{1,2})-(\d{1,2})\s*写成[“\"]([^”\"]+)[”\"]格式", prompt)
    if not m:
        return None
    y, mo, d = m.group(1), int(m.group(2)), int(m.group(3))
    fmt = m.group(4)
    parts = []
    for tok in [x for x in re.split(r"[/\-]", fmt) if x]:
        if "年" in tok:
            parts.append(y.zfill(4))
        elif "月" in tok:
            parts.append(str(mo).zfill(2))
        elif "日" in tok or "天" in tok:
            parts.append(str(d).zfill(2))
        else:
            return None
    sep = "/" if "/" in fmt else ("-" if "-" in fmt else "")
    if not sep:
        return None
    return sep.join(parts)


_CN_NUM = {"零": 0, "一": 1, "二": 2, "两": 2, "三": 3, "四": 4,
           "五": 5, "六": 6, "七": 7, "八": 8, "九": 9, "十": 10}


def _to_int(tok: str) -> int:
    tok = str(tok).strip()
    if tok.isdigit():
        return int(tok)
    return _CN_NUM.get(tok, 0)


def _solve_char_sequence(prompt: str) -> Optional[str]:
    if "不要空格" not in prompt:
        return None
    m = re.search(r"请输出\s*[一二两三四五六七八九十\d]+\s*个字符[:：]\s*(.+)", prompt)
    if not m:
        m = re.search(r"请输出\s*[一二两三四五六七八九十\d]+\s*个字符\s*(.+)", prompt)
    if not m:
        return None
    body = m.group(1)
    for stop in ("，不要空格", ",不要空格", "。", "，只回答", ",只回答"):
        if stop in body:
            body = body.split(stop)[0]
    toks = [x.strip() for x in re.split(r"[、,，；;\s]+", body) if x.strip()]
    if not toks:
        return None
    out = []
    for tok in toks:
        if tok in _CHAR_MAP:
            out.append(_CHAR_MAP[tok])
        elif len(tok) == 1 and not re.match(r"[\u4e00-\u9fff]", tok):
            out.append(tok)
        else:
            return None
    return "".join(out)


def _solve_number_word(prompt: str) -> Optional[str]:
    m = re.search(r"英文单词[，,]\s*表示数字\s*(\d+)", prompt)
    if not m:
        return None
    n = int(m.group(1))
    return _NUM_WORDS.get(n)


def _solve_repeat(prompt: str) -> Optional[str]:
    m = re.search(r"把(?:单词|字符串)\s*([A-Za-z]+)\s*(?:改成首字母大写|的首字母大写|首字母大写).*?连续写\s*(\d+)\s*次", prompt)
    if not m:
        return None
    word, n = m.group(1), int(m.group(2))
    cap = word[:1].upper() + word[1:]
    # “改成首字母大写，并把该单词连续写 N 次”是重复整个单词；
    # “的首字母大写后连续写 N 次”是重复首字母（v7.35 dev 既有口径）。
    if "该单词" in prompt or "整个单词" in prompt or "单词本身" in prompt:
        return cap * n
    return word[:1].upper() * n


def _solve_reverse(prompt: str) -> Optional[str]:
    m = re.search(r"请倒序输出字符串\s*([A-Za-z0-9]+)\s*的最后\s*([一二两三四五六七八九十\d]+)\s*个字符", prompt)
    if m:
        s, k = m.group(1), _to_int(m.group(2))
        return s[-k:][::-1] if k > 0 else None
    m = re.search(r"先取字符串\s*([A-Za-z0-9]+)\s*的前\s*([一二两三四五六七八九十\d]+)\s*个字符，再把这\s*(?:[一二两三四五六七八九\d]+)?\s*个?字符倒序", prompt)
    if m:
        s, k = m.group(1), _to_int(m.group(2))
        return s[:k][::-1] if k > 0 else None
    return None


def _solve_replace(prompt: str) -> Optional[str]:
    m = re.search(r"把句子[“\"]([^”\"]+)[”\"]中的[“\"]([^”\"]+)[”\"]替换为[“\"]([^”\"]+)[”\"]", prompt)
    if m:
        return m.group(1).replace(m.group(2), m.group(3))
    return None


def solve_instruction(task: Dict[str, Any]) -> Optional[str]:
    """确定性解显式格式/变换题；返回 None 表示交给 7B。"""
    p = str(task.get("prompt") or "")
    for fn in (_solve_json, _solve_date, _solve_char_sequence, _solve_number_word,
               _solve_repeat, _solve_reverse, _solve_replace):
        v = fn(p)
        if v is not None:
            return v
    return None


_SUBSCRIPT_MAP = str.maketrans("₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎", "0123456789+-=()")


def normalize_unicode_subscripts(text: str) -> str:
    """把 Unicode 下标数字/符号归一为 ASCII，例如 H₂O -> H2O。"""
    return str(text or "").translate(_SUBSCRIPT_MAP)


def postprocess_answer(task: Dict[str, Any], answer: str, unicode_norm: bool = False,
                       english_word_compound: bool = False, english_word_concat: bool = False) -> str:
    ans = str(answer or "").strip()
    if not ans:
        return ans
    prompt = str(task.get("prompt") or "")
    # 显式格式题优先用确定性题面解析
    det = solve_instruction({"prompt": prompt})
    if det is not None:
        return normalize_unicode_subscripts(det) if unicode_norm else det
    base = _base_postprocess_answer(task, ans, english_word_compound=english_word_compound,
                                    english_word_concat=english_word_concat)
    # 日期回答补零（如 5/2/2027 -> 05/02/2027）按题面格式再处理
    det_date = _solve_date(prompt)
    if det_date is not None:
        return normalize_unicode_subscripts(det_date) if unicode_norm else det_date
    # 数字题：若答案是 "expr = n" 或纯表达式，按左侧表达式复算一次
    if re.search(r"只(?:回答|输出)(?:最终)?数字", prompt):
        m = re.search(r"([0-9\.\+\-\*/\(\)\s\*]+)\s*=\s*-?\d+(?:\.\d+)?", ans)
        if m:
            v = safe_calc_decimal(m.group(1))
            if v is not None:
                return v
        if re.search(r"[\+\-\*/]", ans):
            v = safe_calc_decimal(ans.strip("= "))
            if v is not None:
                return v
    return normalize_unicode_subscripts(base) if unicode_norm else base


def format_compliant(task: Dict[str, Any], answer: str) -> bool:
    p = str(task.get("prompt") or "")
    det = solve_instruction({"prompt": p})
    if det is not None:
        return str(answer or "").strip() == det.strip()
    if _solve_date(p) is not None:
        return bool(re.fullmatch(r"\d{2}/\d{2}/\d{4}", str(answer or "").strip()))
    return _base_format_compliant(task, answer)