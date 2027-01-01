# -*- coding: utf-8 -*-
"""审计/回滚/工作记忆/外判/五心跳模块测试。"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from xiaoyuan_brain.audit import AuditLog  # noqa: E402
from xiaoyuan_brain.external_judge import ExternalJudge, make_pytest_judge  # noqa: E402
from xiaoyuan_brain.memory_buffer import WorkingMemory, sanitize_text  # noqa: E402
from xiaoyuan_brain.rollback import NegativeGainGate, RollbackManager  # noqa: E402
from xiaoyuan_brain.self_daemon import SelfDaemon  # noqa: E402
from xiaoyuan_brain.tools import LocalCodeSandbox  # noqa: E402


def test_audit_hash_chain_and_tamper(tmp_path):
    al = AuditLog(tmp_path / "audit.jsonl")
    al.append("task_start", "tr1", {"x": 1})
    al.append("task_result", "tr1", {"passed": True})
    v = al.verify()
    assert v["ok"] is True and v["n"] == 2
    assert len(al.replay(trace_id="tr1")) == 2
    p = tmp_path / "audit.jsonl"
    txt = p.read_text(encoding="utf-8").replace('"passed": true', '"passed": false')
    p.write_text(txt, encoding="utf-8")
    assert al.verify()["ok"] is False


def test_rollback_snapshot_restore_and_negative_gain_gate(tmp_path):
    data = tmp_path / "data"
    data.mkdir()
    (data / "seed_store.jsonl").write_text('{"id":"seed_1"}\n', encoding="utf-8")
    (data / "self_state").mkdir()
    (data / "self_state" / "s.json").write_text('{"goal":"旧目标"}', encoding="utf-8")
    rb = RollbackManager(data)
    snap = rb.snapshot("base")
    assert snap["ok"] is True and snap["n_files"] == 2
    (data / "seed_store.jsonl").write_text('{"id":"bad"}\n', encoding="utf-8")
    (data / "self_state" / "s.json").write_text('{"goal":"被改"}', encoding="utf-8")
    r = rb.restore("base")
    assert r["ok"] is True and r["n_restored"] == 2
    assert json.loads((data / "self_state" / "s.json").read_text(encoding="utf-8"))["goal"] == "旧目标"
    al = AuditLog(data / "audit.jsonl")
    g = NegativeGainGate(audit=al)
    assert g.decide(0.8417, 0.8083)["bypass"] is True
    assert g.decide(0.8417, 0.87)["apply"] is True
    assert al.verify()["ok"] is True


def test_working_memory_capacity_redaction_and_clear():
    wm = WorkingMemory(capacity=3, max_item_chars=120)
    assert sanitize_text("api_key=sk-abcdefgh12345 password:123456") == "[REDACTED] [REDACTED]"
    for i in range(5):
        wm.add("note", f"item {i}", priority=0.1 * i)
    assert len(wm) == 3
    assert "item 0" not in wm.digest(5) and "item 4" in wm.digest(5)
    assert wm.clear() == 3 and len(wm) == 0


def test_external_judge_modes_and_pytest(tmp_path):
    j0 = ExternalJudge()
    assert j0({}, "x", {}, {})["external"] is False
    j = ExternalJudge(lambda *a: {"external": True, "winner": "pass", "evidence_refs": ["rubric"]})
    assert j({}, "x", {}, {})["winner"] == "pass"
    assert j({"self_report": True}, "x", {}, {})["external"] is False
    pj = make_pytest_judge(LocalCodeSandbox(timeout_s=90))
    task = {"tests": "from solution import f\ndef test_ok():\n    assert f(2) == 3\n"}
    ok = pj(task, "def f(x):\n    return x + 1\n", {}, {})
    bad = pj(task, "def f(x):\n    return x - 1\n", {}, {})
    assert ok["external"] is True and ok["winner"] == "pass"
    assert bad["external"] is True and bad["winner"] == "fail"


def test_five_heartbeats_in_daemon(tmp_path):
    sd = tmp_path / "state"
    d = SelfDaemon(sd)
    with d:
        d.on_event({"type": "task_start", "task_id": "t", "goal": "g"})
        hb = d.tick()
    hbs = hb["heartbeats"]
    assert set(hbs) == {"state", "memory", "budget", "permission", "audit"}
    assert hbs["state"]["ok"] and hbs["memory"]["ok"] and hbs["budget"]["ok"]
    # tmp 无 config：permission 应为 not ok，且不伪装
    assert hbs["permission"]["ok"] is False