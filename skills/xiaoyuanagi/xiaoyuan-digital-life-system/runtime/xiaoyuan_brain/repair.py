# -*- coding: utf-8 -*-
"""修复提示词与输出清洗（本地 7B 1B 短修复专用）。

训练与推理共用同一套 build_repair_prompt，避免 prompt 漂移。
"""
from __future__ import annotations

import re

REPAIR_PROMPT_VERSION = "repair-prompt-v1"
REPAIR_SYSTEM = (
    "你是小袁本地7B短修复器。只输出修复后的完整 Python 代码（函数或类），"
    "不超过600字。只输出代码，不要解释、不要Markdown围栏、不要测试。"
)


def build_repair_prompt(task_prompt: str, failing_code: str, error: str, hint: str = "") -> str:
    err = str(error or "").strip()
    if len(err) > 360:
        err = err[-360:]
    hint = str(hint or "").strip() or "只修导致测试失败的逻辑，保持函数名和参数不变。"
    return (
        f"任务：{str(task_prompt).strip()}\n"
        f"失败代码：\n{str(failing_code).strip()}\n"
        f"错误：\n{err}\n"
        f"修复提示：{hint}\n"
        "只输出修复后的完整 Python 代码。"
    )


def clean_repair_output(text: str) -> str:
    """从 7B 输出里尽量提取纯 Python 代码；不截断代码（截断会破坏语义）。"""
    t = str(text or "").strip()
    t = re.sub(r"<think>.*?</think>", "", t, flags=re.S | re.I).strip()
    # v6.1：prefill/流式残片可能以孤立 </think> 开头，不清掉会让代码首行变成 "</think>" 而 SyntaxError
    t = re.sub(r"^(?:</think>\s*)+", "", t, flags=re.I).strip()
    m = re.search(r"```(?:python|py)?\s*\n(.*?)```", t, re.S | re.I)
    if m:
        t = m.group(1).strip()
    else:
        t = re.sub(r"^```(?:python|py)?\s*", "", t, flags=re.I)
        t = re.sub(r"\s*```$", "", t)
    lines = t.splitlines()
    start = 0
    for i, ln in enumerate(lines):
        if re.match(r"^\s*(def |class |import |from |@)", ln):
            start = i
            break
    lines = lines[start:]
    out = []
    for ln in lines:
        if re.match(r"^\s*(说明|解释|注意|测试|用法|示例)[:：]", ln):
            break
        out.append(ln.rstrip())
    return "\n".join(out).strip()