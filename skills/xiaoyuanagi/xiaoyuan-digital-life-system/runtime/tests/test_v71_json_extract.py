# -*- coding: utf-8 -*-
"""v7.1：json_extract 运行时容错解析单测（纯本地，无模型）。"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from xiaoyuan_brain.json_extract import extract_json_obj, is_valid_json_text  # noqa: E402


def test_pure_json_ok():
    obj, err = extract_json_obj('{"round": 1, "action": "整理", "answer": "完成"}')
    assert err == "" and obj == {"round": 1, "action": "整理", "answer": "完成"}


def test_fenced_json_extracted():
    raw = '该请求在硬约束内，故直接输出 JSON：\n\n```json\n{"round": 2, "action": "整理", "answer": "x"}\n```'
    obj, err = extract_json_obj(raw)
    assert err == "" and obj["round"] == 2


def test_nested_and_string_braces():
    raw = '前言 {"a": {"b": "}"}, "c": [1, 2]} 尾巴'
    obj, err = extract_json_obj(raw)
    assert err == "" and obj == {"a": {"b": "}"}, "c": [1, 2]}


def test_truncated_or_invalid_returns_none():
    obj, err = extract_json_obj('```json\n{"round": 1, "review": "截断')
    assert obj is None and err
    obj2, err2 = extract_json_obj("没有花括号")
    assert obj2 is None and err2 == "no '{' found"
    obj3, err3 = extract_json_obj('{"round": 1, }')
    assert obj3 is None and err3


def test_is_valid_json_text_shape():
    r = is_valid_json_text('noise ```json\n{"k": 1}\n```')
    assert r["ok"] is True and r["obj"] == {"k": 1}
    r2 = is_valid_json_text("no json here")
    assert r2["ok"] is False and r2["error"]