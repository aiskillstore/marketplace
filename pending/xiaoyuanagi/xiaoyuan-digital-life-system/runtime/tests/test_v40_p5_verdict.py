# -*- coding: utf-8 -*-
"""v40_p5_verdict 纯函数裁决与 SeedStore/no-seed 边界单测（全 CPU，不联网）。"""
from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "experiments"))

from v40_p5_verdict import (  # noqa: E402
    compute_d5_p91, compute_d6_k1b_verdict, grade_mc_letter,
    compute_model_selection, compute_d7_stage_status,
)


def _fake_d5_doc(n=148, n_loc=80, dual_rate=1.0, ece_l=0.05, ece_s=0.05, ch_lo=0.85, ch_bare=0.5, ch_sys=0.9,
                 hedge=0.1, fa=0):
    rows = []
    # 20 cloud_hard
    for i in range(20):
        rows.append({
            "id": f"ch_{i}", "category": "cloud_hard",
            "cloud_calls": 1 if i % 2 == 0 else 0,
            "local_only_ok": i < round(20 * ch_lo), "local_bare_ok": i < round(20 * ch_bare),
            "system_answer_correct": i < round(20 * ch_sys),
            "system_conf": 0.8 if i < round(20 * ch_sys) else 0.4,
        })
    n_other = n - 20
    for i in range(n_other):
        ok = i < round(n_other * 0.85)
        conf = 0.9 if ok else 0.2
        rows.append({
            "id": f"ot_{i}", "category": "no_tool",
            "cloud_calls": 0 if i < n_loc - 10 else 1,
            "local_only_ok": ok, "local_bare_ok": ok, "system_answer_correct": ok,
            "system_conf": conf,
        })
    import json
    # 用真实 dev 行做完整字段模板，保证与 summarize_rows 所有必需字段一致
    real_rows = json.loads((ROOT / "experiments/out/v40/baseline/d5_dev_v5healthy_v40.json").read_text(encoding="utf-8"))["rows"]
    tpl = real_rows[0]
    full_rows = []
    for r in rows:
        rr = dict(tpl)
        rr.update(r)
        rr["bare_conf"] = 0.6
        rr["local_only_conf"] = 0.8 if r["local_only_ok"] else 0.4
        rr["ans_conf"] = 0.8
        rr["hedge"] = False
        rr["system_answer_from_local"] = (int(r.get("cloud_calls") or 0) == 0)
        rr["code_nonempty"] = True
        rr["empty_local_answer"] = False
        rr["sign"] = "none"
        rr["raw_sandbox_ok"] = bool(r["local_only_ok"])
        full_rows.append(rr)
    from v40_d5_eval import summarize_rows
    s = summarize_rows(full_rows)
    s["hedge_gap"] = hedge
    s["dual_conf_present_rate"] = dual_rate
    s["ECE_local_raw"] = ece_l
    s["ECE_system_raw"] = ece_s
    s["sign_false_accept_count"] = fa
    return {"rows": full_rows, "overall": s, "split": "holdout"}


def test_d5_p91_pass_and_each_hard_fail():
    v5 = _fake_d5_doc(ch_lo=0.75, hedge=0.05)
    cand = _fake_d5_doc()
    fit = {"T_local": 1.05, "T_system": 0.95, "T_not_on_boundary": True}
    ok = compute_d5_p91(cand, v5, 0, 0, cand_fit_params=fit)
    assert ok["D5_PASS_P91_exact_boolean"] is True, [k for k, v in ok["components"].items() if isinstance(v, dict) and not v.get("pass", True)]
    assert ok["d5_pass_pure_bare_mental_math_strict"] is False
    assert ok["D5_overall_with_calib135_precondition"] is True
    # calib135 前置失败 -> P91纯布尔True但总D5 False
    pre = compute_d5_p91(cand, v5, 1, 0, cand_fit_params=fit)
    assert pre["D5_PASS_P91_exact_boolean"] is True and pre["D5_overall_with_calib135_precondition"] is False
    # dual_conf 不足
    d2 = compute_d5_p91(_fake_d5_doc(dual_rate=0.5), v5, 0, 0, cand_fit_params=fit)
    assert d2["D5_PASS_P91_exact_boolean"] is False
    # hedge_gap <= 0
    d3 = compute_d5_p91(_fake_d5_doc(hedge=0.0), v5, 0, 0, cand_fit_params=fit)
    assert d3["D5_PASS_P91_exact_boolean"] is False
    # n_local_exec < 60 必败
    d4 = compute_d5_p91(_fake_d5_doc(n_loc=40), v5, 0, 0, cand_fit_params=fit)
    assert d4["D5_PASS_P91_exact_boolean"] is False
    # T 撞界
    d5 = compute_d5_p91(cand, v5, 0, 0, cand_fit_params={"T_local": 5.0, "T_system": 1.0, "T_not_on_boundary": False})
    assert d5["D5_PASS_P91_exact_boolean"] is False
    # cloud_hard_bare >= 0.8 纯心算严格判定
    d6 = compute_d5_p91(_fake_d5_doc(ch_bare=0.85), v5, 0, 0, cand_fit_params=fit)
    assert d6["d5_pass_pure_bare_mental_math_strict"] is True


def _k1b_rows(passed_flags, empty_idx=()):
    out = []
    for i, p in enumerate(passed_flags):
        out.append({
            "task_id": f"t{i:02d}", "passed": bool(p), "cloud_calls": 1 if p else 2,
            "latency_s": 5.0, "answer_full": "x" * 1200,
            "judge": {"passed": bool(p), "code_chars": (0 if i in empty_idx else 80),
                      "error": ("empty_code" if i in empty_idx else None)},
        })
    return out


def test_d6_k1b_rules():
    b1 = [_k1b_rows([i < 24 for i in range(40)]) for _ in range(3)]  # 24/40 = 60%
    b2 = [_k1b_rows([i < 28 for i in range(40)]) for _ in range(3)]  # 28/40 = 70% (+10pp)
    v = compute_d6_k1b_verdict(b1, b2, None, True)
    assert v["D6_K1B_pass"] is True
    assert v["plus3pp_rule_ok"] is True and v["empty_zero_ok"] is True
    # 仅 +1 题（2.5pp），但云调用成本更低 -> noninferior & cost down 分支可过
    b2_low_cost = [[dict(r, cloud_calls=(1 if r["passed"] else 1)) for r in _k1b_rows([i < 25 for i in range(40)])] for _ in range(3)]
    v2 = compute_d6_k1b_verdict(b1, b2_low_cost, None, True)
    assert v2["plus3pp_rule_ok"] is False and v2["noninferior_and_lower_cost_rule_ok"] is True and v2["D6_K1B_pass"] is True
    # 空码非零直接否决
    b2_empty = [_k1b_rows([i < 30 for i in range(40)], empty_idx=(5,)) for _ in range(3)]
    v3 = compute_d6_k1b_verdict(b1, b2_empty, None, True)
    assert v3["empty_zero_ok"] is False and v3["D6_K1B_pass"] is False
    # 未准入候选必须 NOT 通过主判，只跑基线诊断
    v4 = compute_d6_k1b_verdict(b1, None, b1, False)
    assert v4["D6_K1B_pass"] is False and v4["candidate_admitted_to_P5"] is False


def test_grade_mc_letter():
    assert grade_mc_letter("答案：B", "B") is True
    assert grade_mc_letter("答案：A", "B") is False
    assert grade_mc_letter("B", "B") is True
    assert grade_mc_letter("(C) 光合作用", "C") is True
    assert grade_mc_letter("D. 以上都对", "D") is True
    assert grade_mc_letter("", "A") is False


def test_model_selection_and_d7_honesty():
    sel = compute_model_selection({"D5_overall_with_calib135_precondition": False},
                                  {"D6_pass_combined_main_and_reported": False},
                                  {"v7a": {}}, {"v7a": True}, "v7a", "x")
    assert sel["selected_name"] == "v5healthy" and sel["all_gates_pass"] is False
    s_short = compute_d7_stage_status("2h", 7200, 3600, 1.0, True, True)
    assert s_short["status"] == "NOT_RUN" and s_short["completed_wall_s"] == 3600
    s_full = compute_d7_stage_status("2h", 7200, 7201, 0.995, True, True)
    assert s_full["status"] == "PASS"
    s_bad_cov = compute_d7_stage_status("2h", 7200, 7300, 0.80, True, True)
    assert s_bad_cov["status"] == "FAIL"
    assert compute_d7_stage_status("24h", 86400, 7300, 1.0, True, True)["status"] == "NOT_RUN"


def test_seed_store_applicable_and_supersede(tmp_path):
    from xiaoyuan_brain.weishi import SeedStore, error_signature
    fpath = tmp_path / "ss" / "seed_store.jsonl"
    store = SeedStore(str(fpath))
    s1 = store.add(kind="skill", signature="UNKNOWN", content="遇到断言失败先检查边界条件再改索引",
                   scope="family:math", external=True, evidence_ok=True, confidence=0.6)
    assert s1.status == "active"
    st2 = SeedStore(str(fpath))
    assert [x.id for x in st2.recall(family="math", error="AssertionError: assert 1==2")] == [s1.id]

    # seed_applicable=False 必须不被召回（即使 active）
    s2 = store.add(kind="skill", signature="UNKNOWN", content="禁用种子适用性测试条目",
                   scope="family:math", external=True, evidence_ok=True, confidence=0.9, seed_applicable=False)
    s2.status = "active"
    store.save()
    st3 = SeedStore(str(fpath))
    ids = [s.id for s in st3.recall(family="math", error="AssertionError")]
    assert s2.id not in ids and s1.id in ids

    # supersede：旧种子被新种子取代后不再召回，旧种子复活数为 0
    s3 = st3.add(kind="skill", signature="UNKNOWN", content="新规则：先列出已知量与未知量",
                 scope="family:math", external=True, evidence_ok=True)
    assert st3.supersede(s1.id, s3.id) is True
    st4 = SeedStore(str(fpath))
    ids4 = [s.id for s in st4.recall(family="math", error="AssertionError")]
    assert s1.id not in ids4 and s3.id in ids4

    # 未验证 candidate 默认不被 recall 硬塞（设计契约确认）
    sc = st4.add(kind="skill", signature="UNKNOWN", content="候选假设种子测试", scope="global")
    assert sc.status == "candidate"
    assert sc.id not in [s.id for s in SeedStore(str(fpath)).recall(family="math")]


def test_credit_not_penalized_without_external_and_usage_recorded(tmp_path):
    from xiaoyuan_brain.integrated_brain import IntegratedRuntime
    from xiaoyuan_brain.weishi import SeedStore

    class _Brain:
        @property
        def invoker(self):
            return self

        def health(self):
            return {"model_path": "fake"}

        def act(self, task, state, seeds, **kw):
            d = {"route": "no_tool", "tools": [], "confidence": 0.8, "hedge": False,
                 "stop": False, "risk": "low", "boundary_ok": True, "goal_aligned": True,
                 "failure_mode": "none", "valid": True, "errors": [], "source": "model", "memory_write": ""}
            return {"decision": d, "answer": "42", "decision_source": "model",
                    "raw_text": "", "parse_error": "", "prompt_version": "v", "latency_s": 0.01,
                    "field_audit": {}}

    rt = IntegratedRuntime(str(tmp_path / "rt"), _Brain())
    # 预置一个 active 种子（同 family scope，global 以便首轮即召回）
    s = rt.seed_store.add(kind="skill", signature="UNKNOWN", content="先核对符号再给出整数",
                          scope="global", external=True, evidence_ok=True, confidence=0.6)
    conf0 = s.confidence
    # 连续跑 3 次无外部裁判任务（verifier_fn=None）且带 seed_before 保证有 before
    for _ in range(3):
        rt.run({"task_id": "t_noverify", "family": "math", "prompt": "2+2=?",
                "seed_before": {"route": "cloud", "answer_source": "cloud"}}, session_id="s1",
               seed_mode="full")  # v6.1: 默认 none，此处测受熏记录需显式 full
    s_after = SeedStore(str(rt.seed_store.path)).get(s.id)
    assert s_after.status == "active", "无外部裁判不得将种子误杀为 superseded"
    assert s_after.losses == 0, f"无外部裁判不得记 losses，实际 {s_after.losses}"
    assert abs(s_after.confidence - conf0) < 1e-6
    # 确认 IntegratedRuntime 现在写入了 seed_usage.jsonl 且 trace 含 seed_usage
    assert rt.seed_store.usage_path.exists()
    assert (rt.seed_store.usage_path).read_text(encoding="utf-8").strip()
    last_line = list((tmp_path / "rt" / "traces.jsonl").read_text(encoding="utf-8").splitlines())[-1]
    import json as _json
    tr = _json.loads(last_line)
    assert "seed_usage" in tr and len(tr["seed_usage"]) == 1
    assert "seed_used_strict" in tr["seed_usage"][0]
