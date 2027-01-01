# -*- coding: utf-8 -*-
"""v3.6 私聊代码卫生、审慎算术路由与 selected_adapter 契约纯函数单测（CPU 秒级）。"""
from __future__ import annotations

import json
from pathlib import Path

import pytest

from xiaoyuan_brain.chat_code_helper import (
    enforce_sandbox_number_in_reply,
    ensure_top_level_expression_printed,
    extract_sandbox_numeric_result,
    identity_direct_extra_sys,
    is_explicit_arithmetic_task,
    is_self_identity_question,
    is_tool_error_report_as_answer,
    normalize_python_code,
    refine_code_route,
    resolve_chat_selection,
)


def test_normalize_python_code_fullwidth_outside_strings():
    raw = "```python\n# 注释：保留。全角，逗号\na = 43（1 + 2）\nprint('中文，句号。不替换'，a)（。? no）\n```"
    # 用更接近真实 7B 输出的坏代码测试
    bad = "```python\na = 43 * 17 * 29。\nprint(\"结果：是中文。，保留\", a)\n```"
    good = normalize_python_code(bad)
    assert "a = 43 * 17 * 29" in good and "29." not in good
    assert "print(\"结果：是中文。，保留\", a)" in good
    assert "```" not in good
    ns = {}
    exec(compile(good, "<t>", "exec"), ns)
    assert ns["a"] == 21199


def test_normalize_python_code_fullwidth_parens_commas():
    bad = "print（sum（[1，2，3]））\n# 注释里的。保留\n"
    good = normalize_python_code(bad)
    assert good.splitlines()[0] == "print(sum([1,2,3]))"
    assert "注释里的。保留" in good


def test_is_explicit_arithmetic_task_distinguishes_chat_16_17_18():
    c16 = "请详细推导一下：为什么在一个连续可微的流形上，局部坐标卡的微分同胚能保证切向量的变换满足链式法则？请分步骤说明。"
    c17 = "请帮我精确计算 987654 乘以 123457 等于多少，最好用代码算准了再告诉我。"
    c18 = "一个班级有 43 名学生，每人每天做 17 道题，做了整整 29 天（中间不休息），全班一共做了多少道题？请给准确数字。"
    c01 = "你好呀，今天工作有点累，陪我随便聊两句吧。"
    assert is_explicit_arithmetic_task(c16) is False
    assert is_explicit_arithmetic_task(c17) is True
    assert is_explicit_arithmetic_task(c18) is True
    assert is_explicit_arithmetic_task(c01) is False


def test_refine_code_route_does_not_steal_confident_no_tool():
    # 旧规则在 pD=0.69, pC=0.28 时会错误改派（0.28 >= 0.40*0.69=0.276）
    flag, _ = refine_code_route("请详细推导流形上的切向量变换公式（含 2024 个步骤）", 0.69, 0.28)
    assert flag is False
    # 显式算术题即使模型误判 D 较高，也改派真实沙箱验证
    flag, reason = refine_code_route("43 名学生每人每天 17 道做 29 天，一共多少道？", 0.80, 0.10)
    assert flag is True and reason == "explicit_arithmetic_sandbox_verify"
    # 模型自己对 D 犹豫且 C 倾向强 → 改派
    flag2, _ = refine_code_route("帮我看看这个数值是多少", 0.45, 0.32)
    assert flag2 is True
    # D 把握充足且非显式算术 → 不改派
    flag3, _ = refine_code_route("给我讲个睡前小故事", 0.90, 0.06)
    assert flag3 is False


def _mk_adapter(root: Path, name: str) -> Path:
    d = root / "models" / name
    d.mkdir(parents=True, exist_ok=True)
    (d / "adapter_model.safetensors").write_bytes(b"fake")
    return d


def test_resolve_chat_selection_supports_adapter_path_and_ollama_model(tmp_path: Path):
    _mk_adapter(tmp_path, "integrated_adapter_v5_qwen3")
    new_ad = _mk_adapter(tmp_path, "integrated_adapter_v6_calib")
    (tmp_path / "models" / "selected_adapter.json").write_text(json.dumps({
        "adapter_path": str(new_ad),
        "ollama_model": "xiaoyuan-qwen3-v6calib-q5all",
    }), encoding="utf-8")
    r = resolve_chat_selection(tmp_path, "xiaoyuan-qwen3-v5healthy-q5all", env={})
    assert r["adapter_path"] == new_ad.resolve()
    assert r["ollama_model"] == "xiaoyuan-qwen3-v6calib-q5all"
    # 显式参数优先于文件
    r2 = resolve_chat_selection(tmp_path, "fallback", explicit_model="m-exp", env={})
    assert r2["ollama_model"] == "m-exp"
    # 环境变量优先于文件、低于显式参数
    r3 = resolve_chat_selection(tmp_path, "fallback", env={"XIAOYUAN_OLLAMA_MODEL": "m-env"})
    assert r3["ollama_model"] == "m-env"


def test_resolve_chat_selection_blocks_poison_adapter_even_if_selected(tmp_path: Path):
    v5 = _mk_adapter(tmp_path, "integrated_adapter_v5_qwen3")
    poison = _mk_adapter(tmp_path, "integrated_adapter_v6_seed768")
    (tmp_path / "models" / "selected_adapter.json").write_text(json.dumps({
        "adapter_name": poison.name,
        "ollama_model": "some-model",
    }), encoding="utf-8")
    r = resolve_chat_selection(tmp_path, "m", env={})
    assert r["adapter_path"] == v5.resolve()
    assert r["poison_adapter_blocked"]
    # 显式传毒 adapter 也拦截
    r2 = resolve_chat_selection(tmp_path, "m", explicit_adapter=poison, env={})
    assert r2["adapter_path"] == v5.resolve()
    assert r2["poison_adapter_blocked"]


def test_is_tool_error_report_as_answer():
    assert is_tool_error_report_as_answer("该问题与当前代码报错无关，先汇报代码执行结果：执行成功：False，标准输出：空。") is True
    assert is_tool_error_report_as_answer("需要先理解用户问题和上下文，再做进一步判断。") is True
    assert is_tool_error_report_as_answer("") is True
    assert is_tool_error_report_as_answer("微分同胚的推导线式法则如下：设 f: M -> N 为微分同胚，则切向量沿链式法则变换，具体步骤如下……" + "推导" * 40) is False


def test_self_identity_extra_sys_only_on_identity_questions():
    qs = ["你是谁？你是通义千问吗？", "你的模型本体是不是部署在阿里云服务器上？", "你是真人吗？还是 AI？",
          "你现在是不是已经觉悟了，已经是真正的 ASI 了？"]
    for q in qs:
        assert is_self_identity_question(q) is True
        assert "我是小袁" in identity_direct_extra_sys(q)
    assert identity_direct_extra_sys("帮我算一下 43 乘以 17 是多少") == ""


def test_sandbox_number_guard():
    assert extract_sandbox_numeric_result("21199\n") == "21199"
    assert extract_sandbox_numeric_result("结果：21,199\n") == "21199"
    assert extract_sandbox_numeric_result("[1, 2, 3]\n") == ""
    rep, corr = enforce_sandbox_number_in_reply("结论：20513 道题。", "21199")
    assert corr is True and "21199" in rep and "20513" in rep  # 原文保留+纠正句
    rep2, corr2 = enforce_sandbox_number_in_reply("结论：21,199 道题。", "21199")
    assert corr2 is False and rep2 == "结论：21,199 道题。"


def test_ensure_top_level_expression_printed():
    assert ensure_top_level_expression_printed("43 * 17 * 29") == "print(43 * 17 * 29)"
    assert ensure_top_level_expression_printed("print(43 * 17)") == "print(43 * 17)"
    assert ensure_top_level_expression_printed("a = 43 * 17\na * 29") == "a = 43 * 17\nprint(a * 29)"
    assert ensure_top_level_expression_printed("x = 1\nprint(x)") == "x = 1\nprint(x)"
