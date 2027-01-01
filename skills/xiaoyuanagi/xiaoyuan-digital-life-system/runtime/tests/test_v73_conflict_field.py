# -*- coding: utf-8 -*-
"""v7.3 单测：冲突裁决 resolve_conflict / judge_claim(rule_resolution) / 7 特征 / F 场强台账。"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from xiaoyuan_brain.evidence import judge_claim, resolve_conflict, make_record  # noqa: E402
from xiaoyuan_brain.evidence_calibrator import FEATURES_V73, features_from_row_v73  # noqa: E402
from xiaoyuan_brain.field_ledger import FieldLedger, bootstrap_f_ci, verdict_from, validate_record  # noqa: E402

D_COMPLETE = {"format_ok": True, "one_retained": True, "consistent": True}
D_BAD = {"format_ok": True, "one_retained": False, "consistent": False}
G_OK = {"grounding": 0.6, "reason_words": 1.0}
G_LOW = {"grounding": 0.0, "reason_words": 0.5}


def test_agree_resolved():
    r = resolve_conflict(bare="B", final="B", draft=D_BAD, grounding=G_LOW)
    assert r["resolved"] and r["method"] == "agree" and r["winner"] == "B"


def test_conflict_complete_grounded_resolved_to_struct():
    r = resolve_conflict(bare="A", final="C", draft=D_COMPLETE, grounding=G_OK)
    assert r["resolved"] and r["method"] == "rule_struct_verified" and r["winner"] == "C"


def test_conflict_not_grounded_unresolved():
    r = resolve_conflict(bare="A", final="C", draft=D_COMPLETE, grounding=G_LOW)
    assert not r["resolved"] and r["method"] == "unresolved"


def test_conflict_draft_incomplete_unresolved():
    r = resolve_conflict(bare="A", final="C", draft=D_BAD, grounding=G_OK)
    assert not r["resolved"]


def test_only_struct_single_source():
    assert resolve_conflict(bare="", final="D", draft=D_COMPLETE, grounding=G_OK)["method"] == "single_struct_verified"
    assert resolve_conflict(bare="", final="D", draft=D_BAD, grounding=G_OK)["resolved"] is False
    assert resolve_conflict(bare="D", final="", draft=D_BAD, grounding=G_LOW)["resolved"] is False


def test_judge_claim_rule_resolution_overrides_conflict():
    ev = [make_record("consensus", "bare_struct", quote="bare=A struct=C", result="contradict"),
          make_record("validator", "draft_format", quote="ok", result="support")]
    j_no = judge_claim(evidence=ev, conflict_unresolved=True)
    assert j_no["abstain"] is True and j_no["support_state"] == "UNKNOWN"
    j_yes = judge_claim(evidence=ev, conflict_unresolved=False, rule_resolution="rule_struct_verified")
    assert j_yes["abstain"] is False and j_yes["support_state"] == "SUPPORTED"
    assert "conflict_resolved_by_rule" in j_yes["reason"]
    # 没有支持证据时不能靠 rule_resolution 强判
    ev2 = [make_record("consensus", "bare_struct", quote="x", result="contradict")]
    j2 = judge_claim(evidence=ev2, conflict_unresolved=False, rule_resolution="rule_struct_verified")
    assert j2["abstain"] is True


def test_features_v73_continuous():
    f = features_from_row_v73({"agreement": True, "format_ok": True, "one_retained": True, "consistent": True,
                               "grounding": 0.42, "reason_words": 0.8, "resolved_conflict": True})
    assert set(f.keys()) == set(FEATURES_V73) and len(FEATURES_V73) == 7
    assert abs(f["grounding_score"] - 0.42) < 1e-9 and f["resolved_conflict"] == 1.0


def test_field_ledger_bootstrap_and_verdict():
    pos = [1.0] * 30
    r = bootstrap_f_ci(pos, n_boot=500)
    assert r["F"] == 1.0 and r["ci95"][0] > 0 and verdict_from(r["F"], r["ci95"], 30) == "POSITIVE"
    neg = [-1.0] * 30
    r2 = bootstrap_f_ci(neg, n_boot=500)
    assert verdict_from(r2["F"], r2["ci95"], 30) == "NEGATIVE"
    assert verdict_from(0.0, [-0.1, 0.1], 30) == "ZERO"
    assert verdict_from(0.5, [0.2, 0.8], 29) == "INSUFFICIENT"


def test_field_ledger_append_and_validate(tmp_path):
    led = FieldLedger(tmp_path / "fl.jsonl")
    rec = {"field_id": "x", "owner": "o", "s": {"type": "binary"}, "b": "answer_correct", "n_pairs": 12,
           "p_s": 0.5, "p_not_s": 0.5, "F": 0.0, "ci95": [-0.2, 0.2], "confounds": [], "seed_used_strict": 0,
           "seed_credit": 0.0, "verdict": "INSUFFICIENT", "evidence_ref": "e"}
    led.append(rec)
    assert len(led.rows()) == 1 and led.latest("x")["n_pairs"] == 12
    assert validate_record(rec) == []
    try:
        led.append({"field_id": "bad"})
        raise AssertionError("should raise")
    except ValueError:
        pass