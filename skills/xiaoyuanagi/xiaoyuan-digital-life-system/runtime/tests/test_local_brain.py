# -*- coding: utf-8 -*-
"""功能单测：本地小脑五位一体 + 7B 适配 + 回滚 + 治理 + 24 tick 压缩节律。"""
from __future__ import annotations

import json
from pathlib import Path

import pytest

from xiaoyuan_brain.local_brain import (LocalBrainRuntime, RuleKernel, SevenBKernel,
                                        _extract_json, validate_decision)
from xiaoyuan_brain.evolution import BrainRhythm, Guanzizai, KongdianChangjia
from xiaoyuan_brain.governance import GovernanceBoard
from xiaoyuan_brain.hetu_luoshu import HetuYaoGate
from xiaoyuan_brain.wanwu_field import WanwuFieldModel
from xiaoyuan_brain.weishi import SeedStore, SelfState, SenseIntake, error_signature
from xiaoyuan_brain.yujia import YujiaInteraction


# ---------------------------------------------------------------------------
# 1. 河图洛书门控
# ---------------------------------------------------------------------------
def test_hetu_table_384_and_classify_deterministic():
    g = HetuYaoGate()
    tab = g.table()
    assert len(tab) == 384
    assert g.summary()["lines"] == 384
    assert g.summary()["hexagrams"] == 64
    assert g.summary()["palaces"] == 9
    assert g.summary()["trigrams"] == 8
    assert g.summary().get("is_classical_text", False) is False
    t = {"task_id": "a", "prompt": "write python code", "family": "code"}
    c0 = g.classify(t)
    assert c0.get("is_classical_text") is False
    assert {e["route_bias"] for e in tab} <= {"cloud_base", "code_sandbox", "search", "no_tool"}
    c1, c2 = g.classify(t), g.classify(t)
    assert c1 == c2
    assert c1["yao_index"] == c2["yao_index"]
    assert c1["table_size"] == 384


# ---------------------------------------------------------------------------
# 2. 万物场论
# ---------------------------------------------------------------------------
def test_wanwu_field_conservation_and_constraints():
    fm = WanwuFieldModel(n_particles=24)
    s0 = fm.snapshot()
    assert s0["conservation_ok"] is True
    assert s0["particles"] == 24
    ok = fm.validate_decision({"route": "search", "call_tool": "search"}, {"prompt": "x"})
    assert ok["valid"] is True and ok["conflict"] is False
    bad1 = fm.validate_decision({"route": "search", "call_tool": "search"},
                                {"prompt": "x", "closed_book": True})
    assert bad1["conflict"] is True
    bad2 = fm.validate_decision({"route": "code_sandbox", "call_tool": "code_sandbox"},
                                {"prompt": "x", "allow_code": False})
    assert bad2["conflict"] is True
    s1 = fm.observe({"accepted": True})
    assert s1["particles"] == 24 and s1["conservation_ok"] is True
    assert len(fm.laws) == 16


# ---------------------------------------------------------------------------
# 3. 三层治理
# ---------------------------------------------------------------------------
def test_governance_three_layers(tmp_path):
    gb = GovernanceBoard(tmp_path / "gov.json")
    assert gb.can_write("constitution") is False
    assert gb.can_write("strategy") is False
    assert gb.can_write("memory") is True
    assert gb.write_constitution_direct("x", 1) is False
    assert gb.write_strategy_direct("x", 1) is False
    rec = gb.write_memory("k", "v", reason="test")
    assert isinstance(rec, dict) and rec.get("action") == "write_memory"
    assert (tmp_path / "gov.json").exists()
    p = gb.propose_strategy("route_threshold", {"value": 0.7}, reason="test")
    assert p.status == "proposed"
    r_bad = gb.approve_strategy(p.id, approver="agent")
    assert r_bad["ok"] is False and "human" in r_bad["reason"]
    r_ok = gb.approve_strategy(p.id, approver="human")
    assert r_ok["ok"] is True
    assert gb.get_proposal(p.id).status == "approved"
    r_rb = gb.rollback_strategy(p.id)
    assert r_rb["ok"] is True
    assert gb.get_proposal(p.id).status == "rolled_back"


# ---------------------------------------------------------------------------
# 4. 阿赖耶识种子库
# ---------------------------------------------------------------------------
def test_seed_store_external_only_credit_supersede_and_recall(tmp_path):
    ss = SeedStore(tmp_path / "seeds.jsonl")
    cand = ss.add(kind="skill", signature="RE:Runtime", content="no evidence", external=False)
    assert cand.status == "candidate"
    assert ss.recall(family="f1") == []  # candidate 不注入
    s = ss.add(kind="skill", signature="RE:Runtime", content="先读 checker 源码第 3 行",
               scope="family:f1", external=True, evidence_ok=True)
    assert s.status == "active" and s.external is True
    rec = ss.recall(error="RuntimeError: boom", family="f1", k=3)
    assert [x.id for x in rec] == [s.id]
    assert ss.recall(family="other") == []
    ss.credit(s.id, win=False)
    assert ss.get(s.id).status == "active"       # 一次失败仍可观察
    ss.credit(s.id, win=False)
    assert ss.get(s.id).status == "superseded"   # 两次失败且 0 胜 → 取代
    assert ss.recall(family="f1") == []
    # 重载持久化
    ss2 = SeedStore(tmp_path / "seeds.jsonl")
    assert ss2.get(s.id).status == "superseded"
    assert ss2.get(cand.id).status == "candidate"
    assert error_signature("Actual Changes mismatch") == "WA:ActualChanges"


# ---------------------------------------------------------------------------
# 5. 前五识 + 羽佳学交互
# ---------------------------------------------------------------------------
def test_sense_intake_untagged_and_yujia_profile():
    sense = SenseIntake(None)
    ev = sense.intake("eye", "a red error", source="env")
    assert ev["tag"] == ""
    d = sense.digest()
    assert d["untagged"] == 1 and d["channels"]["eye"] == 1
    yj = YujiaInteraction()
    prof = yj.observe({"prompt": "请用通俗中文解释，并给出 Python 代码", "language": "zh",
                       "style": "concise", "constraints": ["只答要点"]})
    pd = prof.to_dict() if hasattr(prof, "to_dict") else dict(prof)
    assert pd["language"] == "zh"
    assert pd["style"] == "concise"
    assert "只答要点" in pd["constraints"]
    res = yj.resonance(prof, {"route": "code_sandbox", "checklist": []}, [])
    assert "score" in res


# ---------------------------------------------------------------------------
# 6. 受控自主进化 + 24 tick 压缩节律
# ---------------------------------------------------------------------------
def test_evolution_scan_only_proposes_and_rhythm_24_ticks(tmp_path):
    rt = LocalBrainRuntime(data_dir=tmp_path / "brain", kernel=RuleKernel())
    state = rt.load_self_state()
    state.failure_hypotheses = ["understanding_missing"]
    out = rt.run_task(
        {"task_id": "r1", "prompt": "python 修复 checker 颜色串", "family": "fam"},
        base_fn=lambda t, c: "BASE_WRONG",
        judge_fn=lambda t, b, c, ctx: {"winner": "base", "improved": False, "external": True,
                                       "feedback": {"error": "IndexError: index out of range"}})
    assert out["rollback"] is False and out["accepted"] is False
    assert "understanding_missing" in out["self_state"]["failure_hypotheses"]
    beats = rt.run_rhythm(cycles=24, interval_s=0.0)
    assert beats["cycles_done"] == 24
    hb = Path(rt.data_dir) / "rhythm_heartbeats.jsonl"
    assert hb.exists() and len(hb.read_text(encoding="utf-8").splitlines()) == 24
    # 节律只登记 strategy 提案，不直接改策略
    assert all(p["status"] == "proposed" for p in rt.governance.proposals)
    assert rt.governance.can_write("strategy") is False


# ---------------------------------------------------------------------------
# 7. 规则内核 + 白名单校验 + 7B 适配
# ---------------------------------------------------------------------------
def test_rule_kernel_constraints_and_validate():
    rk = RuleKernel()
    d = rk.route({"prompt": "写 python 代码", "family": "code"}, {}, [])
    assert d["route"] in ("cloud_base", "code_sandbox", "search", "no_tool")
    d2 = rk.route({"prompt": "帮我检索最新政策", "closed_book": True}, {}, [])
    assert d2["route"] != "search"  # 闭卷禁止 search
    d3 = rk.route({"prompt": "写 python 代码", "allow_code": False}, {}, [])
    assert d3["route"] != "code_sandbox"
    # 非法 route → fallback
    fb = {"route": "cloud_base", "risk": "low", "confidence": 0.5, "need_evidence": False,
          "call_tool": "none", "failure_mode": "none", "should_escalate": False,
          "memory_query": "", "checklist": []}
    v = validate_decision({"route": "hack", "answer": "gold"}, fb)
    assert v["valid"] is False and v["route"] == "cloud_base"
    assert "answer" not in v and "final_answer" not in v
    # 夹带 answer 的合法决策被忽略 answer 字段
    v2 = validate_decision({"route": "search", "answer": "gold", "confidence": 0.9}, fb)
    assert v2["valid"] is True and v2["route"] == "search" and "answer" not in v2
    # 解析思考文本 + JSON
    txt = '</think>\n\n{"route": "search", "confidence": 0.8}</think>```json\n{"a":1}'
    assert _extract_json(txt)["route"] == "search"


class FakeSevenB:
    def __init__(self, outputs):
        self.outputs = list(outputs)
        self.i = 0

    def __call__(self, prompt, prefill=""):
        out = self.outputs[min(self.i, len(self.outputs) - 1)]
        self.i += 1
        return out


def test_sevenb_adapter_fallback_and_seed_changes_route(tmp_path):
    # 非法 JSON → fallback 规则
    bad = SevenBKernel(FakeSevenB(["not json at all", "{\"route\":\"hack\"}"]))
    out = bad.route({"prompt": "写 python 代码", "family": "c"}, {}, [])
    assert out["source"] in ("fallback", "7b_invalid") and out["route"] in ("code_sandbox", "cloud_base", "search")
    assert bad.invalid >= 1

    # 16 个返回：前 1 次 base 路线 + 首题候选；之后同族注入种子后返回 search
    class SeedAwareKernel:
        name = "7b"

        def route(self, task, st, seeds):
            if seeds:
                return {"route": "search", "risk": "low", "confidence": 0.9,
                        "call_tool": "search", "failure_mode": "none", "source": "7b"}
            return {"route": "cloud_base", "risk": "low", "confidence": 0.8,
                    "call_tool": "none", "failure_mode": "none", "source": "7b"}

        def summarize(self, ctx):
            return {"task_summary": ""}

        def attribute(self, fb, st, seeds=None):
            return {"failure_mode": "none", "confidence": 0.5, "source": "fake"}

    rt = LocalBrainRuntime(data_dir=tmp_path / "b2", kernel=SeedAwareKernel())
    calls = {"cand": 0}

    def base(t, c):
        return "BASE"

    def cand(t, c):
        calls["cand"] += 1
        return "CAND_GOOD"

    def judge(t, b, c, ctx):
        if c is None:
            return {"winner": "base", "improved": False, "external": True}
        return {"winner": "candidate", "improved": True, "external": True,
                "principle": "同族任务先检索 README 与 checker 契约，再改代码",
                "feedback": {"principle": "同族任务先检索 README 与 checker 契约，再改代码"}}

    o1 = rt.run_task({"task_id": "s1", "prompt": "修 checker 颜色串", "family": "fam",
                      "last_error": "RuntimeError: boom"},
                     base_fn=base, candidate_fn=cand, judge_fn=judge)
    assert o1["route"] == "cloud_base" and o1["accepted"] is False and o1["rollback"] is False
    assert calls["cand"] == 0
    # 第二题：手动先把外证种子写入同族，再跑 → 召回并翻转 route 为 search、走候选并被接受
    s = rt.seed_store.add(kind="skill", signature="RE:Runtime",
                          content="同族任务先检索 README 与 checker 契约，再改代码",
                          scope="family:fam", external=True, evidence_ok=True)
    o2 = rt.run_task({"task_id": "s2", "prompt": "再修一题", "family": "fam",
                      "last_error": "RuntimeError: boom"},
                     base_fn=base, candidate_fn=cand, judge_fn=judge)
    assert s.id in o2["seed_ids"]
    assert o2["route"] == "search" and o2["route_source"] == "7b"
    assert o2["accepted"] is True and o2["final_answer"] == "CAND_GOOD"
    assert calls["cand"] == 1
    # 第三题：候选差 → 回滚，不写新种子，原种子 credit 计败
    p3 = rt.run_task({"task_id": "s3", "prompt": "坏候选", "family": "fam"},
                     base_fn=base,
                     candidate_fn=lambda t, c: "CAND_BAD",
                     judge_fn=lambda t, b, c, ctx: {"winner": "base", "improved": False,
                                                    "external": True,
                                                    "feedback": {"error": "wrong answer"}})
    assert p3["rollback"] is True and p3["final_answer"] == "BASE" and p3["final_source"] == "base"
    assert p3["seeds_written"] == []
    assert rt.seed_store.get(s.id).losses >= 1


def test_sevenb_prefill_boundary_matches_training():
    """训练 prompt 以 </think>\\n\\n 结尾、target 从 {" 开始；推理 prefill 不能再多带 "{"，
    否则 tokenizer 会把 {" 合并成一个 token 的训练边界打散（实测生成弯引号导致 JSON 全失效）。"""
    seen = []

    class Capture:
        def __call__(self, prompt, prefill=""):
            seen.append(prefill)
            if len(seen) >= 2:
                return '{"failure_mode":"none","confidence":0.5,"evidence":""}'
            return '{"route":"code_sandbox","risk":"low","confidence":0.9,"need_evidence":false,' \
                   '"call_tool":"code_sandbox","failure_mode":"none","memory_query":""}'

    k = SevenBKernel(Capture())
    a = k.route({"prompt": "写 python 代码", "family": "code"}, {}, [])
    b = k.attribute({"error": "wrong answer"}, {}, [])
    assert a["source"] == "7b" and a["route"] == "code_sandbox"
    assert b["failure_mode"] == "none"
    assert seen == ["</think>\n\n", "</think>\n\n"]
    assert all("{" not in s for s in seen)


def test_runtime_trace_five_in_one_and_persistence(tmp_path):
    rt = LocalBrainRuntime(data_dir=tmp_path / "b3", kernel=RuleKernel())
    seen = {}
    def judge(t, b, c, ctx):
        seen["ctx"] = ctx
        return {"winner": "base", "improved": False, "external": True}
    out = rt.run_task(
        {"task_id": "t1", "prompt": "先搜索再回答", "family": "searchfam", "need_search": True,
         "session_id": "sess1"},
        base_fn=lambda t, c: "B", judge_fn=judge)
    assert set(out["five_in_one"].keys()) == {"hetu", "wanyi", "weishi", "yujia", "evolution_wukong"}
    assert out["five_in_one"]["hetu"]["table_size"] == 384
    assert out["five_in_one"]["weishi"]["boundary_ok"] is True
    assert out["five_in_one"]["yujia"]["external"] is True
    assert seen["ctx"]["profile"]["language"] == "zh"
    # 持久化：重启后能读回 self/task/trace
    rt2 = LocalBrainRuntime(data_dir=tmp_path / "b3", kernel=RuleKernel())
    st = rt2.load_self_state("sess1")
    assert st.session_id == "sess1"
    ts = rt2.load_task_state("t1")
    assert len(ts.attempts) == 1
    tr = rt2.recent_traces(limit=10)
    assert len(tr) == 1 and tr[0]["trace_id"] == out["trace_id"]
    assert out["health"]["admission_basis"] == "external"
    assert out["health"]["local_is_admission"] is False
    # 原子写没有遗留 tmp
    assert not list((tmp_path / "b3").rglob("*.tmp"))


def test_validate_decision_derives_call_tool_and_marks_corrected():
    fb = {"route": "cloud_base", "call_tool": "none", "confidence": 0.5}
    out = validate_decision({"route": "search", "call_tool": "code_sandbox",
                             "risk": "low", "confidence": 0.9}, fb)
    assert out["valid"] is True
    assert out["route"] == "search"
    assert out["call_tool"] == "search"       # 强制按 route 派生
    assert out["raw_call_tool"] == "code_sandbox"
    assert out["corrected"] is True
    assert out["route_class"] == "search"
    ok = validate_decision({"route": "cloud_base", "call_tool": "none"}, fb)
    assert ok["corrected"] is False and ok["call_tool"] == "none"
    assert ok["route_class"] == "direct"
    bad = validate_decision({"route": "not_a_route", "call_tool": "search"}, fb)
    assert bad["valid"] is False and bad["call_tool"] == "none" and bad["corrected"] is False


def test_prompt_templates_and_default_adapter():
    from xiaoyuan_brain.local_brain import (PROMPT_VERSION, build_attr_prompt,
                                            build_route_prompt)
    from xiaoyuan_brain.sevenb_kernel import DEFAULT_ADAPTER_PATH
    assert DEFAULT_ADAPTER_PATH is None
    p1 = build_route_prompt({"prompt": "写 Python 排序", "family": "code"},
                            {}, [{"kind": "skill", "scope": "code", "content": "先检索 README"}])
    p2 = build_route_prompt({"prompt": "写 Python 排序", "family": "code"},
                            {}, [{"kind": "skill", "scope": "code", "content": "先检索 README"}])
    assert p1 == p2 and p1["prompt_version"] == PROMPT_VERSION
    assert "先检索 README" in p1["user"]
    a = build_attr_prompt({"error": "没有检索 README 契约"})
    assert a["prompt_version"] == PROMPT_VERSION and "retrieval_missing" in a["user"]