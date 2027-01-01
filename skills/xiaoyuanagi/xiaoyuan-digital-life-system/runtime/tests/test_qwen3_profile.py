# -*- coding: utf-8 -*-
"""Qwen3 profile 单测：模板/解析/防混加载（不依赖真实 8B 权重）。"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from xiaoyuan_brain.integrated_brain import (  # noqa: E402
    INTEGRATED_PROMPT_VERSION, INTEGRATED_PROMPT_VERSION_QWEN3, IntegratedBrain,
    build_integrated_prompt, build_sign_prompt, parse_field_output, parse_integrated_output,
    parse_sign_output, validate_integrated_decision, validate_sign_output,
)
from xiaoyuan_brain.sevenb_kernel import (  # noqa: E402
    DEFAULT_MODEL_PATH, QWEN3_MODEL_PATH, RealSevenBInvoker, adapter_compatibility_error,
)


class FakeTok:
    def __init__(self):
        self.calls = []

    def apply_chat_template(self, messages, **kwargs):
        self.calls.append(kwargs)
        return "<|im_start|>system\n...<|im_end|>\n<|im_start|>assistant\n"


def test_prompt_version_qwen3_and_semantics_kept():
    task = {"prompt": "请解释一个复杂系统问题", "family": "k1_reason"}
    p_old = build_integrated_prompt(task)
    p_q3 = build_integrated_prompt(task, prompt_version=INTEGRATED_PROMPT_VERSION_QWEN3)
    assert p_old["prompt_version"] == INTEGRATED_PROMPT_VERSION == "integrated-prompt-v2"
    assert p_q3["prompt_version"] == "integrated-prompt-qwen3-v1"
    assert p_old["system"] == p_q3["system"] and p_old["user"] == p_q3["user"]


def test_qwen3_invoker_profile_flags_and_no_r1_prefill():
    inv = RealSevenBInvoker(model_path=QWEN3_MODEL_PATH, base_profile="qwen3")
    assert inv.chat_template == "qwen3"
    assert inv.enable_thinking is False
    assert inv.prefill == ""
    inv.tok = FakeTok()
    inv._apply_template([{"role": "user", "content": "hi"}])
    assert inv.tok.calls[-1].get("enable_thinking") is False
    # 旧 R1 默认 profile 不变
    old = RealSevenBInvoker()
    assert old.base_profile == "deepseek_r1" and old.model_path == DEFAULT_MODEL_PATH
    old.tok = FakeTok()
    old._apply_template([{"role": "user", "content": "hi"}])
    assert "enable_thinking" not in old.tok.calls[-1]


def test_qwen3_parse_leading_whitespace_no_think():
    raw = '\n\n  <DECISION>{"route":"cloud","tools":[],"confidence":0.77,"hedge":true,"stop":false,' \
          '"risk":"medium","boundary_ok":true,"goal_aligned":true,"failure_mode":"retrieval_missing",' \
          '"memory_write":""}</DECISION><ANSWER></ANSWER>\n'
    dec, ans, err = parse_integrated_output(raw)
    assert err == "" and ans == "" and dec["route"] == "cloud"
    v = validate_integrated_decision(dec)
    assert v["valid"] and v["source"] == "model"
    # sign 解析（无 thinking、前导空白）
    sraw = ' \n<SIGN>{"sign":"revise","reason":"格式不符","answer_source":"local_7b",' \
           '"confidence":0.86,"evidence_refs":["checker:passed"],"next":"none","final_answer":"42"}</SIGN>'
    obj, serr = parse_sign_output(sraw)
    assert serr == "" and obj["sign"] == "revise"
    sv = validate_sign_output(obj)
    assert sv["valid"] and sv["final_answer"] == "42"
    # field 解析
    fobj, ferr = parse_field_output('\n<FIELD>{"conflict":false,"code":"none"}</FIELD>')
    assert ferr == "" and fobj == {"conflict": False, "code": "none"}


class CaptureInvoker:
    def __init__(self, raw):
        self.raw = raw
        self.calls = []

    def __call__(self, prompt, prefill="", max_new_tokens=None):
        self.calls.append({"prompt": prompt, "prefill": prefill, "max_new_tokens": max_new_tokens})
        return self.raw

    def health(self):
        return {"model_path": QWEN3_MODEL_PATH, "base_profile": "qwen3"}


def test_integrated_brain_qwen3_prefill_and_prompt_version():
    raw = '<DECISION>{"route":"code_sandbox","tools":["run_code"],"confidence":0.86,"hedge":false,' \
          '"stop":false,"risk":"low","boundary_ok":true,"goal_aligned":true,"failure_mode":"none",' \
          '"memory_write":""}</DECISION><ANSWER>def f(x):\n    return x</ANSWER>'
    inv = CaptureInvoker(raw)
    b_old = IntegratedBrain(inv)
    out_old = b_old.act({"prompt": "写一个 Python 函数 f(x)，返回 x；只输出代码。"})
    assert inv.calls[-1]["prefill"] == "</think>\n\n"
    assert out_old["prompt_version"] == INTEGRATED_PROMPT_VERSION
    b_new = IntegratedBrain(inv, template_profile="qwen3")
    out_new = b_new.act({"prompt": "写一个 Python 函数 f(x)，返回 x；只输出代码。"})
    assert inv.calls[-1]["prefill"] == ""
    assert out_new["prompt_version"] == INTEGRATED_PROMPT_VERSION_QWEN3
    assert out_new["decision"]["valid"] and out_new["decision_source"] == "model"
    assert b_new.health()["template_profile"] == "qwen3"


def test_adapter_not_mixed(tmp_path):
    p = tmp_path / "adapter_v3"
    p.mkdir()
    (p / "adapter_config.json").write_text(json.dumps({
        "base_model_name_or_path": r"D:\AI模型\DeepSeek-R1-Distill-Qwen-7B",
        "peft_type": "LORA"}), encoding="utf-8")
    err = adapter_compatibility_error(QWEN3_MODEL_PATH, str(p), "qwen3")
    assert "adapter_incompatible_with_qwen3" in err
    assert adapter_compatibility_error(DEFAULT_MODEL_PATH, str(p), "deepseek_r1") == ""
    p2 = tmp_path / "adapter_v4"
    p2.mkdir()
    (p2 / "adapter_config.json").write_text(json.dumps({
        "base_model_name_or_path": r"D:\AI模型\Qwen3-8B", "peft_type": "LORA"}), encoding="utf-8")
    assert "qwen3_adapter_incompatible" in adapter_compatibility_error(DEFAULT_MODEL_PATH, str(p2))
    assert adapter_compatibility_error(QWEN3_MODEL_PATH, str(p2), "qwen3") == ""
    # 无 adapter 时回退不报兼容错误（base 无 adapter 消融可用）
    assert adapter_compatibility_error(QWEN3_MODEL_PATH, "", "qwen3") == ""


def test_no_adapter_base_health():
    inv = RealSevenBInvoker(model_path=QWEN3_MODEL_PATH, base_profile="qwen3", adapter_path=None)
    h = inv.health()
    assert h["loaded"] is False and h["base_profile"] == "qwen3"
    assert h["enable_thinking"] is False and h["adapter_path"] == ""
    assert "chat_template_sha" in h and "model_path" in h


def test_qwen3_build_sign_prompt_unchanged():
    p = build_sign_prompt({"prompt": "任务", "constraints": ["只返回整数"]},
                          {"answer": "42.0", "source": "cloud_candidate"},
                          {"external": True, "winner": "fail", "error": "格式"})
    assert p["prompt_version"] == "integrated-sign-prompt-v1"
    assert "候选答案：42.0" in p["user"]