# -*- coding: utf-8 -*-
"""v3.2 桌面私聊后端（不加载真实 7B 的轻量单测）。"""
from __future__ import annotations

import json

from xiaoyuan_brain.chat_agent import ChatAgent, CHAT_GOAL


class _FakeRuntime:
    def __init__(self):
        self.calls = []
        self.steps = 0

    def start(self):
        return {"ok": True}

    def stop(self):
        self.calls.append(("stop",))

    def step(self, event, max_rounds=1):
        self.steps += 1
        task = event.get("task", {})
        self.calls.append(("step", task.get("prompt"), max_rounds, task))
        if self.steps == 1:
            return {"ok": True, "best_effort": False,
                    "trace": {"answer": "我在。", "route": "no_tool",
                              "answer_source": "local_7b", "decision": {"confidence": 0.8},
                              "trace_id": "t1"}}
        return {"ok": True, "best_effort": True,
                "trace": {"answer": "", "retry_candidate": "外脑候选", "route": "cloud",
                          "answer_source": "cloud_candidate", "unverified": True,
                          "decision": {"confidence": 0.6}, "trace_id": "t2"}}


def test_chat_agent_ask_and_history(tmp_path):
    agent = ChatAgent(tmp_path, state_dir=tmp_path / "state",
                      adapter=tmp_path / "adapter")
    fake = _FakeRuntime()
    agent.runtime = fake
    agent.loaded = True

    r1 = agent.ask("你好")
    assert r1["ok"] is True and r1["reply"] == "我在。"
    assert r1["route"] == "no_tool" and r1["answer_source"] == "local_7b"
    rec = fake.calls[-1]
    assert rec[0] == "step" and rec[1] == "你好" and rec[2] == 1
    assert rec[3].get("goal") == CHAT_GOAL and rec[3].get("family") == "chat"
    assert rec[3].get("commitments") and rec[3].get("boundaries")

    r2 = agent.ask("复杂问题")
    assert r2["ok"] is True and r2["reply"] == "外脑候选"
    assert r2["best_effort"] is True and r2["route"] == "cloud"

    rows = agent.load_history()
    assert [x["role"] for x in rows] == ["user", "assistant", "user", "assistant"]
    assert rows[0]["text"] == "你好" and rows[1]["text"] == "我在。"
    assert rows[3]["text"] == "外脑候选"

    # 第二轮起 task.context 带最近私聊记录
    sent = fake.calls[-1]
    assert sent[1] == "复杂问题"

    agent.close()
    assert ("stop",) in fake.calls


def test_chat_agent_empty_and_not_loaded(tmp_path):
    agent = ChatAgent(tmp_path, state_dir=tmp_path / "state",
                      adapter=tmp_path / "adapter")
    assert agent.ask("   " ) == {"ok": False, "error": "empty_message"}
    r = agent.ask("hello")
    assert r["ok"] is False and r["error"] == "not_loaded"


def test_history_persists_across_instances(tmp_path):
    state = tmp_path / "state"
    a = ChatAgent(tmp_path, state_dir=state, adapter=tmp_path / "adapter")
    a._append_history("user", "记住我喜欢简洁")
    a._append_history("assistant", "好。", route="no_tool", answer_source="local_7b")
    b = ChatAgent(tmp_path, state_dir=state, adapter=tmp_path / "adapter")
    rows = b.load_history()
    assert len(rows) == 2 and rows[0]["text"] == "记住我喜欢简洁"
    assert rows[1]["route"] == "no_tool"
    assert "用户：记住我喜欢简洁" in b._recent_context()
    # 文件确实是 jsonl
    lines = (state / "chat_history.jsonl").read_text(encoding="utf-8").splitlines()
    assert all(json.loads(x) for x in lines)
    assert CHAT_GOAL  # 非空常量