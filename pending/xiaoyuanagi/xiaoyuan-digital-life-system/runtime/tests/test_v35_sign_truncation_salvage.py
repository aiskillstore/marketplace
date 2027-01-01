# -*- coding: utf-8 -*-
"""parse_sign_output 截断容错单测：不篡改模型决策，只打捞已完整闭合的顶层字段。"""
from xiaoyuan_brain.integrated_brain import parse_sign_output, validate_sign_output


def _full_sign():
    return {
        "sign": "revise", "reason": "外部判错，按约束修订", "answer_source": "local_7b",
        "confidence": 0.88, "evidence_refs": ["checker:x:fail"], "next": "none",
        "final_answer": "0.045",
        "repair_plan": {"failure_mode": "format_error", "error_locator": "final_answer",
                        "repair_hint": "按约束修订格式并输出正确 final_answer",
                        "candidate_id": "cand-01", "next_action": "none", "fallback_action": "cloud_retry"},
    }


import json


def test_complete_sign_unchanged():
    raw = "<SIGN>" + json.dumps(_full_sign(), ensure_ascii=False) + "</SIGN>"
    obj, err = parse_sign_output(raw)
    assert err == ""
    assert obj == _full_sign()
    v = validate_sign_output(obj)
    assert v["valid"] and v["sign"] == "revise" and v["final_answer"] == "0.045"


def test_missing_close_tag_but_complete_json():
    raw = "<SIGN>" + json.dumps(_full_sign(), ensure_ascii=False)
    obj, err = parse_sign_output(raw)
    assert obj is not None and obj["sign"] == "revise"
    assert err == "salvaged_missing_close_tag"
    assert validate_sign_output(obj)["valid"]


def test_truncated_repair_plan_salvages_core_fields():
    s = json.dumps(_full_sign(), ensure_ascii=False)
    cut = s[:s.index('"repair_plan"') + 60]
    raw = "<SIGN>" + cut  # max_new_tokens 在 repair_plan 中途切断，无 </SIGN>
    obj, err = parse_sign_output(raw)
    assert obj is not None and err == "salvaged_truncated_tail"
    assert obj["sign"] == "revise"
    assert obj["final_answer"] == "0.045"
    assert obj["answer_source"] == "local_7b"
    assert obj["next"] == "none"
    assert "repair_plan" not in obj
    v = validate_sign_output(obj)
    assert v["valid"] and v["sign"] == "revise" and v["final_answer"] == "0.045"


def test_truncated_string_value_dropped_not_invented():
    s = json.dumps(_full_sign(), ensure_ascii=False)
    cut = s[:s.index('"final_answer"') + 18]  # final_answer 字符串未闭合
    raw = "<SIGN>" + cut
    obj, err = parse_sign_output(raw)
    assert obj is not None and err == "salvaged_truncated_tail"
    assert obj["sign"] == "revise"
    assert "final_answer" not in obj  # 残缺字符串不编造、不带入
    assert obj["reason"] == "外部判错，按约束修订"


def test_braces_and_escaped_quotes_inside_strings_do_not_break_salvage():
    d = _full_sign()
    d["reason"] = '包含花括号 } { 与引号 \\" 以及 [方括号]，测试嵌套计数不被字符串干扰'
    s = json.dumps(d, ensure_ascii=False)
    cut = s[:s.index('"repair_plan"') + 35]
    obj, err = parse_sign_output("<SIGN>" + cut)
    assert obj is not None and err == "salvaged_truncated_tail"
    assert obj["reason"] == d["reason"]
    assert obj["final_answer"] == "0.045"


def test_garbage_or_missing_sign_still_none():
    assert parse_sign_output("没有任何标签的普通回答")[0] is None
    obj, _ = parse_sign_output("<SIGN>{\"reason\":\"还没写完sign字段就被截断")
    assert obj is None
