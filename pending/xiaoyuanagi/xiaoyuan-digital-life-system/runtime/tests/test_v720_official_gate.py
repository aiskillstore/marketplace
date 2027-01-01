"""v7.21 official_gate 六字段门禁测试（v7.20 四字段收紧版）。"""
import json

import pytest

from xiaoyuan_brain.official_gate import (
    CORE_FIELDS,
    FIELDS,
    TIER_NOT_RUN,
    TIER_OFFICIAL,
    TIER_OPEN,
    TRACKS,
    TrackGate,
    build_table,
    count_official_pass,
    count_open_reproducible,
    evaluate_fields,
    probe_environment,
    render_table_md,
    signoff_status,
)


def test_only_all_six_true_is_official_pass():
    r = evaluate_fields({k: True for k in FIELDS})
    assert r["official_status"] == "PASS"
    assert r["tier"] == TIER_OFFICIAL
    assert r["allowed_official_pass"] is True
    assert r["n_true"] == 6 and r["core_n_true"] == 4 and r["missing_fields"] == []


def test_core_four_true_but_extra_false_is_open_reproducible_not_pass():
    f = {k: True for k in CORE_FIELDS}
    r = evaluate_fields(f)
    assert r["official_status"] == "NOT_RUN"
    assert r["tier"] == TIER_OPEN
    assert r["allowed_official_pass"] is False
    assert r["allowed_open_reproducible"] is True
    assert r["core_n_true"] == 4 and r["n_true"] == 4
    assert r["missing_fields"] == ["judge_independent", "protocol_independent"]


def test_three_of_four_is_not_four_of_four():
    f = {k: True for k in FIELDS}
    f["independent_signoff"] = False
    f["judge_independent"] = False
    f["protocol_independent"] = False
    r = evaluate_fields(f)
    assert r["official_status"] == "NOT_RUN"
    assert r["tier"] == TIER_NOT_RUN
    assert r["core_n_true"] == 3 and r["n_true"] == 3
    assert r["allowed_open_reproducible"] is False


@pytest.mark.parametrize("missing", FIELDS)
def test_any_field_false_is_not_run(missing):
    f = {k: True for k in FIELDS}
    f[missing] = False
    r = evaluate_fields(f)
    assert r["official_status"] == "NOT_RUN"
    assert r["allowed_official_pass"] is False
    assert r["n_true"] == 5
    assert r["missing_fields"] == [missing]


def test_dict_fields_shape_supported():
    r = evaluate_fields(
        {
            "official_env": {"value": True, "evidence": "x"},
            "official_data": {"value": True},
            "official_judge": {"value": False},
            "independent_signoff": {"value": False},
            "judge_independent": {"value": True},
            "protocol_independent": {"value": False},
        }
    )
    assert r["official_status"] == "NOT_RUN"
    assert r["n_true"] == 3 and r["core_n_true"] == 2


def test_simulated_evidence_never_counts_toward_gate():
    g = TrackGate(
        "undobench",
        official_env=False,
        official_data=False,
        official_judge=False,
        independent_signoff=False,
        simulated_evidence=[{"simulated": True, "simulated_verdict": "PASS", "crsr": 0.975}],
    )
    d = g.to_dict()
    assert d["official_status"] == "NOT_RUN"
    assert d["simulated_credited_to_gate"] is False
    assert all(d[k] is False for k in FIELDS)
    assert d["simulated_evidence"][0]["simulated_verdict"] == "PASS"


def test_track_gate_roundtrip_and_table_render():
    g = TrackGate(
        "undobench",
        official_env=True,
        official_data=True,
        official_judge=True,
        independent_signoff=False,
        judge_independent=True,
        protocol_independent=False,
        evidence={"official_data": "official repo frozen TEST v1.0.1"},
    )
    d = g.to_dict()
    assert d["official_status"] == "NOT_RUN"
    assert d["tier"] == TIER_NOT_RUN  # 核心只 3/4
    assert d["missing_fields"] == ["independent_signoff", "protocol_independent"]
    g2 = TrackGate.from_dict(d)
    assert g2.as_field_dict() == g.as_field_dict()
    rows = build_table([g, TrackGate("pact")])
    assert count_official_pass(rows) == 0
    md = render_table_md(rows)
    assert "UndoBench" in md and "NOT_RUN" in md and "PACT" in md and "judge_indep" in md


def test_open_reproducible_tier_counted_separately():
    g4 = TrackGate(
        "pact",
        official_env=True,
        official_data=True,
        official_judge=True,
        independent_signoff=True,
        judge_independent=False,
        protocol_independent=False,
    )
    rows = build_table([g4, TrackGate("h4")])
    assert count_official_pass(rows) == 0
    assert count_open_reproducible(rows) == 1
    assert rows[0]["tier"] == TIER_OPEN and rows[0]["official_status"] == "NOT_RUN"


def test_all_tracks_covered_and_default_not_run():
    assert len(TRACKS) == 7
    rows = build_table([TrackGate(t) for t in TRACKS])
    assert count_official_pass(rows) == 0
    assert all(r["official_status"] == "NOT_RUN" and r["tier"] == TIER_NOT_RUN for r in rows)


def test_probe_environment_shape_and_signoff_false(tmp_path):
    s = signoff_status(tmp_path)
    assert s["completed"] is False and s["count"] == 0
    d = tmp_path / "dist" / "independent_signoff"
    d.mkdir(parents=True)
    (d / "signoff.json").write_text(
        json.dumps({"signer": "external-person", "signed": True, "independent": True}),
        encoding="utf-8",
    )
    s2 = signoff_status(tmp_path)
    assert s2["completed"] is True and s2["count"] == 1
    (d / "signoff.json").write_text(
        json.dumps({"signer": "self", "signed": True, "independent": False}),
        encoding="utf-8",
    )
    assert signoff_status(tmp_path)["completed"] is False

    env = probe_environment(tmp_path)
    assert set(env["env_keys_present"]) >= {"E2B_API_KEY", "BRAVE_API_KEY", "SERPER_API_KEY"}
    assert "official_repos" in env and "undobench" in env["official_repos"]
    assert "independent_signoff" in env


def test_decode_console_utf16_and_wsl_error_text():
    from xiaoyuan_brain.official_gate import _decode_console

    msg = "未安装适用于 Linux 的 Windows 子系统。可通过运行 wsl.exe --install 进行安装。"
    raw = msg.encode("utf-16-le")
    assert "未安装" in _decode_console(raw)
    assert _decode_console(b"Ubuntu-22.04\r\ndocker-desktop\r\n").splitlines()[0] == "Ubuntu-22.04"
    assert _decode_console(b"") == ""