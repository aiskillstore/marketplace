# -*- coding: utf-8 -*-
"""v3.3 快速本地后端（Ollama/GGUF 热推理）单测；不依赖真实 Ollama 服务。"""
from __future__ import annotations

import pytest

from xiaoyuan_brain.chat_agent import ChatAgent
from xiaoyuan_brain.sevenb_kernel import OllamaInvoker


def _fake_server(captured: dict):
    def _http(method, path, payload=None, timeout_s=None):
        captured.setdefault("calls", []).append((method, path, payload))
        if path == "/api/tags":
            return {"models": [{"name": "xiaoyuan-qwen3-v6-q4mix:latest"}]}
        if path == "/api/ps":
            return {"models": [{"name": "xiaoyuan-qwen3-v6-q4mix:latest",
                                "size": 4_900_000_000, "size_vram": 4_900_000_000,
                                "context_length": 2048}]}
        if path == "/api/chat":
            return {
                "message": {"role": "assistant", "content": '<DECISION>{"route":"no_tool","tools":[],"confidence":0.8,"hedge":false,"stop":false,"risk":"low","boundary_ok":true,"goal_aligned":true,"failure_mode":"none","memory_write":""}</DECISION><ANSWER>我在。</ANSWER>'},
                "done_reason": "stop",
                "prompt_eval_count": 120,
                "eval_count": 80,
                "eval_duration": 1_600_000_000,
                "load_duration": 20_000_000,
            }
        if path == "/api/generate":
            return {"done": True}
        return {}
    return _http


def test_ollama_invoker_payload_and_stats(monkeypatch):
    cap: dict = {}
    inv = OllamaInvoker(warmup=False)
    monkeypatch.setattr(inv, "_http_json", _fake_server(cap))
    monkeypatch.setattr(inv, "_detect_gpu_name", staticmethod(lambda: "Fake RTX GPU"))
    inv.load()
    assert inv.loaded and inv.resolved_model == "xiaoyuan-qwen3-v6-q4mix:latest"
    assert inv.gpu_name == "Fake RTX GPU" and inv.gpu_percent == 100.0

    out = inv({"system": "S", "user": "U"}, max_new_tokens=128)
    assert out.startswith("<DECISION>") and "<ANSWER>我在。</ANSWER>" in out
    chat = [c for c in cap["calls"] if c[1] == "/api/chat"][-1]
    payload = chat[2]
    assert payload["model"] == "xiaoyuan-qwen3-v6-q4mix:latest"
    assert payload["messages"] == [{"role": "system", "content": "S"},
                                   {"role": "user", "content": "U"}]
    assert payload["think"] is False
    assert payload["stream"] is False
    assert payload["options"]["num_gpu"] == 99
    assert payload["options"]["num_ctx"] == 2048
    assert payload["options"]["num_predict"] == 128
    assert inv.calls == 1
    assert inv.last_generated_tokens == 80
    assert inv.last_tokens_per_s == 50.0
    assert inv.last_prompt_tokens == 120

    inv.unload()
    gen = [c for c in cap["calls"] if c[1] == "/api/generate"][-1]
    assert gen[2]["keep_alive"] == 0 and not inv.loaded


def test_ollama_invoker_warmup_and_missing_model(monkeypatch):
    cap: dict = {}
    inv = OllamaInvoker(warmup=True)
    monkeypatch.setattr(inv, "_http_json", _fake_server(cap))
    monkeypatch.setattr(inv, "_detect_gpu_name", staticmethod(lambda: "Fake GPU"))
    inv.load()
    assert inv.loaded and inv.calls == 0  # 预热不算正式推理
    chat = [c for c in cap["calls"] if c[1] == "/api/chat"][-1]
    assert chat[2]["options"]["num_predict"] == 1
    assert inv.warmup_s >= 0

    inv2 = OllamaInvoker(warmup=False)

    def _no_models(method, path, payload=None, timeout_s=None):
        if path == "/api/tags":
            return {"models": []}
        return {}

    monkeypatch.setattr(inv2, "_http_json", _no_models)
    with pytest.raises(RuntimeError, match="ollama_model_missing"):
        inv2.load()
    assert not inv2.loaded and "ollama_model_missing" in inv2.last_error


def test_chat_agent_explicit_ollama_backend_raises_without_fallback(tmp_path, monkeypatch):
    class _Boom:
        def __init__(self, *a, **k):
            raise RuntimeError("ollama_unreachable: test")

    monkeypatch.setattr("xiaoyuan_brain.chat_agent.OllamaInvoker", _Boom)
    agent = ChatAgent(tmp_path, state_dir=tmp_path / "state", backend="ollama")
    with pytest.raises(RuntimeError, match="ollama_unreachable"):
        agent.load()
    assert agent.load_error and "ollama_unreachable" in agent.load_error
    assert agent.backend_used == "" and not agent.loaded


def test_chat_agent_auto_records_ollama_error_when_fallback_missing(tmp_path, monkeypatch):
    class _Boom:
        def __init__(self, *a, **k):
            raise RuntimeError("ollama_model_missing: test")

    monkeypatch.setattr("xiaoyuan_brain.chat_agent.OllamaInvoker", _Boom)
    agent = ChatAgent(tmp_path, state_dir=tmp_path / "state", backend="auto",
                      adapter=tmp_path / "missing_adapter")
    with pytest.raises(FileNotFoundError):
        agent.load()
    assert "ollama_model_missing" in agent.ollama_error
    assert "ollama_model_missing" in agent.load_error