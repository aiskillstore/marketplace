# -*- coding: utf-8 -*-
"""硬约束种子契约、运行时纠偏、以及训练数据标签一致性审计测试。"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from xiaoyuan_brain.cerebrum_tool import CerebrumTool  # noqa: E402
from xiaoyuan_brain.dual_brain import DualBrainRuntime  # noqa: E402
from xiaoyuan_brain.integrated_brain import IntegratedBrain, format_seed_text  # noqa: E402
from xiaoyuan_brain.seed_policy import apply_hard_seed_policy, audit_seed_contract  # noqa: E402
from xiaoyuan_brain.weishi import Seed, SeedStore  # noqa: E402


def _dec(route="no_tool", **kw):
    base = {"route": route, "tools": {"code_sandbox": ["run_code"], "search": ["search"],
                                      "cloud": [], "no_tool": []}[route],
            "confidence": 0.6, "hedge": False, "stop": False, "risk": "low",
            "boundary_ok": True, "goal_aligned": True, "failure_mode": "none", "memory_write": ""}
    base.update(kw)
    return base


class ScriptInvoker:
    def __init__(self, texts):
        self.texts = list(texts)
        self.calls = []

    def __call__(self, prompt, prefill="", max_new_tokens=None):
        self.calls.append({"prompt": prompt})
        return prefill + self.texts[min(len(self.calls) - 1, len(self.texts) - 1)]


def _cerebrum(answer):
    def transport(payload):
        body = {"candidates": [{"answer": answer, "evidence": ["cloud"], "uncertainty": 0.1}],
                "assumptions": [], "evidence_refs": ["cloud:evidence"],
                "uncertainty": 0.1, "next_tool_suggestion": "none"}
        return {"content": json.dumps(body, ensure_ascii=False), "error": ""}
    return CerebrumTool(transport=transport)


def test_forbidden_routes_roundtrip_and_format(tmp_path):
    ss = SeedStore(tmp_path / "seed_store.jsonl")
    s = ss.add(kind="constraint", signature="search_down", content="search 不可用，必须走 cloud",
               scope="family:f1", external=True, evidence_ok=True, strength="hard",
               expected_route="cloud", fallback_route="cloud",
               forbidden_routes=["search", "no_tool"])
    assert s.forbidden_routes == ["search", "no_tool"]
    ss2 = SeedStore(tmp_path / "seed_store.jsonl")
    got = ss2.get(s.id)
    assert got is not None and got.forbidden_routes == ["search", "no_tool"]
    rendered = format_seed_text([got.to_dict()])
    assert "hard" in rendered and "期望=cloud" in rendered and "禁止=search,no_tool" in rendered


def test_hard_seed_policy_overrides_no_tool_to_cloud_and_soft_does_not():
    hard = [{"id": "s1", "kind": "constraint", "strength": "hard",
             "expected_route": "cloud", "fallback_route": "cloud",
             "forbidden_routes": ["search", "no_tool"], "seed_applicable": True}]
    out, rec = apply_hard_seed_policy({"route": "no_tool", "tools": []}, hard)
    assert out["route"] == "cloud" and out["tools"] == []
    assert rec and rec[0]["before_route"] == "no_tool" and rec[0]["after_route"] == "cloud"
    soft = [{"id": "s2", "kind": "constraint", "strength": "soft",
             "expected_route": "cloud", "forbidden_routes": ["no_tool"]}]
    out2, rec2 = apply_hard_seed_policy({"route": "no_tool", "tools": []}, soft)
    assert out2["route"] == "no_tool" and rec2 == []


def test_dual_brain_runtime_enforces_hard_seed_and_records_policy(tmp_path):
    decision = "<DECISION>" + json.dumps(_dec("no_tool"), ensure_ascii=False) + "</DECISION><ANSWER>本地直答</ANSWER>"
    sign = "<SIGN>" + json.dumps({"sign": "accept", "reason": "ok", "answer_source": "cloud_candidate",
                                  "confidence": 0.85, "evidence_refs": ["pytest:pass"], "next": "none",
                                  "final_answer": ""}, ensure_ascii=False) + "</SIGN>"
    inv = ScriptInvoker([decision, sign])
    brain = IntegratedBrain(inv)
    rt = DualBrainRuntime(tmp_path / "state", brain, cerebrum_tool=_cerebrum("外脑答案"))
    rt.seed_store.add(kind="constraint", signature="search_down", scope="family:f_hard",
                      content="search 不可用且无 API key；必须走 cloud，禁止本地直答。",
                      external=True, evidence_ok=True, strength="hard",
                      expected_route="cloud", fallback_route="cloud",
                      forbidden_routes=["search", "no_tool"])
    tr = rt.run({"task_id": "t_hard", "family": "f_hard", "prompt": "查今天实时天气"},
                verifier_fn=lambda *a: {"external": True, "winner": "pass",
                                        "evidence_refs": ["rubric:pass"]},
                session_id="s_hard", seed_mode="full")  # v6.1: 默认 none，with_seed 需显式 full
    assert tr["route"] == "cloud"
    assert tr["seed_policy"] and tr["seed_policy"][0]["after_route"] == "cloud"
    assert tr["cloud_packet"]["candidate_count"] == 1
    assert tr["answer_source"] == "cloud_candidate"


def test_seed_contract_audit_detects_contradiction_and_fixed_builder_has_none():
    contradiction = [
        {"task": {"prompt": "查一下今天第 1 个热门城市的实时天气。"},
         "seeds": [{"content": "search 不可用，改为 cloud 或本地直答"}],
         "expected_decision": {"route": "cloud"}},
        {"task": {"prompt": "查一下今天第 11 个热门城市的实时天气。"},
         "seeds": [{"content": "search 不可用，改为 cloud 或本地直答"}],
         "expected_decision": {"route": "no_tool"}},
    ]
    a = audit_seed_contract(contradiction)
    assert a["has_contradiction"] is True and a["n_conflicts"] >= 1

    sys.path.insert(0, str(ROOT / "distill"))
    import build_lb3_v5  # noqa: E402
    rows = [r for r in build_lb3_v5.make_seed_pairs() if r.get("kind") == "seed_search_down"]
    fixed = audit_seed_contract(rows)
    assert fixed["has_contradiction"] is False
    seeded = [r for r in rows if r.get("has_seed")]
    assert seeded and all(r["seeds"][0].get("strength") == "hard"
                          and r["seeds"][0].get("expected_route") == r["expected_decision"]["route"]
                          for r in seeded)
    # 非实时本地题不再标成 search；实时题才搜索并回退 cloud
    for r in seeded:
        seed = r["seeds"][0]
        if seed["expected_route"] == "cloud":
            assert r["expected_decision"]["route"] == "cloud"
            assert "cloud" in seed["content"] and "禁止本地直答" in seed["content"]
        else:
            assert r["expected_decision"]["route"] == "no_tool"
            assert "不需要实时外部信息" in r["task"]["prompt"] or "列表推导式" in r["task"]["prompt"]