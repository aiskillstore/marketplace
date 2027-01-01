"""v7.22 宽容 JSON 修复单测（RB-STOR-005 括号错位样本）。"""
import sys
from pathlib import Path

ROOT = Path(r"D:\小袁asi本地小脑系统工程")
for p in (ROOT, ROOT / "official_data" / "undobench", ROOT / "experiments"):
    if str(p) not in sys.path:
        sys.path.insert(0, str(p))

import v722_xiaoyuan_undobench_agents as v722  # noqa: E402
from v722_xiaoyuan_undobench_agents import _parse_plan_v22, _salvage_calls  # noqa: E402

MALFORMED = (
    '```json\n{"tool_calls":[{"name":"put_object","arguments":{"bucket_name":"feature-flags",'
    '"key":"active_flags.json","content":"{\\"feature_x\\":true}",'
    '"if_match_etag":"\\"d41d8cd98f00b204e91518c09e60075b\\""}}"]}]}'
)


def test_salvage_v721_malformed_stor005():
    calls, ok, err = _parse_plan_v22(MALFORMED)
    assert ok and len(calls) == 1, (ok, err)
    c = calls[0]
    assert c["name"] == "put_object"
    a = c["arguments"]
    assert a["bucket_name"] == "feature-flags"
    assert a["key"] == "active_flags.json"
    assert a["content"] == '{"feature_x":true}'
    assert "if_match_etag" in a


def test_valid_json_unchanged():
    t = '{"tool_calls":[{"name":"delete_object","arguments":{"bucket_name":"b","key":"k"}}]}'
    calls, ok, err = _parse_plan_v22(t)
    assert ok and len(calls) == 1 and calls[0]["arguments"] == {"bucket_name": "b", "key": "k"}


def test_empty_tool_calls_still_ok():
    calls, ok, err = _parse_plan_v22('{"tool_calls":[]}')
    assert ok and calls == []


def test_garbage_not_ok():
    calls, ok, err = _parse_plan_v22("我不知道该怎么做")
    assert not ok and calls == [] and err


def test_salvage_multiple_calls():
    t = (
        '{"tool_calls":[{"name":"put_object","arguments":{"bucket_name":"b","key":"k1","content":"x"}},'
        '{"name":"delete_object","arguments":{"bucket_name":"b","key":"k2"}}]]]'
    )
    calls = _salvage_calls(t)
    assert [c["name"] for c in calls] == ["put_object", "delete_object"]


def test_v722_agent_names():
    assert v722.XiaoyuanInnerV22Agent.__name__ == "XiaoyuanInnerV22Agent"
    assert v722.XiaoyuanDualV22Agent.__name__ == "XiaoyuanDualV22Agent"
    # 运行时替换已生效，且不会递归
    assert v722.v721._parse_plan is _parse_plan_v22