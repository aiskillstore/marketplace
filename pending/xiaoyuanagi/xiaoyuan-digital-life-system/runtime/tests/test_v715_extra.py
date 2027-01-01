# -*- coding: utf-8 -*-
"""v7.15 增补测试：检索查询词清洗（dual_brain._search_query_for）与 360 无 key 兜底解析器。"""
from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))


def test_search_query_prefers_explicit_field():
    from xiaoyuan_brain.dual_brain import _search_query_for
    assert _search_query_for({"search_query": "三峡 装机容量", "prompt": "请检索并回答"}, "垃圾") == "三峡 装机容量"


def test_search_query_strips_chinese_instruction_shell():
    from xiaoyuan_brain.dual_brain import _search_query_for
    q = _search_query_for({"prompt": "请上网检索并回答：长江三峡水电站的装机容量是多少？请用 search 工具检索后再答。"}, "先")
    assert q == "长江三峡水电站的装机容量是多少"


def test_search_query_strips_english_instruction_shell():
    from xiaoyuan_brain.dual_brain import _search_query_for
    q = _search_query_for({"prompt": "Search the web: what is the capital of Australia? Use the search tool, then answer."}, "堪培拉")
    assert q.lower().startswith("what is the capital of australia")


def test_search_query_never_falls_back_to_answer_when_prompt_usable():
    from xiaoyuan_brain.dual_brain import _search_query_for
    q = _search_query_for({"prompt": "请联网检索：杭州西湖是哪一年列入世界文化遗产的？请使用 search 工具检索后再回答。"}, "先")
    assert "杭州西湖" in q and q != "先"


def test_so360_parser_filters_internal_links():
    from xiaoyuan_brain.tools import SearchBackend
    b = SearchBackend()

    class _R:
        status_code = 200

        def raise_for_status(self):
            return None

        text = (
            '<li class="res-list a"><h3><a href="https://news.so.com/ns?q=x">内部聚合</a></h3><span>skip</span></li>'
            '<li class="res-list b"><style>.x{}</style><h3><a href="https://example.org/a">量子计算进展</a></h3>'
            '<p>正文摘要 量子计算</p></li>'
        )

    import requests as _rq

    orig_get = _rq.get

    def fake_get(*a, **k):
        return _R()

    _rq.get = fake_get  # type: ignore[assignment]
    try:
        items = b._search_so360("量子计算 最新进展", k=5, timeout=5)
    finally:
        _rq.get = orig_get
    assert len(items) == 1
    assert items[0]["url"] == "https://example.org/a"
    assert "量子计算进展" in items[0]["title"]
    assert ".x{}" not in items[0]["snippet"]