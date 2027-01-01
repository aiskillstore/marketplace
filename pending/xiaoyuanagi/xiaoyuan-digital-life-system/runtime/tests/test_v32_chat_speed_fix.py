# -*- coding: utf-8 -*-
"""v3.2 桌面端慢修复：GPU 环境纠正 + generate 显式 use_cache。"""
from __future__ import annotations

import torch

from xiaoyuan_brain.device_env import configure_local_gpu_env
from xiaoyuan_brain.sevenb_kernel import RealSevenBInvoker


def test_configure_gpu_env_overrides_minus_one():
    env = {"CUDA_VISIBLE_DEVICES": "-1"}
    info = configure_local_gpu_env(env)
    assert env["CUDA_VISIBLE_DEVICES"] == "0"
    assert info["forced"] is True and info["before"] == "-1" and info["after"] == "0"


def test_configure_gpu_env_empty_and_existing_and_cpu_mode():
    env = {}
    assert configure_local_gpu_env(env)["forced"] is True
    assert env["CUDA_VISIBLE_DEVICES"] == "0"

    env2 = {"CUDA_VISIBLE_DEVICES": "1"}
    info = configure_local_gpu_env(env2)
    assert env2["CUDA_VISIBLE_DEVICES"] == "1" and info["forced"] is False

    env3 = {"CUDA_VISIBLE_DEVICES": "-1", "XIAOYUAN_CHAT_DEVICE": "cpu"}
    info = configure_local_gpu_env(env3)
    assert env3["CUDA_VISIBLE_DEVICES"] == "-1"
    assert info["mode"] == "cpu" and info["forced"] is False


class _FakeTok:
    eos_token_id = 0
    chat_template = ""

    def apply_chat_template(self, messages, **kwargs):
        return "prompt"

    def __call__(self, text, **kwargs):
        class _Batch(dict):
            def to(self, device):
                return self
        return _Batch(input_ids=torch.tensor([[1, 2, 3]]))

    def decode(self, tokens, skip_special_tokens=True):
        return "ok"


class _FakeModel:
    device = "cpu"

    def __init__(self):
        self.kwargs = None

    def generate(self, **kwargs):
        self.kwargs = kwargs
        return torch.tensor([[1, 2, 3, 4, 5]])


def test_real_invoker_passes_use_cache_true(monkeypatch):
    monkeypatch.setattr(torch.cuda, "is_available", lambda: False)
    inv = RealSevenBInvoker(base_profile="qwen3")
    inv.loaded = True
    inv.tok = _FakeTok()
    inv.model = _FakeModel()
    out = inv("你好")
    assert out == "ok"
    assert inv.model.kwargs.get("use_cache") is True
    assert inv.last_prompt_tokens == 3
    assert inv.last_generated_tokens == 2
    assert inv.last_tokens_per_s > 0