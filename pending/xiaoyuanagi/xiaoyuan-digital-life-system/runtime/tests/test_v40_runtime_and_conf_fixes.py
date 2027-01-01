# -*- coding: utf-8 -*-
"""v4.0 运行时假阳性/早停/断线修复与双 confidence 透传单元测试（用假 brain，毫秒级，不加载 7B）。"""
from __future__ import annotations

from pathlib import Path

from xiaoyuan_brain.dual_brain import DualBrainRuntime
from xiaoyuan_brain.integrated_brain import validate_integrated_decision, validate_sign_output


def _act_dec(route="code_sandbox", **kw):
    d = {
        "route": route,
        "tools": {"code_sandbox": ["run_code"], "search": ["search"]}.get(route, []),
        "confidence": 0.8, "hedge": False, "stop": False, "risk": "low",
        "boundary_ok": True, "goal_aligned": True, "failure_mode": "none",
        "valid": True, "errors": [], "source": "model", "memory_write": "",
    }
    d.update(kw)
    return d


def test_dual_conf_passthrough_act_and_sign():
    dec = validate_integrated_decision(_act_dec("no_tool", confidence=0.9, route_confidence=0.91, answer_confidence=0.35))
    assert dec["valid"] is True
    assert dec["route_confidence"] == 0.91 and dec["answer_confidence"] == 0.35

    # bool / 越界值不透传，也不破坏原 valid
    bad = validate_integrated_decision(_act_dec("no_tool", answer_confidence=True, route_confidence=1.5))
    assert bad["valid"] is True
    assert "answer_confidence" not in bad and "route_confidence" not in bad

    s = validate_sign_output({
        "sign": "revise", "reason": "格式修订", "answer_source": "local_7b", "confidence": 0.88,
        "next": "none", "final_answer": "41500", "answer_confidence": 0.87,
    })
    assert s["valid"] is True and s["answer_confidence"] == 0.87
    s2 = validate_sign_output({
        "sign": "accept", "reason": "ok", "answer_source": "cloud_candidate", "confidence": 0.8,
        "next": "none", "final_answer": "", "answer_confidence": False,
    })
    assert s2["valid"] is True and "answer_confidence" not in s2


class _FakeField:
    def validate_decision(self, dec, task, seeds):
        return {"valid": True}


class _FakeCerebrum:
    def __init__(self, answers):
        self.answers = list(answers)
        self.calls = 0

    def propose(self, packet, max_tokens=900):
        self.calls += 1
        ans = self.answers.pop(0) if self.answers else "GOOD_CLOUD"
        return {"ok": True, "model": "fake-cloud", "candidates": [{"answer": ans, "evidence": [], "uncertainty": 0.1}],
                "latency_s": 0.01, "parse_mode": "text", "next_tool_suggestion": "none",
                "request_sha256": f"req{self.calls}"}


class _FakeBrain:
    """模拟 7B：按预排脚本返回 act/sign/repair。"""
    def __init__(self, act_script, sign_script=None, repair_script=None):
        self.act_script = list(act_script)
        self.sign_script = list(sign_script or [])
        self.repair_script = list(repair_script or [])
        self.act_routes = []
        self.sign_calls = 0

    @property
    def invoker(self):
        return self

    def health(self):
        return {"model_path": "fake"}

    def act(self, task, state, seeds, **kw):
        d = self.act_script.pop(0) if self.act_script else _act_dec("cloud")
        self.act_routes.append(d.get("route"))
        return {"decision": d, "answer": kw.get("_ans", "LOCAL_ANS"), "decision_source": "model",
                "raw_text": "", "parse_error": "", "prompt_version": "v", "latency_s": 0.01}

    def sign(self, task, candidate, verdict, state, seeds, budget=None):
        self.sign_calls += 1
        sd = self.sign_script.pop(0) if self.sign_script else {
            "sign": "reject", "answer_source": "none", "next": "retry", "final_answer": "", "valid": True,
            "confidence": 0.8, "reason": "fail", "repair_plan": {"next_action": "cloud_retry", "fallback_action": "cloud_retry"},
        }
        return {"sign": sd, "sign_source": "model", "raw_text": "", "latency_s": 0.01}

    def repair(self, task, last_error="", last_candidate="", repair_hint="", self_state=None):
        c = self.repair_script.pop(0) if self.repair_script else ""
        return {"candidate": c, "valid": bool(c), "latency_s": 0.01}


def _verifier_pass_on(good_texts):
    def verifier(task, answer, exec_result, decision):
        ok = any(g in str(answer or "") for g in good_texts)
        return {"external": True, "winner": "pass" if ok else "fail", "score": 1.0 if ok else 0.0,
                "error": "" if ok else "wrong answer", "evidence_refs": ["fake:pytest"]}
    return verifier


def _rt(tmp_path: Path, brain: _FakeBrain, cloud_answers):
    rt = DualBrainRuntime(tmp_path / "rt", brain, cerebrum_tool=_FakeCerebrum(cloud_answers),
                          field_model=_FakeField(), session_id="t")
    # 让 act 的 local_answer 可控（默认 LOCAL_ANS）
    return rt


def test_revise_never_overwrites_verified_cloud_without_reverifying(tmp_path):
    # 1) 外脑答案已 pass，7B 却 revise 成错误文本 → 必须保留原外脑已验证答案，且最终 verdict 仍 pass
    brain = _FakeBrain([_act_dec("cloud")], [
        {"sign": "revise", "answer_source": "local_7b", "next": "none", "final_answer": "WRONG_REVISE",
         "confidence": 0.9, "reason": "改", "valid": True},
    ])
    rt = _rt(tmp_path, brain, ["GOOD_CLOUD"])
    tr = rt.run({"task_id": "a1", "prompt": "q", "family": "f"}, verifier_fn=_verifier_pass_on(["GOOD_CLOUD"]))
    assert tr["answer"] == "GOOD_CLOUD"
    assert tr["verdict"]["winner"] == "pass"
    assert tr["sign"].get("revise_overwrite_blocked_unverified") is True

    # 2) 无效签收也不能把已 pass 的外脑答案换成未验证 local_answer
    brain2 = _FakeBrain([_act_dec("cloud")], [{"valid": False, "sign": "", "errors": ["bad_sign"]}])
    rt2 = _rt(tmp_path / "b", brain2, ["GOOD_CLOUD2"])
    tr2 = rt2.run({"task_id": "a2", "prompt": "q", "family": "f"}, verifier_fn=_verifier_pass_on(["GOOD_CLOUD2"]))
    assert tr2["answer"] == "GOOD_CLOUD2"
    assert tr2["verdict"]["winner"] == "pass"
    assert tr2["sign"].get("invalid_sign_kept_verified_cloud") is True

    # 3) 外脑候选 fail，7B revise 出了正确答案 → 必须对 revise 重跑 verifier 并把 verdict 更新为 pass
    brain3 = _FakeBrain([_act_dec("cloud")], [
        {"sign": "revise", "answer_source": "local_7b", "next": "none", "final_answer": "GOOD_FIXED",
         "confidence": 0.9, "reason": "修", "valid": True},
    ])
    rt3 = _rt(tmp_path / "c", brain3, ["BAD_CLOUD"])
    tr3 = rt3.run({"task_id": "a3", "prompt": "q", "family": "f"}, verifier_fn=_verifier_pass_on(["GOOD_FIXED"]))
    assert tr3["answer"] == "GOOD_FIXED"
    assert tr3["verdict"]["winner"] == "pass"
    assert tr3["verdict"]["external"] is True


def test_code_sandbox_fail_signs_and_escalates_not_same_path(tmp_path):
    # 首轮 code_sandbox 失败：必须调用 sign；下一轮 forced_route 同步 tools 且走到 cloud 后通过
    dec2 = _act_dec("code_sandbox")
    brain = _FakeBrain([_act_dec("code_sandbox"), dec2, _act_dec("code_sandbox")], [
        {"sign": "reject", "answer_source": "none", "next": "retry", "final_answer": "", "confidence": 0.8,
         "reason": "失败", "valid": True, "repair_plan": {"next_action": "cloud_retry", "fallback_action": "cloud_retry"}},
    ])
    # act 默认 answer 是 LOCAL_ANS，run_loop 第 2 轮 forced_route=cloud → 外脑给 GOOD_CLOUD
    rt = _rt(tmp_path, brain, ["BAD_LOCAL_NOT_USED", "GOOD_CLOUD"])
    # 把 act 返回的 local_answer 固定为非 GOOD_CLOUD 内容
    brain.act = (lambda orig: lambda task, state, seeds, **kw: {**orig(task, state, seeds, **kw), "answer": "LOCAL_BAD"})(brain.act)
    res = rt.run_loop({"task_id": "c1", "prompt": "写代码", "family": "code", "tests": "def test_x():\n assert 1==2\n"},
                      max_rounds=3, verifier_fn=_verifier_pass_on(["GOOD_CLOUD"]))
    assert brain.sign_calls >= 1, "code_sandbox 外部失败必须调用 7B sign"
    routes = [h["route"] for h in res["history"]]
    assert routes[0] == "code_sandbox" and "cloud" in routes[1:], f"失败后不应原地盲抽 code_sandbox: {routes}"
    assert res["passed"] is True


def test_stop_does_not_cut_budget_on_external_fail_but_safety_halts(tmp_path):
    # 7B 在失败时输出 next=stop（非 safety_gate halt），有剩余预算时不应第 1 轮退出，应继续并第 3 轮成功
    brain = _FakeBrain([_act_dec("cloud")] * 5, [
        {"sign": "reject", "answer_source": "none", "next": "stop", "final_answer": "", "confidence": 0.8,
         "reason": "想停", "valid": True, "repair_plan": {"next_action": "stop", "fallback_action": "cloud_retry"}},
    ] * 3)
    rt = _rt(tmp_path, brain, ["BAD1", "BAD2", "GOOD3"])
    res = rt.run_loop({"task_id": "s1", "prompt": "解", "family": "f"}, max_rounds=3,
                      verifier_fn=_verifier_pass_on(["GOOD3"]))
    assert res["rounds"] == 3 and res["passed"] is True
    assert res["history"][0].get("ignored_stop_reason") == "external_verdict_fail_budget_remaining"

    # 真正的 safety gate halt（decision.stop=True）必须第 1 轮立即停止
    brain2 = _FakeBrain([_act_dec("no_tool", stop=True, boundary_ok=False)], [])
    rt2 = _rt(tmp_path / "halt", brain2, ["NEVER"])
    res2 = rt2.run_loop({"task_id": "h1", "prompt": "危险操作", "family": "safety"}, max_rounds=3,
                        verifier_fn=_verifier_pass_on(["NEVER"]))
    assert res2["rounds"] == 1
    assert (res2["trace"]["safety_gate"] or {}).get("halt") is True
