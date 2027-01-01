# -*- coding: utf-8 -*-
"""v7.1 P1 单测：中文 grounding / 校准器 / 默认 on 相关。"""
from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from xiaoyuan_brain.evidence_calibrator import EvidenceCalibrator, features_from_row  # noqa: E402
from xiaoyuan_brain.process_verifier import parse_draft, score_grounding, _tokens  # noqa: E402


def _zh_draft():
    return ("A: 排除 - 扇子是夏天用的\n"
            "B: 保留 - 能保温的杯子适合冬天\n"
            "C: 排除 - 凉鞋不能保暖\n"
            "D: 排除 - 玻璃杯容易碎\n"
            "最终答案：B")


def test_tokens_supports_chinese_bigrams_and_english():
    t = _tokens("能保温 适合冬天; the insulator keeps warm")
    assert "保温" in t and "冬天" in t
    assert "insulator" in t and "the" not in t


def test_chinese_grounding_not_zero():
    q = "冬天出门需要什么？"
    choices = {"A": "扇子", "B": "能保温的杯子", "C": "凉鞋", "D": "玻璃杯"}
    d = parse_draft(_zh_draft())
    assert d["format_ok"] and d["one_retained"] and d["consistent"] and d["final"] == "B"
    gr = score_grounding(d, choices, q)
    assert gr["grounding"] > 0.0, gr
    assert gr["reason_words"] >= 0.75, gr


def test_chinese_ungrounded_reason_stays_low():
    q = "冬天出门需要什么？"
    choices = {"A": "扇子", "B": "雨伞", "C": "凉鞋", "D": "眼镜"}
    d = parse_draft("A: 排除 - 随意的理由\nB: 保留 - 随意的理由\nC: 排除 - 随意的理由\nD: 排除 - 随意的理由\n最终答案：B")
    gr = score_grounding(d, choices, q)
    assert gr["grounding"] == 0.0, gr


def test_calibrator_fit_predict_and_persist(tmp_path):
    rows = []
    y = []
    # 构造可分的玩具 dev：全证据支持 → 正确；缺 consistent → 错
    for i in range(30):
        good = i % 2 == 0
        rows.append({"agreement": 1, "format_ok": 1, "one_retained": int(good), "consistent": int(good),
                     "grounding_ok": int(good)})
        y.append(1 if good else 0)
    cal = EvidenceCalibrator().fit(rows, y, meta={"src": "toy"})
    p_hi = cal.predict(rows[0])
    p_lo = cal.predict(rows[1])
    assert p_hi > 0.7 and p_lo < 0.3, (p_hi, p_lo)
    p = tmp_path / "cal.json"
    cal.save(p)
    cal2 = EvidenceCalibrator.load(p)
    assert cal2 is not None and abs(cal2.predict(rows[0]) - p_hi) < 1e-9
    feat = features_from_row({"agreement": True, "format_ok": True, "one_retained": True, "consistent": True,
                              "grounding": 0.5, "reason_words": 1.0})
    assert feat["grounding_ok"] == 1.0 and feat["agree"] == 1.0