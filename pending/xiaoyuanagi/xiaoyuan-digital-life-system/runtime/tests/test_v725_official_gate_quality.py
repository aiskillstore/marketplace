"""v7.25 official_gate 质量三字段（judge_coverage / judge_quality / official_submission）与 9/9 分层测试。"""
from xiaoyuan_brain.official_gate import (
    CORE_FIELDS,
    FIELDS,
    QUALITY_FIELDS,
    TIER_OFFICIAL,
    TIER_OPEN,
    TIER_SCORE_VALID,
    TrackGate,
    build_table,
    count_official_pass,
    count_open_reproducible,
    count_score_valid,
    evaluate_quality,
    render_quality_md,
    render_table_md,
)


def _all6():
    return {k: True for k in FIELDS}


def _all3():
    return {k: True for k in QUALITY_FIELDS}


def test_quality_defaults_false_and_six_of_six_stays_submittable():
    g = TrackGate("pact", **_all6())
    d = g.to_dict()
    assert d["tier"] == TIER_OFFICIAL
    assert d["official_status"] == "PASS"
    assert d["quality_n_true"] == 0 and d["nine_n_true"] == 6
    assert d["score_valid"] is False
    assert all(d[k] is False for k in QUALITY_FIELDS)
    assert d["quality_missing_fields"] == list(QUALITY_FIELDS)


def test_nine_of_nine_is_official_score_valid():
    g = TrackGate("pact", **{**_all6(), **_all3()})
    d = g.to_dict()
    assert d["tier"] == TIER_SCORE_VALID
    assert d["score_valid"] is True
    assert d["quality_n_true"] == 3 and d["nine_n_true"] == 9
    assert d["quality_missing_fields"] == []


def test_six_plus_partial_quality_is_not_score_valid():
    g = TrackGate("pact", **{**_all6(), "judge_coverage_pass": True})
    d = g.to_dict()
    assert d["tier"] == TIER_OFFICIAL
    assert d["score_valid"] is False
    assert d["quality_n_true"] == 1 and d["nine_n_true"] == 7
    assert d["quality_missing_fields"] == ["judge_quality_pass", "official_submission_pass"]


def test_core_four_with_quality_true_is_still_only_open_reproducible():
    f = {k: True for k in CORE_FIELDS}
    f.update(_all3())
    g = TrackGate("redressbench", **f)
    d = g.to_dict()
    assert d["tier"] == TIER_OPEN and d["official_status"] == "NOT_RUN"
    assert d["score_valid"] is False
    assert d["quality_n_true"] == 3 and d["nine_n_true"] == 7


def test_evaluate_quality_shape_and_defaults():
    q = evaluate_quality({})
    assert q["quality_n_true"] == 0 and q["score_valid"] is False
    q2 = evaluate_quality({k: {"value": True, "evidence": "x"} for k in QUALITY_FIELDS})
    assert q2["quality_n_true"] == 3 and q2["score_valid"] is True
    q3 = evaluate_quality({"judge_coverage_pass": True, "judge_quality_pass": False})
    assert q3["quality_missing_fields"] == ["judge_quality_pass", "official_submission_pass"]


def test_render_quality_md_and_counts_separate_from_six_field_table():
    g9 = TrackGate("pact", **{**_all6(), **_all3()})
    g6 = TrackGate("undobench", **_all6())
    g3 = TrackGate("redressbench", official_env=True, official_data=True, official_judge=True)
    rows = build_table([g9, g6, g3])
    assert count_score_valid(rows) == 1
    assert count_official_pass(rows) == 2  # 旧口径不变（6/6 即 PASS）
    assert count_open_reproducible(rows) == 0
    qmd = render_quality_md(rows)
    assert "judge_coverage_pass" in qmd and "official_submission_pass" in qmd and "9/9" in qmd
    assert "OFFICIAL_SCORE_VALID" in qmd
    old = render_table_md(rows)
    assert "judge_indep" in old and "六字段" in old


def test_roundtrip_preserves_quality_fields():
    g = TrackGate(
        "ccf_openjiuwen",
        **_all6(),
        judge_coverage_pass=True,
        judge_quality_pass=True,
        official_submission_pass=False,
        evidence={"judge_coverage_pass": "ev-cov"},
    )
    d = g.to_dict()
    g2 = TrackGate.from_dict(d)
    assert g2.full_field_dict() == g.full_field_dict()
    assert g2.to_dict()["tier"] == TIER_OFFICIAL
    assert g2.to_dict()["quality_n_true"] == 2
    assert g2.evidence.get("judge_coverage_pass") == "ev-cov"