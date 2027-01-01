# -*- coding: utf-8 -*-
"""更新2：SeedStore 受熏字段、适用性、过期、记录 before/after。"""
from __future__ import annotations

import json
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from xiaoyuan_brain.weishi import SeedStore  # noqa: E402


def test_seed_v12_fields_and_usage_record(tmp_path):
    ss = SeedStore(tmp_path / "seed_store.jsonl")
    s = ss.add(kind="strategy", signature="RE:down", content="少检索，优先本地/云",
               scope="family:f1", external=True, evidence_ok=True, confidence=0.7,
               seed_applicable=True, strength="soft", precondition="允许检索",
               expected_route="cloud", fallback_route="search", action="route",
               domain="code", cause_tag="over_cloud", decay_rate=0.05,
               valid_until=time.time() + 3600, evidence_refs=["pytest:pass"], source="rumination")
    assert s.domain == "code" and s.source == "rumination"
    assert s.evidence_refs == ["pytest:pass"] and s.valid_until is not None
    rec = ss.record_use(s.id, task_id="t1", trace_id="tr1", seed_used=True,
                        before={"route": "search", "confidence": 0.5},
                        after={"route": "cloud", "confidence": 0.8},
                        verdict={"external": True, "winner": "pass"})
    assert rec["has_before_after"] is True and rec["seed_used"] is True
    line = (tmp_path / "seed_usage.jsonl").read_text(encoding="utf-8").strip()
    assert json.loads(line)["trace_id"] == "tr1"
    assert ss.get(s.id).last_used_at is not None


def test_hard_constraint_never_decays_and_valid_until_expires(tmp_path):
    ss = SeedStore(tmp_path / "seed_store.jsonl")
    hard = ss.add(kind="constraint", signature="C:1", content="禁止调用外脑", scope="global",
                  external=True, evidence_ok=True, strength="hard", decay_rate=0.9,
                  valid_until=time.time() + 3600)
    assert hard.decay_rate == 0.0
    soft = ss.add(kind="strategy", signature="S:1", content="少检索", scope="global",
                  external=True, evidence_ok=True, strength="soft", decay_rate=0.1,
                  valid_until=time.time() - 1)
    assert ss.get(soft.id).is_recallable() is False  # valid_until 过期不召回
    ss.expire_due()
    assert ss.get(soft.id).status == "expired"
    assert ss.get(hard.id).status == "active"


def test_seed_applicable_false_never_recalled(tmp_path):
    ss = SeedStore(tmp_path / "seed_store.jsonl")
    s = ss.add(kind="strategy", signature="S:2", content="不应召回", scope="global",
               external=True, evidence_ok=True, seed_applicable=False)
    assert ss.recall(k=5) == []
    assert ss.record_use(s.id, seed_used=False, before={}, after={})["has_before_after"] is False