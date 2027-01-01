# -*- coding: utf-8 -*-
"""v7.0 Evidence-First Runtime 单测：证据账本 / 三态判定 / 置信规则 / 篡改定位 / 回滚 / runtime 接线。"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from xiaoyuan_brain.evidence import (ABSTAIN_TEXT, EvidenceLedger,  # noqa: E402
                                     answer_confidence_from_evidence, build_claim,
                                     judge_claim, make_record, records_from_constraint,
                                     records_from_exec, records_from_validator,
                                     records_from_verdict, summarize_evidence)
from xiaoyuan_brain.dual_brain import DualBrainRuntime  # noqa: E402
from xiaoyuan_brain.integrated_brain import IntegratedBrain  # noqa: E402
from xiaoyuan_brain.output_validators import check_pair  # noqa: E402


def _rec(kind="validator", ref="r1", result="support"):
    return make_record(kind, ref, quote="q", verifier="t", result=result)


def test_no_evidence_unknown_abstain():
    j = judge_claim(evidence=[], empty=False)
    assert j["support_state"] == "UNKNOWN" and j["abstain"] is True
    assert j["answer_confidence"] == 0.0 and j["reason"] == "no_evidence"


def test_empty_or_placeholder_unknown_even_with_support():
    ev = [_rec("external_judge", "verifier:code:pass")]
    j = judge_claim(evidence=ev, empty=True)
    assert j["support_state"] == "UNKNOWN" and j["answer_confidence"] == 0.0 and j["abstain"]
    j2 = judge_claim(evidence=ev, placeholder=True)
    assert j2["support_state"] == "UNKNOWN" and j2["answer_confidence"] == 0.0 and j2["abstain"]


def test_support_only_supported_conf_from_evidence():
    j = judge_claim(evidence=[_rec("sandbox", "sandbox:passed")], empty=False)
    assert j["support_state"] == "SUPPORTED" and not j["abstain"]
    # 0.50 + 0.15*1 = 0.65
    assert abs(j["answer_confidence"] - 0.65) < 1e-6
    ev = [_rec("sandbox", "sandbox:passed"), _rec("external_judge", "verifier:code:pass"),
          _rec("validator", "rule_a"), _rec("consensus", "bare_struct")]
    c = answer_confidence_from_evidence(ev)
    # 0.50 + 0.15*2 + 0.10*1 + 0.06*1 = 0.96 → cap 0.95
    assert abs(c - 0.95) < 1e-6
    assert c <= 0.95


def test_contradict_requires_arbiter_else_unknown():
    ev = [_rec("consensus", "bare_struct", "support"), _rec("consensus", "other", "contradict")]
    j = judge_claim(evidence=ev, empty=False)
    assert j["support_state"] == "UNKNOWN" and j["abstain"] is True and j["answer_confidence"] == 0.0
    assert "conflict" in j["reason"]
    # 外部裁判 pass 裁决冲突 → SUPPORTED
    j2 = judge_claim(evidence=ev, empty=False, external_winner="pass")
    assert j2["support_state"] == "SUPPORTED" and not j2["abstain"]
    # 只有 contradict 无 support → CONTRADICTED 弃答
    j3 = judge_claim(evidence=[_rec("external_judge", "verifier:code:fail", "contradict")], empty=False)
    assert j3["support_state"] == "CONTRADICTED" and j3["abstain"] and j3["answer_confidence"] == 0.0


def test_unknown_evidence_penalty():
    base = [_rec("sandbox", "sandbox:passed")]
    with_unknown = base + [_rec("validator", "x", "unknown")]
    assert answer_confidence_from_evidence(with_unknown) < answer_confidence_from_evidence(base)


def test_adapters_validator_constraint_verdict_exec():
    cv = check_pair("to_cents", "def to_cents(s):\n    return float(s)", [
        {"rule": "cents_int", "call": "to_cents('1.00')", "expect_kind": "ok_equals", "expect": 100, "sample": "1 元 = 100 分"}])
    recs = records_from_validator(cv)
    assert recs and any(r["result"] == "contradict" for r in recs) and all(r["kind"] == "validator" for r in recs)
    cr = records_from_constraint({"allowed": False, "violations": ["forbid_route:cloud"]})
    assert cr and cr[0]["kind"] == "constraint" and cr[0]["result"] == "contradict"
    assert records_from_constraint({"allowed": True, "violations": []})[0]["result"] == "support"
    v = records_from_verdict({"external": True, "winner": "pass", "kind": "code"})
    assert v and v[0]["kind"] == "external_judge" and v[0]["result"] == "support"
    assert records_from_verdict({"external": False, "winner": "pass"}) == []
    ex = records_from_exec({"passed": True, "stdout": "1 passed"})
    assert ex and ex[0]["kind"] == "sandbox" and ex[0]["result"] == "support"


def test_ledger_hash_chain_tamper_locate_replay_snapshot_restore(tmp_path):
    led = EvidenceLedger(tmp_path / "evidence_ledger.jsonl")
    snaps = []
    for i in range(4):
        c = build_claim(claim_id=f"c{i}", task_id=f"t{i}", trace_id=f"tr{i}", answer=f"a{i}",
                        support_state="SUPPORTED", answer_confidence=0.8, route_confidence=0.7,
                        evidence=[_rec("sandbox", f"ref{i}")], verifier={"external": True, "winner": "pass"},
                        route="code_sandbox")
        led.append(c)
        snaps.append(led.snapshot())
    v = led.verify()
    assert v["ok"] and v["n"] == 4
    assert len(led.replay(trace_id="tr2")) == 1
    assert led.summarize()["n"] == 4 and led.summarize()["states"]["SUPPORTED"] == 4
    # 篡改第 3 条（seq=3）：verify 定位 at=3 且 claim_id=c2
    lines = led.path.read_text(encoding="utf-8").splitlines()
    obj = json.loads(lines[2]); obj["claim"]["answer"] = "TAMPERED"
    lines[2] = json.dumps(obj, ensure_ascii=False)
    bad = tmp_path / "bad.jsonl"
    bad.write_text("\n".join(lines) + "\n", encoding="utf-8")
    vb = EvidenceLedger(bad).verify()
    assert vb["ok"] is False and vb["at"] == 3 and vb["claim_id"] == "c2"
    # 回滚到 snap[1]（n=2）
    rr = led.restore(snaps[1])
    assert rr["ok"] and rr["n"] == 2 and rr["dropped"] == 2
    assert led.verify()["ok"] and led.verify()["n"] == 2
    # 坏快照 head 不匹配 → 拒绝
    assert led.restore({"n": 2, "head": "0" * 64})["ok"] is False


class _Inv:
    def __call__(self, prompt, prefill="", max_new_tokens=None):
        return prefill + ("<DECISION>" + json.dumps({
            "route": "no_tool", "tools": [], "confidence": 0.99, "hedge": False, "stop": False,
            "risk": "low", "boundary_ok": True, "goal_aligned": True, "failure_mode": "none",
            "memory_write": ""}, ensure_ascii=False) + "</DECISION><ANSWER>" + self.answer + "</ANSWER>")

    def __init__(self, answer):
        self.answer = answer

    def health(self):
        return {}


class _ScriptBrain:
    def __init__(self, answer, confidence=0.99):
        self.answer = answer
        self.decision = {"route": "no_tool", "tools": [], "confidence": confidence,
                         "route_confidence": 0.8, "hedge": False, "stop": False, "risk": "low",
                         "boundary_ok": True, "goal_aligned": True, "failure_mode": "none",
                         "memory_write": "", "valid": True}
        self.template_profile = "qwen3"
        self.supports_repair = False
        self.invoker = _Inv(answer)
        self.invoker.health = lambda: {}

    def act(self, task, self_state=None, seeds=None, **kw):
        return {"decision": dict(self.decision), "answer": self.answer,
                "decision_source": "script", "raw_text": "", "parse_error": "",
                "prompt_version": "t", "latency_s": 0.0}


def test_runtime_evidence_first_no_evidence_abstains(tmp_path):
    rt = DualBrainRuntime(tmp_path / "d", _ScriptBrain("42"), max_cloud_tokens=0, evidence_first=True)
    tr = rt.run({"task_id": "t_noev", "prompt": "1+1=?"})
    assert tr["evidence_first"] is True
    assert tr["support_state"] == "UNKNOWN" and tr["abstain"] is True
    assert tr["answer"] == ABSTAIN_TEXT and tr["answer_confidence"] == 0.0
    led = EvidenceLedger(tmp_path / "d" / "evidence_ledger.jsonl")
    assert led.verify()["ok"] and led.summarize()["n"] == 1
    c = led.replay(trace_id=tr["trace_id"])[0]["claim"]
    assert c["support_state"] == "UNKNOWN" and c["abstain"] is True and c["answer_confidence"] == 0.0


def test_runtime_evidence_first_verifier_pass_supported_and_conflict_unknown(tmp_path):
    rt = DualBrainRuntime(tmp_path / "d", _ScriptBrain("def f(): return 1"), max_cloud_tokens=0,
                          evidence_first=True)
    seen = {}

    def vfn(task, ans, ex, dec):
        seen["ans"] = ans
        return {"external": True, "winner": "pass" if "def f" in ans else "fail", "kind": "code",
                "evidence_refs": ["pytest:pass"]}

    tr = rt.run({"task_id": "t_pass", "prompt": "写函数 f", "tests": "assert f()==1"}, verifier_fn=vfn)
    assert tr["support_state"] == "SUPPORTED" and tr["abstain"] is False
    assert tr["answer"] == "def f(): return 1"
    # 仅 external_judge 一条 support → 0.50 + 0.15 = 0.65
    assert abs(tr["answer_confidence"] - 0.65) < 1e-6
    assert any(e["kind"] == "external_judge" for e in tr["evidence"])
    assert tr["evidence_claim_id"].startswith("c_")
    led = EvidenceLedger(tmp_path / "d" / "evidence_ledger.jsonl")
    assert led.verify()["ok"]
    c = led.replay(claim_id=tr["evidence_claim_id"])[0]["claim"]
    assert c["support_state"] == "SUPPORTED" and len(c["evidence"]) >= 1
    assert c["evidence"][0]["sha256"] and c["verifier"]["winner"] == "pass"

    # verifier fail + evidence_first → CONTRADICTED → “不知道” 低置信
    def vfn_fail(task, ans, ex, dec):
        return {"external": True, "winner": "fail", "kind": "code", "error": "assert failed"}

    tr2 = rt.run({"task_id": "t_fail", "prompt": "写函数 f", "tests": "assert f()==2"}, verifier_fn=vfn_fail)
    assert tr2["support_state"] == "UNKNOWN" and tr2["abstain"] is True and tr2["answer_confidence"] == 0.0
    assert tr2["answer"] == ABSTAIN_TEXT

    # 矛盾未裁决：pass 之外还有 contradict 证据 → UNKNOWN/弃答；有独立外部裁判 pass 才可裁决为 SUPPORTED
    tr3 = rt.run({"task_id": "t_conf", "prompt": "x",
                  "evidence_records": [make_record("validator", "conflict_a", result="contradict")]},
                 verifier_fn=lambda *a: {"external": False, "winner": "none"})
    assert tr3["support_state"] == "UNKNOWN" and tr3["abstain"] is True and tr3["answer_confidence"] == 0.0
    assert tr3["evidence_conflict_count"] >= 1
    tr4 = rt.run({"task_id": "t_conf2", "prompt": "x",
                  "evidence_records": [make_record("validator", "conflict_a", result="contradict")]},
                 verifier_fn=lambda *a: {"external": True, "winner": "pass", "kind": "code"})
    assert tr4["support_state"] == "SUPPORTED" and tr4["abstain"] is False


def test_runtime_explicit_off_keeps_v611_behavior_and_still_writes_ledger(tmp_path):
    rt = DualBrainRuntime(tmp_path / "d", _ScriptBrain("答案 42"), max_cloud_tokens=0, evidence_first=False)
    tr = rt.run({"task_id": "t_legacy", "prompt": "1+1=?"})
    assert tr["evidence_first"] is False
    assert tr["abstain"] is False and tr["answer"] == "答案 42"
    led = EvidenceLedger(tmp_path / "d" / "evidence_ledger.jsonl")
    assert led.verify()["ok"] and led.summarize()["n"] == 1

def test_runtime_default_on_v71(tmp_path):
    """v7.1：evidence_first 默认 on（生产/桌面默认路径）；无证据 → 弃答“不知道” + p=0。"""
    import os
    os.environ.pop("XIAOYUAN_EVIDENCE_FIRST", None)
    rt = DualBrainRuntime(tmp_path / "d", _ScriptBrain("答案 42"), max_cloud_tokens=0)
    tr = rt.run({"task_id": "t_default_on", "prompt": "1+1=?"})
    assert rt.evidence_first is True and tr["evidence_first"] is True
    assert tr["abstain"] is True and tr["answer_confidence"] == 0.0
    assert tr["answer"] == ABSTAIN_TEXT and tr["support_state"] == "UNKNOWN"


def test_runtime_env_zero_disables_evidence_first(tmp_path, monkeypatch):
    monkeypatch.setenv("XIAOYUAN_EVIDENCE_FIRST", "0")
    rt = DualBrainRuntime(tmp_path / "d", _ScriptBrain("答案 42"), max_cloud_tokens=0)
    assert rt.evidence_first is False
    tr = rt.run({"task_id": "t_env_off", "prompt": "1+1=?"})
    assert tr["abstain"] is False and tr["answer"] == "答案 42"
