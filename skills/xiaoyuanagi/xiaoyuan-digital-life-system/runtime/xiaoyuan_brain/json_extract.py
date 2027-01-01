# -*- coding: utf-8 -*-
"""json_extract.py —— v7.1：7B 输出 JSON 的运行时容错解析（从 text 里抽出第一个平衡括号 JSON 对象）。

背景（v7.0 2h 长程 + v7.1 P2 bench attempt-1 实测）：
  7B 经常把合法 JSON 包在 ```json 围栏或“该请求符合硬约束，输出 JSON：”前言里 → 严格 json.loads(text) 直接判非法；
  失败率从 B 72% → C 0.7% 的主因不是模型不会写 JSON，而是包装文本 + 截断。
本模块只做“文本 → 对象”的容错抽取（string-aware 平衡花括号扫描），不修补内容、不猜字段、不评对错：
  * 抽不到平衡对象 / json.loads 仍失败 → 返回 (None, err)，由调用方决定重试或降级，绝不伪造合法。
"""
from __future__ import annotations

import json
from typing import Any, Dict, Tuple


def extract_json_obj(raw: Any) -> Tuple[Any, str]:
    """返回 (obj, err)。err 为空串表示成功。"""
    s = str(raw or "")
    start = s.find("{")
    if start < 0:
        return None, "no '{' found"
    depth = 0
    in_str = False
    esc = False
    for i in range(start, len(s)):
        ch = s[i]
        if in_str:
            if esc:
                esc = False
            elif ch == "\\":
                esc = True
            elif ch == '"':
                in_str = False
            continue
        if ch == '"':
            in_str = True
        elif ch == "{":
            depth += 1
        elif ch == "}":
            depth -= 1
            if depth == 0:
                cand = s[start:i + 1]
                try:
                    return json.loads(cand), ""
                except Exception as exc:  # noqa: BLE001
                    return None, str(exc)[:80]
    return None, "unbalanced braces (truncated?)"


def is_valid_json_text(raw: Any) -> Dict[str, Any]:
    obj, err = extract_json_obj(raw)
    return {"ok": obj is not None, "error": err, "obj": obj}


__all__ = ["extract_json_obj", "is_valid_json_text"]