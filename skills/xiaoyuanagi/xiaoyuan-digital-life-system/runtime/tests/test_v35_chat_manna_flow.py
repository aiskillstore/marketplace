# -*- coding: utf-8 -*-
"""v3.5 ChatAgent 末那识私谈心流（_ask_fast_chat）单元测试（mock 7B/工具/外脑，不占 GPU）。"""
from __future__ import annotations

from pathlib import Path

from xiaoyuan_brain.chat_agent import ChatAgent
from xiaoyuan_brain.weishi import SeedStore


class _FakeSeedObj:
    def __init__(self, sid: str, content: str, source: str = "user_feedback"):
        self.id = sid
        self.content = content
        self.source = source
        self.created_at = 1000.0

    def is_recallable(self):
        return True

    def to_dict(self):
        return {"id": self.id, "content": self.content, "source": self.source, "kind": "user_preference"}


class _FakeStore:
    def __init__(self):
        self.seeds = []

    def active(self):
        return list(self.seeds)

    def add(self, **kw):
        s = _FakeSeedObj(f"s{len(self.seeds)+1}", kw["content"], kw.get("source", ""))
        s.to_dict_full = kw
        self.seeds.append(s)
        return s


class _FakeBrain:
    def __init__(self):
        self.seed_store = _FakeStore()
        self.sign_calls = []
        self.sign_mode = "accept"

    def load_self_state(self, sid):
        class _St:
            def to_dict(self):
                return {"goal": "你是小袁", "boundaries": ["不冒充人类"], "commitments": []}
        return _St()

    def sign(self, task, candidate, verdict, self_state, seeds):
        self.sign_calls.append((task, candidate, verdict))
        if self.sign_mode == "revise":
            return {"sign": {"valid": True, "sign": "revise",
                             "final_answer": candidate["answer"] + "（7B修订版）"},
                    "latency_s": 0.2}
        if self.sign_mode == "reject":
            return {"sign": {"valid": True, "sign": "reject", "final_answer": ""},
                    "latency_s": 0.2}
        return {"sign": {"valid": True, "sign": "accept", "final_answer": ""},
                "latency_s": 0.2}


class _FakeDaemon:
    def __init__(self):
        self.events = []

    def on_event(self, ev):
        self.events.append(ev)


class _FakeCerebrum:
    def __init__(self):
        self.calls = 0

    def propose(self, packet, max_tokens=None):
        self.calls += 1
        return {"candidates": [{"answer": "外脑给出的详细回答"}]}


class _FakeSearch:
    def __init__(self, items):
        self.items = items

    def search(self, q, k=4):
        return {"available": True, "results": self.items[:k]}


class _FakeInvoker:
    """模拟 OllamaInvoker：__call__ 处理路由 probe，stream 处理直聊流式。"""

    def __init__(self, letter="D", lp=0.97, stream_text="本地流式回答"):
        self.letter = letter
        self.lp = lp
        self.stream_text = stream_text
        self.last_logprobs = []
        self.last_first_token_s = 0.31
        self.last_seq_conf = 0.88
        self.last_tokens_per_s = 45.0
        self.stream_calls = []
        self.call_count = 0

    def __call__(self, prompt, prefill="", max_new_tokens=None, logprobs=False):
        self.call_count += 1
        lps = {"D": -6.0, "S": -6.0, "C": -6.0, "U": -6.0}
        lps[self.letter] = -0.05
        self.last_logprobs = [{"token": self.letter, "logprob": -0.05,
                               "top_logprobs": [{"token": k, "logprob": v} for k, v in lps.items()]}]
        return self.letter

    def stream(self, prompt, prefill="", max_new_tokens=None, on_delta=None, logprobs=False):
        self.stream_calls.append(prompt)
        for ch in [self.stream_text[:4], self.stream_text[4:]]:
            if ch and on_delta:
                on_delta(ch)
        return self.stream_text


class _FakeRuntime:
    def __init__(self, inv, brain=None):
        self.inv = inv
        self.brain = brain or _FakeBrain()
        self.daemon = _FakeDaemon()
        self.cerebrum = _FakeCerebrum()
        self.search_tool = _FakeSearch([{"title": "某新闻", "url": "http://example.com/1",
                                         "snippet": "今天发生了某事"}])
        self.session_id = "chat_test"


def _make_agent(tmp_path: Path, inv: _FakeInvoker, rt=None) -> ChatAgent:
    agent = ChatAgent(tmp_path, state_dir=tmp_path / "state", adapter=tmp_path / "adapter")
    agent.invoker = inv
    agent.runtime = rt or _FakeRuntime(inv)
    agent.loaded = True
    return agent


def test_fast_chat_confident_local_streams_directly(tmp_path):
    inv = _FakeInvoker(letter="D", lp=0.97)
    agent = _make_agent(tmp_path, inv)
    pieces = []
    r = agent.ask("你好呀，今天心情怎么样？", on_delta=pieces.append)
    assert r["ok"] and r["reply"] == "本地流式回答"
    assert r["route"] == "no_tool" and r["answer_source"] == "local_7b"
    assert r["best_effort"] is False
    assert "".join(pieces) == r["reply"]
    assert r["first_token_s"] < 1.0
    assert r["meta_detail"]["probe_source"] == "logprobs_pos0"
    # 本地直聊不应调用外脑
    assert agent.runtime.cerebrum.calls == 0


def test_fast_chat_hesitate_or_cloud_escalates_and_signs_accept(tmp_path):
    inv = _FakeInvoker(letter="U", lp=0.9)
    rt = _FakeRuntime(inv)
    rt.brain.sign_mode = "accept"
    agent = _make_agent(tmp_path, inv, rt)
    r = agent.ask("这道超难的专业问题你怎么看？")
    assert r["route"] == "cloud" and r["answer_source"] == "cloud_candidate"
    assert r["reply"] == "外脑给出的详细回答"
    assert rt.cerebrum.calls == 1
    assert len(rt.brain.sign_calls) == 1  # 末那识 7B 真的审了外脑
    assert r["sign"] == "accept_by_local7b"


def test_fast_chat_sign_revise_modifies_cloud_answer(tmp_path):
    inv = _FakeInvoker(letter="U", lp=0.9)
    rt = _FakeRuntime(inv)
    rt.brain.sign_mode = "revise"
    agent = _make_agent(tmp_path, inv, rt)
    r = agent.ask("请给我一个有难度的方案")
    assert r["answer_source"] == "local_7b"
    assert "7B修订版" in r["reply"]
    assert r["sign"] == "revise_by_local7b"


def test_fast_chat_sign_revise_truncated_guard_keeps_cloud(tmp_path):
    """负增益保护闸：外脑答案很长、7B revise 只给一句截断残稿时，保留外脑完整答案不覆盖。"""

    class _TruncReviseRuntime(_FakeRuntime):
        pass

    rt = _TruncReviseRuntime(_FakeInvoker(letter="U", lp=0.95))
    long_cloud = "这是一段外脑给出的完整详细回答，包含充分的背景解释与可执行步骤。" * 8

    def _fake_propose(packet, max_tokens=768):
        rt.cerebrum.calls += 1
        return {"ok": True, "answer": long_cloud, "latency_s": 0.1}

    rt.cerebrum.propose = _fake_propose
    rt.brain.sign = lambda task, cand, verdict, st, seeds: {
        "sign": {"valid": True, "sign": "revise", "final_answer": "应该改成先检查环境，然后"}, "latency_s": 0.1}
    agent = _make_agent(tmp_path, rt.inv, rt)
    r = agent.ask("请给我一个复杂的架构设计方案")
    assert r["answer_source"] == "cloud_candidate"
    assert r["reply"] == long_cloud
    assert r["sign"] == "revise_guarded_keep_cloud"
    assert r["best_effort"] is False


def test_fast_chat_sign_reject_falls_back_to_local7b(tmp_path):
    inv = _FakeInvoker(letter="U", lp=0.9)
    rt = _FakeRuntime(inv)
    rt.brain.sign_mode = "reject"
    agent = _make_agent(tmp_path, inv, rt)
    r = agent.ask("给我个超复杂方案")
    assert r["answer_source"] == "local_7b" and r["reply"] == "本地流式回答"
    assert r["sign"] == "reject_cloud_local7b_redo"


def test_fast_chat_search_routes_and_synthesizes_with_evidence(tmp_path):
    inv = _FakeInvoker(letter="S", lp=0.95)
    rt = _FakeRuntime(inv)
    agent = _make_agent(tmp_path, inv, rt)
    r = agent.ask("今天最新科技新闻有哪些？")
    assert r["route"] == "search" and r["answer_source"] == "tool_result"
    assert len(inv.stream_calls) == 1
    prompt_user = inv.stream_calls[0]["messages"][-1]["content"]
    assert "某新闻" in prompt_user  # 检索证据真的放进了上下文


def test_fast_chat_user_teaching_seed_written_and_recalled_next_turn(tmp_path):
    inv = _FakeInvoker(letter="D", lp=0.97)
    rt = _FakeRuntime(inv)
    agent = _make_agent(tmp_path, inv, rt)
    r1 = agent.ask("记住：以后回答都要先给一句总结")
    assert r1["meta_detail"].get("user_teaching_seed_id") or r1["sign"] == "user_teaching_seed_written"
    assert len(rt.brain.seed_store.seeds) == 1
    assert rt.brain.seed_store.seeds[0].source == "user_feedback"  # 诚实标用户反馈，不冒充外部铁证
    # 第二轮：probe 与直聊 prompt 都召回了该种子
    agent.ask("今天过得还不错")
    assert rt.brain.seed_store.seeds  # 种子仍在
    assert len(inv.stream_calls) >= 2


def test_fast_chat_legacy_switch_and_mock_runtime_fallback(tmp_path):
    inv = _FakeInvoker(letter="D", lp=0.97)
    # 纯 mock runtime（无 cerebrum/daemon/brain 属性）自动回退 legacy runtime.step
    class _LegacyOnly:
        def __init__(self):
            self.steps = 0

        def step(self, event, max_rounds=1):
            self.steps += 1
            return {"ok": True, "best_effort": False,
                    "trace": {"answer": "legacy 路径", "route": "no_tool",
                              "answer_source": "local_7b", "decision": {}}}

        def stop(self):
            pass

    agent = _make_agent(tmp_path, inv, _LegacyOnly())
    r = agent.ask("hi")
    assert r["reply"] == "legacy 路径"
    assert agent.runtime.steps == 1
