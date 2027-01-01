# -*- coding: utf-8 -*-
"""v3.6 集成后 ChatAgent 修复单测（mock 7B/外脑 + 真 LocalCodeSandbox CPU 执行，不加载 7B 权重）。"""
from __future__ import annotations

import json
from pathlib import Path
from types import SimpleNamespace

import pytest

from xiaoyuan_brain.chat_agent import ChatAgent
from xiaoyuan_brain.ollama_runtime import detect_base_url_library
from xiaoyuan_brain.tools import LocalCodeSandbox


def _make_agent(tmp_path: Path) -> ChatAgent:
    return ChatAgent(root_dir=Path(__file__).resolve().parents[1], state_dir=tmp_path / "st",
                     ollama_model="xiaoyuan-qwen3-v5healthy-q5all")


def _stub_local_stream(agent: ChatAgent, captured: dict):
    def _fake(text, seeds, on_delta=None, extra_context="", extra_sys=""):
        captured["extra_context"] = extra_context
        return {"reply": "计算结果为 21199，来自沙箱 stdout。" if "21199" in extra_context else "本地回答",
                "first_token_s": 0.5, "latency_s": 1.2, "tokens_per_s": 40.0}
    agent._stream_local_direct = _fake  # type: ignore[attr-defined]


def test_code_and_answer_real_sandbox_strips_fullwidth_period(tmp_path: Path):
    agent = _make_agent(tmp_path)
    sandbox = LocalCodeSandbox(timeout_s=15)
    rt = SimpleNamespace(runtime=SimpleNamespace(sandbox=sandbox),
                         brain=SimpleNamespace(act=lambda *a, **k: {"answer": "print(43 * 17 * 29)。\n"}))
    agent.runtime = rt  # type: ignore[assignment]
    cap: dict = {}
    _stub_local_stream(agent, cap)
    out = agent._code_and_answer(rt, "43 名学生每人 17 道做 29 天一共多少", [], {}, None)
    assert out["code_passed"] is True
    assert out["code_retry_used"] is False
    assert out["answer_source"] == "tool_result"
    assert out["unverified"] is False
    assert "21199" in out["code_stdout"]
    assert "21199" in out["reply"]


def test_code_and_answer_retries_once_after_stderr_then_succeeds(tmp_path: Path):
    agent = _make_agent(tmp_path)
    calls = {"n": 0, "act": 0}

    class _Sbx:
        def run_script(self, code):
            calls["n"] += 1
            if calls["n"] == 1:
                return {"passed": False, "exit_code": 1, "stdout": "", "stderr": "SyntaxError: bad"}
            return {"passed": True, "exit_code": 0, "stdout": "21199\n", "stderr": ""}

    def _act(*a, **k):
        calls["act"] += 1
        return {"answer": "print('fixed')" if calls["act"] > 1 else "bad("}

    rt = SimpleNamespace(runtime=SimpleNamespace(sandbox=_Sbx()),
                         brain=SimpleNamespace(act=_act))
    agent.runtime = rt  # type: ignore[assignment]
    cap: dict = {}
    _stub_local_stream(agent, cap)
    out = agent._code_and_answer(rt, "43 乘 17 乘 29 精确计算", [], {}, None)
    assert calls["n"] == 2 and calls["act"] == 2
    assert out["code_passed"] is True and out["code_retry_used"] is True
    assert "SyntaxError" in out["code_first_stderr"]
    assert out["answer_source"] == "tool_result"


def test_code_and_answer_persistent_fail_arithmetic_no_fake_tool_result(tmp_path: Path):
    agent = _make_agent(tmp_path)
    sbx = SimpleNamespace(run_script=lambda c: {"passed": False, "exit_code": 1, "stdout": "", "stderr": "boom"})
    rt = SimpleNamespace(runtime=SimpleNamespace(sandbox=sbx), brain=SimpleNamespace(act=lambda *a, **k: {"answer": "x="}))
    agent.runtime = rt  # type: ignore[assignment]
    agent.load_history = lambda limit=6: []  # type: ignore[attr-defined]
    def _cloud(runtime, text, ctx_block, seeds, state_dict, goal, on_delta=None):
        return {"reply": "外脑核算 43 乘 17 等于 731。", "route": "cloud", "unverified": False, "best_effort": False}
    agent._cloud_with_sign = _cloud  # type: ignore[attr-defined]
    out = agent._code_and_answer(rt, "请精确计算 43 乘以 17 等于多少", [], {}, None)
    assert out["code_passed"] is False
    assert out["sandbox_verified"] is False and out["route"] == "cloud"
    assert out["answer_source"] != "tool_result"
    assert out["code_fallback_reason"] == "sandbox_failed_or_empty_output_after_retry"


def test_code_and_answer_empty_stdout_retries_print_and_guards_wrong_summary(tmp_path: Path):
    agent = _make_agent(tmp_path)
    calls = {"n": 0}

    class _Sbx:
        def run_script(self, code):
            calls["n"] += 1
            if calls["n"] == 1:
                return {"passed": True, "exit_code": 0, "stdout": "", "stderr": ""}
            return {"passed": True, "exit_code": 0, "stdout": "21199\n", "stderr": ""}

    rt = SimpleNamespace(runtime=SimpleNamespace(sandbox=_Sbx()),
                         brain=SimpleNamespace(act=lambda *a, **k: {"answer": "print(43*17*29)"}))
    agent.runtime = rt  # type: ignore[assignment]
    agent._stream_local_direct = (  # type: ignore[attr-defined]
        lambda text, seeds, on_delta=None, extra_context="", extra_sys="":
        {"reply": "全班一共做了 20513 道题。", "first_token_s": 0.2})
    out = agent._code_and_answer(rt, "43 名学生每人 17 道做 29 天一共多少题", [], {}, None)
    assert calls["n"] == 2 and out["code_retry_used"] is True
    assert out["code_passed"] is True and out["answer_source"] == "tool_result"
    assert out["summary_guard_corrected"] is True and "21199" in out["reply"]


def test_code_and_answer_persistent_fail_derivation_falls_back_to_cloud_sign(tmp_path: Path):
    agent = _make_agent(tmp_path)
    sbx = SimpleNamespace(run_script=lambda c: {"passed": False, "exit_code": 1, "stdout": "", "stderr": "boom"})
    rt = SimpleNamespace(runtime=SimpleNamespace(sandbox=sbx), brain=SimpleNamespace(act=lambda *a, **k: {"answer": "bad("}))
    agent.runtime = rt  # type: ignore[assignment]
    agent.load_history = lambda limit=6: []  # type: ignore[attr-defined]
    def _cloud(runtime, text, ctx_block, seeds, state_dict, goal, on_delta=None):
        return {"reply": "这是链式法则的真实推导正文……", "route": "cloud", "best_effort": False}
    agent._cloud_with_sign = _cloud  # type: ignore[attr-defined]
    out = agent._code_and_answer(rt, "请推导微分同胚下切向量变换的链式法则", [], {}, None)
    assert out["code_passed"] is False
    assert out["reply"].startswith("这是链式法则")
    assert out["code_fallback_reason"] == "sandbox_failed_or_empty_output_after_retry"
    assert out["route"] == "cloud"


def test_detect_base_url_library_no_cross_port_confusion():
    assert detect_base_url_library("http://127.0.0.1:11439") == "unknown"


def _mk_ad(root: Path, name: str) -> Path:
    p = root / "models" / name
    p.mkdir(parents=True, exist_ok=True)
    (p / "adapter_model.safetensors").write_bytes(b"x")
    return p


def test_chatagent_init_uses_selected_adapter_and_blocks_poison(tmp_path: Path):
    _mk_ad(tmp_path, "integrated_adapter_v5_qwen3")
    ad = _mk_ad(tmp_path, "integrated_adapter_v6_calib")
    sel_p = tmp_path / "models" / "selected_adapter.json"
    sel_p.write_text(json.dumps({"adapter_path": str(ad), "ollama_model": "m-calib-q5"}), encoding="utf-8")
    a = ChatAgent(tmp_path, state_dir=tmp_path / "s1", backend="transformers")
    assert a.adapter_path == ad.resolve()
    assert a.ollama_model == "m-calib-q5"
    assert a.health()["selected_adapter_source"] == "selected_adapter.adapter_path"

    poison = _mk_ad(tmp_path, "integrated_adapter_v6_seed768")
    sel_p.write_text(json.dumps({"adapter_name": poison.name, "ollama_model": "m-x"}), encoding="utf-8")
    b = ChatAgent(tmp_path, state_dir=tmp_path / "s2", backend="transformers")
    assert b.adapter_path.name == "integrated_adapter_v5_qwen3"
    assert b.health()["poison_adapter_blocked"]
