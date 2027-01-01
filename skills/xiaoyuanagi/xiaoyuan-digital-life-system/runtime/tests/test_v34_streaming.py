# -*- coding: utf-8 -*-
"""v3.4 桌面流式输出单测：不改路由/门禁，只把同一段 7B 回答逐字显示。"""
from __future__ import annotations

import json

from xiaoyuan_brain.integrated_brain import IntegratedBrain, _StreamAnswerFilter
from xiaoyuan_brain.sevenb_kernel import OllamaInvoker


class _FakeStreamInvoker:
    def __init__(self, raw: str, chunks: list[str] | None = None):
        self.raw = raw
        self.chunks = chunks or [raw[i:i + 7] for i in range(0, len(raw), 7)]
        self.calls = 0

    def __call__(self, prompt, prefill="", max_new_tokens=None):
        self.calls += 1
        return self.raw

    def stream(self, prompt, prefill="", max_new_tokens=None, on_delta=None):
        self.calls += 1
        for c in self.chunks:
            if on_delta:
                on_delta(c)
        return self.raw


def _raw(route: str, answer: str) -> str:
    dec = {"route": route, "tools": [], "confidence": 0.8, "hedge": False,
           "stop": False, "risk": "low", "boundary_ok": True,
           "goal_aligned": True, "failure_mode": "none", "memory_write": ""}
    return "<DECISION>" + json.dumps(dec, ensure_ascii=False) + "</DECISION><ANSWER>" + answer + "</ANSWER>"


def test_stream_filter_emits_only_complete_answer_for_no_tool():
    got: list[str] = []
    f = _StreamAnswerFilter(got.append)
    raw = _raw("no_tool", "你好，我在。")
    for ch in raw:  # 单字符切分，覆盖标签跨块
        f.feed(ch)
    assert "".join(got) == "你好，我在。"
    assert "<ANSWER>" not in "".join(got) and "</AN" not in "".join(got)


def test_stream_filter_suppresses_cloud_route_draft():
    got: list[str] = []
    f = _StreamAnswerFilter(got.append)
    for ch in _raw("cloud", "本地草稿不应先显示"):
        f.feed(ch)
    assert got == []


def test_integrated_brain_act_stream_same_final_result():
    raw = _raw("no_tool", "流式回答与整段回答一致。")
    inv = _FakeStreamInvoker(raw)
    brain = IntegratedBrain(inv, version="v34-test", max_new_tokens=64,
                            template_profile="qwen3")
    got: list[str] = []
    out = brain.act({"prompt": "你好", "family": "chat"}, {}, [],
                    answer_delta_cb=got.append)
    assert out["answer"] == "流式回答与整段回答一致。"
    assert out["decision"]["route"] == "no_tool"
    assert out["streamed"] is True
    assert "".join(got) == out["answer"]
    assert inv.calls == 1

    # 无回调仍走原非流式路径
    inv2 = _FakeStreamInvoker(raw)
    brain2 = IntegratedBrain(inv2, version="v34-test", max_new_tokens=64,
                             template_profile="qwen3")
    out2 = brain2.act({"prompt": "你好", "family": "chat"}, {}, [])
    assert out2["answer"] == out["answer"] and out2["streamed"] is False


def test_ollama_stream_payload_and_stats(monkeypatch):
    captured = {}

    class _Resp:
        def __enter__(self):
            return self

        def __exit__(self, *a):
            return False

        def __iter__(self):
            chunks = ["<DECISION>", '{"route":"no_tool"}', "</DECISION>",
                      "<ANSWER>你", "好", "</ANSWER>"]
            for i, piece in enumerate(chunks):
                obj = {"message": {"role": "assistant", "content": piece}, "done": False}
                if i == len(chunks) - 1:
                    obj = {"message": {"role": "assistant", "content": piece}, "done": True,
                           "prompt_eval_count": 88, "eval_count": 6,
                           "eval_duration": 300_000_000, "load_duration": 10_000_000}
                yield (json.dumps(obj, ensure_ascii=False) + "\n").encode("utf-8")

    def fake_urlopen(req, timeout=None):
        captured["payload"] = json.loads(req.data.decode("utf-8"))
        return _Resp()

    monkeypatch.setattr("urllib.request.urlopen", fake_urlopen)
    inv = OllamaInvoker(warmup=False)
    inv.loaded = True
    inv.resolved_model = "xiaoyuan-qwen3-v6-q4mix:latest"
    inv.gpu_name = "Fake GPU"
    inv._ps_info = lambda: {}
    got: list[str] = []
    raw = inv.stream({"system": "S", "user": "U"}, max_new_tokens=32, on_delta=got.append)
    assert raw.endswith("</ANSWER>") and "".join(got) == raw
    assert captured["payload"]["stream"] is True
    assert captured["payload"]["think"] is False
    assert captured["payload"]["options"]["num_predict"] == 32
    assert inv.calls == 1 and inv.last_generated_tokens == 6
    assert inv.last_tokens_per_s == 20.0
    assert inv.last_first_token_s >= 0.0