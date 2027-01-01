# -*- coding: utf-8 -*-
"""v6.2：外脑总预算封顶（白皮书 2.0 第 4.2 节第 2 条：timeout≤60 / fallback 1 / ChatAgent 30–45s 本地兜底）。"""
from __future__ import annotations

import json
import time

import pytest
import requests

import xiaoyuan_brain.cerebrum_tool as ct


def _mk_tool(tmp_path, **over):
    cfg = {"api_key": "x", "base_url": "http://127.0.0.1:9/v1", "model": "m0",
           "fallback_models": ["f1", "f2", "f3"], "fallback_models_max": 1,
           "timeout": 60, "total_timeout": 2}
    cfg.update(over)
    p = tmp_path / "cfg.json"
    p.write_text(json.dumps(cfg), encoding="utf-8")
    return ct.CerebrumTool(cfg_path=p)


def test_chat_total_budget_caps_and_limits_fallback(tmp_path, monkeypatch):
    tool = _mk_tool(tmp_path)
    seen = []

    def fake_post(url, headers=None, json=None, timeout=None, **kw):
        seen.append((json.get("model"), timeout))
        raise requests.exceptions.ReadTimeout("stall")

    monkeypatch.setattr(requests, "post", fake_post)
    t0 = time.time()
    content, latency, err = tool._chat([{"role": "user", "content": "hi"}], 32)
    elapsed = time.time() - t0
    assert content == ""
    assert err
    assert elapsed <= 4.5, f"budget not enforced: {elapsed:.1f}s"
    models = [m for m, _ in seen]
    assert "m0" in models and "f2" not in models, f"fallback_models_max=1 not honoured: {models}"
    for _, to in seen:
        assert to[1] <= 60 and to[0] <= 8


def test_stream_total_budget_caps(tmp_path, monkeypatch):
    tool = _mk_tool(tmp_path)

    def fake_post(url, headers=None, json=None, timeout=None, stream=None, **kw):
        raise requests.exceptions.ReadTimeout("stall")

    monkeypatch.setattr(requests, "post", fake_post)
    t0 = time.time()
    r = tool.propose_text_stream("hi", max_tokens=16)
    elapsed = time.time() - t0
    assert r["ok"] is False
    assert elapsed <= 4.5, f"stream budget not enforced: {elapsed:.1f}s"
    assert r["latency_s"] <= 4.5


def test_per_request_timeout_is_capped_by_remaining_budget(tmp_path, monkeypatch):
    tool = _mk_tool(tmp_path, total_timeout=5, timeout=60)
    tos = []

    def fake_post(url, headers=None, json=None, timeout=None, **kw):
        tos.append(timeout)
        raise requests.exceptions.ReadTimeout("stall")

    monkeypatch.setattr(requests, "post", fake_post)
    tool._chat([{"role": "user", "content": "hi"}], 8)
    assert tos and all(t[1] <= 5.5 for t in tos), tos