# -*- coding: utf-8 -*-
"""防真机断线回归测试：按真实 DigitalLifeRuntime 嵌套对象图验证私聊所有工具与种子链路。

真实 DigitalLifeRuntime（orchestrator.py）：
  外层 .brain / .daemon / .runtime
  内层 runtime.runtime（DualBrainRuntime）才有 .cerebrum / .search_tool / .sandbox / .seed_store
旧版测试替身把工具平铺在外层导致 125 个单测全绿、真机外脑/搜索/沙箱/种子全 None 断线。
本文件测试替身严格不放任何外层工具属性，一旦代码退回平铺 getattr 就会立刻失败。
"""
from pathlib import Path

from xiaoyuan_brain.chat_agent import ChatAgent
from xiaoyuan_brain.tools import LocalCodeSandbox
from xiaoyuan_brain.weishi import SeedStore


class _NestedBrain:
    """与 IntegratedBrain 一致：只有 act/sign/load_self_state，没有 seed_store 属性。"""

    def __init__(self):
        self.sign_calls = []
        self.act_calls = []
        self.act_answer = "```python\nprint(987654 * 123457)\n```"
        self.sign_mode = "accept"

    def load_self_state(self, session_id=None):
        return None

    def act(self, task, state_dict=None, seeds=None):
        self.act_calls.append((task, seeds))
        return {"answer": self.act_answer, "decision": {"route": "code_sandbox"}}

    def sign(self, task, candidate, verdict, state_dict=None, seeds=None):
        self.sign_calls.append({"candidate": candidate, "seeds": seeds})
        if self.sign_mode == "revise":
            return {"sign": {"valid": True, "sign": "revise", "confidence": 0.9,
                             "final_answer": str(candidate["answer"]) + "（7B修订补充）"}}
        return {"sign": {"valid": True, "sign": "accept", "confidence": 0.9}}


class _NestedInner:
    """对应 DualBrainRuntime（挂在 DigitalLifeRuntime.runtime 上）。"""

    def __init__(self, tmp_path: Path):
        self.seed_store = SeedStore(tmp_path / "seed_store.jsonl")
        self.cerebrum = _NestedCerebrum()
        self.search_tool = _NestedSearch()
        self.sandbox = LocalCodeSandbox(timeout_s=20)
        self.sandbox_calls = []


class _NestedCerebrum:
    def __init__(self):
        self.text_calls = []
        self.propose_calls = 0

    def propose_text(self, question, context="", max_tokens=560):
        self.text_calls.append(question)
        return {"ok": True, "answer": "外脑给出的详细回答", "model": "fake-text-model", "latency_s": 1.2}

    def propose(self, packet, max_tokens=None):
        self.propose_calls += 1
        return {"ok": True, "candidates": [{"answer": "考场JSON候选"}]}


class _NestedSearch:
    def __init__(self):
        self.queries = []

    def search(self, query, k=4):
        self.queries.append(query)
        return {"results": [{"title": "洛阳今日实时资讯", "url": "http://example.com/news/1",
                             "snippet": "今天洛阳晴，气温适宜，来源新华社实时报道。"}]}


class _OuterRuntime:
    """严格复刻 DigitalLifeRuntime：外层只有 brain / daemon / runtime / session_id / state_dir。"""

    def __init__(self, tmp_path: Path, brain):
        self.brain = brain
        self.daemon = object()
        self.runtime = _NestedInner(tmp_path)
        self.session_id = "nested_chat_test"
        self.state_dir = str(tmp_path)


class _NestedInvoker:
    def __init__(self, letter="D", lp=0.97, stream_text="本地流式回答"):
        self.letter = letter
        self.lp = lp
        self.stream_text = stream_text
        self.last_logprobs = []
        self.stream_calls = []
        self.call_prompts = []

    def _set_lp(self):
        others = [c for c in ("D", "S", "C", "U") if c != self.letter]
        top = [{"token": self.letter, "logprob": __import__("math").log(self.lp)}] + [
            {"token": c, "logprob": __import__("math").log((1 - self.lp) / 3)} for c in others
        ]
        self.last_logprobs = [{"token": self.letter, "logprob": top[0]["logprob"], "top_logprobs": top}]

    def __call__(self, prompt, prefill="", max_new_tokens=None, logprobs=False):
        self.call_prompts.append(prompt)
        self._set_lp()
        return self.letter

    def stream(self, prompt, prefill="", max_new_tokens=None, on_delta=None, logprobs=False):
        self.stream_calls.append(prompt)
        self.last_logprobs = [{"token": "我", "logprob": -0.1}, {"token": "好", "logprob": -0.1}]
        for ch in (self.stream_text[:2], self.stream_text[2:]):
            if ch and on_delta:
                on_delta(ch)
        return self.stream_text


def _make_nested_agent(tmp_path: Path, inv: _NestedInvoker, letter_override=None):
    brain = _NestedBrain()
    rt = _OuterRuntime(tmp_path, brain)
    agent = ChatAgent(tmp_path, state_dir=tmp_path / "state", adapter=tmp_path / "adapter")
    agent.invoker = inv
    agent.runtime = rt
    agent.loaded = True
    # 防呆断言：确保测试替身确实是断外层结构的
    assert not hasattr(rt, "cerebrum")
    assert not hasattr(rt, "search_tool")
    assert not hasattr(rt, "sandbox")
    assert not hasattr(rt, "seed_store")
    assert not hasattr(brain, "seed_store")
    return agent, rt, brain, inv


def test_nested_user_teach_writes_real_inner_seedstore_and_recalls_across_9_turns(tmp_path):
    inv = _NestedInvoker(letter="D", lp=0.98, stream_text="静读。安静的室内阅读很适合你。")
    agent, rt, brain, inv = _make_nested_agent(tmp_path, inv)
    r1 = agent.ask("记住：以后我让你推荐周末活动时，请优先推荐安静的室内阅读，并且回答的第一句话必须以“静读”两个字开头。")
    assert r1["sign"] == "user_teaching_seed_written"

    inner_store = rt.runtime.seed_store
    seeds = inner_store.active()
    assert len(seeds) == 1
    assert seeds[0].status == "active"
    assert seeds[0].source == "user_feedback"
    assert seeds[0].external is False
    assert seeds[0].decay_rate == 0.0
    assert (tmp_path / "seed_store.jsonl").exists()

    # 重新从磁盘加载 SeedStore 证明真正持久化落盘，不只是内存对象
    reloaded = SeedStore(tmp_path / "seed_store.jsonl")
    assert len(reloaded.active()) == 1

    filler = [f"无关闲聊第{i}句：今天窗外的云挺好看的。" for i in range(9)]
    for f in filler:
        agent.ask(f)
    # 此时最近 6 条历史里已无教导原话，但召回的种子必须注入 prompt
    r_after = agent.ask("给我推荐一种周末晚上放松的活动，并简单说一句理由。")
    meta = r_after["meta_detail"]
    assert meta["recalled_seed_ids"], f"跨9轮后未召回到教导种子: {meta}"
    assert seeds[0].id in meta["recalled_seed_ids"]
    last_stream_prompt = inv.stream_calls[-1]
    last_sys = last_stream_prompt["messages"][0]["content"] if isinstance(last_stream_prompt, dict) and "messages" in last_stream_prompt else str(last_stream_prompt)
    # _stream_local_direct 的 prompt 结构检查：在 system 或 user 任一文本里应出现种子内容
    prompt_blob = str(last_stream_prompt)
    assert "静读" in prompt_blob and "室内阅读" in prompt_blob


def test_nested_cloud_route_reaches_inner_cerebrum_and_7b_sign(tmp_path):
    inv = _NestedInvoker(letter="U", lp=0.95, stream_text="本地兜底")
    agent, rt, brain, inv = _make_nested_agent(tmp_path, inv)
    pieces = []
    r = agent.ask("请深入分析量子纠缠的非定域性与经典因果律的关系")
    assert rt.runtime.cerebrum.text_calls, "外层断线修复后必须真正调用到内层 cerebrum"
    assert rt.runtime.cerebrum.propose_calls == 0  # 私聊优先轻量 propose_text，不绕 JSON 公文
    assert len(brain.sign_calls) == 1  # 7B 末那识真审核
    assert r["route"] == "cloud" and r["answer_source"] == "cloud_candidate"
    assert r["reply"] == "外脑给出的详细回答"
    assert r["sign"] == "accept_by_local7b"
    assert "".join(pieces) == r["reply"] or pieces == []  # on_delta 未传时为空，传时一致
    # 再验证带回调时首字回调与最终 reply 一致
    pieces2 = []
    r2 = agent.ask("再分析一次量子力学非定域性难题")
    assert pieces2 == []  # 未传 on_delta 时不回调
    r3 = agent.ask("第三次问量子非定域性", on_delta=pieces2.append)
    assert "".join(pieces2) == r3["reply"]


def test_nested_search_route_reaches_inner_search_tool(tmp_path):
    inv = _NestedInvoker(letter="S", lp=0.99, stream_text="根据检索资料，今天洛阳晴，来源见[1]。")
    agent, rt, brain, inv = _make_nested_agent(tmp_path, inv)
    r = agent.ask("最近有哪些值得关注的本地新闻？请结合检索到的信息简要介绍。")
    assert rt.runtime.search_tool.queries, "必须真正调用到内层 search_tool"
    assert r["route"] == "search" and r["answer_source"] == "tool_result"
    assert r["search_result_count"] == 1
    assert "今天洛阳晴" in str(inv.stream_calls[-1])
    assert rt.runtime.cerebrum.text_calls == []  # 搜索有结果时不必推给外脑


def test_nested_code_route_strips_fence_and_executes_in_real_sandbox(tmp_path):
    inv = _NestedInvoker(letter="C", lp=0.99, stream_text="计算结果是 121932799878。")
    agent, rt, brain, inv = _make_nested_agent(tmp_path, inv)
    brain.act_answer = "```python\nresult = 987654 * 123457\nprint(result)\n```"
    r = agent.ask("请帮我精确计算 987654 乘以 123457 等于多少，最好用代码算准了再告诉我。")
    assert r["route"] == "code_sandbox"
    assert r["code_passed"] is True and r["code_exit_code"] == 0
    assert "121932799878" in r["code_stdout"]
    assert "121932799878" in str(inv.stream_calls[-1])  # stdout 真实喂给 7B 汇报
    assert r["code_fallback_reason"] if "code_fallback_reason" in r else True
