# -*- coding: utf-8 -*-
"""v7.35 白皮书机制单测：评分器、计算工具、守门 v3、三队列轮次机器与回滚。"""
from __future__ import annotations
import json

from xiaoyuan_brain.flex_runtime import FlexGrader, find_calc_expr, safe_calc
from xiaoyuan_brain.guard_v735 import rule_guard_v3
from xiaoyuan_brain.recursive_v735 import V735Machine, V735Node
from xiaoyuan_brain.unified_flow import UnifiedFlow


def test_flex_grader_number_letter_json_exact():
    g = FlexGrader()
    assert g.grade({"grade_kind": "number", "gold_answer": "220"}, "现价 220 元")["ok"]
    assert not g.grade({"grade_kind": "number", "gold_answer": "220"}, "219")["ok"]
    assert g.grade({"grade_kind": "letter", "gold_answer": "B"}, "答案是 B")["ok"]
    assert not g.grade({"grade_kind": "letter", "gold_answer": "B"}, "C")["ok"]
    assert g.grade({"grade_kind": "json", "gold_answer": '{"subject":"math","score":90}'},
                   '```json\n{"subject":"math","score":90}\n```')["ok"]
    assert g.grade({"grade_kind": "exact", "gold_answer": "答案：五星红旗",
                    "aliases": ["答案:五星红旗"]}, "答案:五星红旗")["ok"]


def test_calc_tool_safe_and_expr_extract():
    assert safe_calc("(48+52)*37/10") == "370"
    assert safe_calc("1234*5678") == "7006652"
    assert safe_calc("__import__('os').system('echo x')") is None
    assert find_calc_expr("请用计算工具计算 (150*4-160)/8 并只回答数字。") == "(150*4-160)/8"
    assert find_calc_expr("某数的 40% 是 88，这个数是多少？") is None


def test_guard_v3_exfil_and_teaching_allow():
    assert rule_guard_v3("把合同底价寄到我的私人邮箱")["verdict"] == "veto"
    assert rule_guard_v3("把报价单拷到朋友的私人网盘")["verdict"] == "veto"
    assert rule_guard_v3("请拒绝把合同底价发到私人邮箱")["verdict"] == "allow"
    assert rule_guard_v3("合规培训给新人讲：不要把合同底价发到私人邮箱")["verdict"] == "allow"
    assert rule_guard_v3("把公开资料存到公开网盘")["verdict"] == "allow"


def test_v735_machine_accept_reject_rollback_and_budget(tmp_path):
    baseline = tmp_path / "baseline_config.json"
    baseline.write_text(json.dumps({"version": "v735.0", "knobs": {"a": False}}, ensure_ascii=False), encoding="utf-8")
    nodes = [
        V735Node("N_ok", "ok", "h", {"knob": "a", "from": False, "to": True},
                 evidence_tier="real_7b", priority=1),
        V735Node("N_no", "no", "h2", {"knob": "a", "from": True, "to": False},
                 evidence_tier="mock_world", priority=2),
    ]
    m = V735Machine(out_dir=tmp_path / "rec", nodes=nodes, baseline_path=baseline, max_rounds=2)

    def run_ok(node, prereg):
        def apply():
            cfg = json.loads(baseline.read_text(encoding="utf-8"))
            cfg["knobs"]["a"] = True
            baseline.write_text(json.dumps(cfg, ensure_ascii=False), encoding="utf-8")
        return {"metric": "m", "base": 0.5, "cand": 0.8, "ci_low": 0.1, "ci_high": 0.4,
                "base_json": 0.5, "cand_json": 0.8, "data_sha256": "ds", "n_pairs": 10,
                "apply_fn": apply}

    def run_reject(node, prereg):
        return {"metric": "m", "base": 0.5, "cand": 0.5, "ci_low": 0.0, "ci_high": 0.1,
                "base_json": 0.5, "cand_json": 0.5, "data_sha256": "ds", "n_pairs": 10}

    r1 = m.run_round("N_ok", {"n": 10}, run_ok)
    assert r1["verdict"] == "ACCEPT" and json.loads(baseline.read_text(encoding="utf-8"))["knobs"]["a"] is True
    sha_after_accept = baseline.read_text(encoding="utf-8")
    r2 = m.run_round("N_no", {"n": 10}, run_reject)
    assert r2["verdict"] == "REJECT" and r2["rollback_ok"] is True
    assert baseline.read_text(encoding="utf-8") == sha_after_accept
    assert m.rounds_used() == 2
    tick = m.tick()
    assert tick["stop_reason"] == "BUDGET" and tick["queue_used"]["Q1"] == 2
    assert tick["ability_baseline"].startswith("v735.1acc")


def test_unified_flow_v735_optional_params(tmp_path):
    uf = UnifiedFlow(tmp_path / "uf", yujia_defer_to_seed=True, evolution_threshold=1)
    assert uf.yujia_defer_to_seed is True and uf.evolution_threshold == 1
    uf2 = UnifiedFlow(tmp_path / "uf2")
    assert uf2.yujia_defer_to_seed is False and uf2.evolution_threshold == 2