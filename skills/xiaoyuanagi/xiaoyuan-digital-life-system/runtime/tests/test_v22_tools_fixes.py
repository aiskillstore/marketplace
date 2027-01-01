# -*- coding: utf-8 -*-
"""v2.2 单测：免 key 实时 RSS 搜索后端与外脑按配置选择模型。"""
from __future__ import annotations

import json
import sys
from pathlib import Path
from types import SimpleNamespace

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from xiaoyuan_brain.cerebrum_tool import CerebrumTool  # noqa: E402
from xiaoyuan_brain.tools import SearchBackend  # noqa: E402


def test_search_backend_disabled_fallback_returns_not_run(monkeypatch):
    monkeypatch.delenv("BRAVE_API_KEY", raising=False)
    monkeypatch.delenv("SERPER_API_KEY", raising=False)
    sb = SearchBackend(allow_bing_rss=False)
    assert sb.status()["available"] is False
    out = sb.search("test")
    assert out["status"] == "NOT_RUN" and out["results"] == []


def test_search_backend_parses_bing_rss(monkeypatch):
    monkeypatch.delenv("BRAVE_API_KEY", raising=False)
    monkeypatch.delenv("SERPER_API_KEY", raising=False)
    monkeypatch.delenv("XY_DISABLE_BING_RSS", raising=False)
    rss = (
        '<?xml version="1.0" encoding="utf-8"?><rss><channel>'
        '<item><title>T1</title><link>https://example.com/1</link>'
        '<description>desc &lt;b&gt;one&lt;/b&gt;</description><pubDate>today</pubDate></item>'
        '<item><title>T2</title><link>https://example.com/2</link>'
        '<description>desc two</description><pubDate>today</pubDate></item>'
        '</channel></rss>'
    )

    def fake_get(url, **kwargs):
        return SimpleNamespace(content=rss.encode("utf-8"), raise_for_status=lambda: None)

    import requests
    monkeypatch.setattr(requests, "get", fake_get)
    sb = SearchBackend()
    assert sb.status()["provider"] == "live_rss"
    out = sb.search("quantum error correction", k=2, timeout=5)
    assert out["provider"] == "bing_rss" and out["status"] == "OK"
    assert [r["url"] for r in out["results"]] == ["https://example.com/1", "https://example.com/2"]
    assert "desc" in out["results"][0]["snippet"] and "<b>" not in out["results"][0]["snippet"]


def test_search_backend_parses_google_news_rss(monkeypatch):
    monkeypatch.delenv("BRAVE_API_KEY", raising=False)
    monkeypatch.delenv("SERPER_API_KEY", raising=False)
    rss = (
        '<?xml version="1.0" encoding="utf-8"?><rss><channel>'
        '<item><title>新闻标题</title><link>https://news.example/1</link>'
        '<description>摘要</description><pubDate>today</pubDate></item>'
        '</channel></rss>'
    )

    def fake_get(url, **kwargs):
        return SimpleNamespace(content=rss.encode("utf-8"), raise_for_status=lambda: None)

    import requests
    monkeypatch.setattr(requests, "get", fake_get)
    sb = SearchBackend()
    out = sb.search("国际新闻 头条", k=1, timeout=5)
    assert out["provider"] == "google_news_rss" and out["status"] == "OK"
    assert out["results"][0]["title"] == "新闻标题"


def test_cerebrum_tool_uses_configured_model(tmp_path):
    cfg = tmp_path / "backend.json"
    cfg.write_text(json.dumps({"api_key": "x", "base_url": "http://127.0.0.1:9/v1",
                               "model": "cfg-model"}), encoding="utf-8")
    seen = {}

    def transport(req):
        seen.update(req)
        return {"content": json.dumps({"candidates": [{"answer": "ok"}]})}

    ct = CerebrumTool(cfg_path=cfg, transport=transport)
    out = ct.propose({"task": "t"})
    assert out["ok"] is True and seen["model"] == "cfg-model"
    assert out["model"] == "cfg-model" and ct.health()["model"] == "cfg-model"