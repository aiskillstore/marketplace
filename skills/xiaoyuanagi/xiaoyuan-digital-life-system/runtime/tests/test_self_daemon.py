# -*- coding: utf-8 -*-
"""更新1：SelfDaemon + SelfState 实体测试。"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from xiaoyuan_brain.self_daemon import SelfDaemon  # noqa: E402
from xiaoyuan_brain.weishi import SelfState  # noqa: E402


def test_daemon_tick_heartbeat_and_single_instance(tmp_path):
    sd = tmp_path / "state"
    d1 = SelfDaemon(sd, heartbeat_s=0.01)
    d2 = SelfDaemon(sd, heartbeat_s=0.01)
    assert d1.acquire_lock() is True
    assert d2.acquire_lock() is False  # 同 state 第二实例不得进入
    hb = d1.tick()
    assert hb["seq"] == 1 and (sd / "heartbeat.json").exists()
    assert (sd / "daemon_events.jsonl").exists()
    d1.release_lock()
    assert d2.acquire_lock() is True
    d2.release_lock()


def test_events_wake_checkpoint_rollback_restart(tmp_path):
    sd = tmp_path / "state"
    d = SelfDaemon(sd, heartbeat_s=0.01)
    with d:
        d.on_event({"type": "task_start", "task_id": "t1", "goal": "目标A",
                    "commitments": ["承诺1"]})
        d.on_event({"type": "task_start", "task_id": "t1", "goal": "目标B"})
        d.on_event({"type": "external_fail", "task_id": "t1", "error": "E1",
                    "failure_mode": "memory_missing"})
        d.on_event({"type": "external_fail", "task_id": "t1", "error": "E1"})
        wp = d.wake_policy()
        assert wp["wake"] is True and wp["kind"] == "conflict"
        cp = d.checkpoint({"task_id": "t1", "round": 1}, name="cp1")
        assert cp["ok"] is True
        d.on_event({"type": "task_start", "task_id": "t1", "goal": "临时目标"})
        rb = d.rollback(cp["name"])
        assert rb["ok"] is True
        hb = d.tick()
        assert hb["state_version"] == 1
    # 重启：新实例读回目标/承诺/失败假设/检查点
    d2 = SelfDaemon(sd)
    st = d2.load_state()
    assert st["current_goal"] == "目标B"
    assert "承诺1" in st["commitments"]
    assert st["failure_hypotheses"]
    assert st["checkpoint"].get("rolled_back_to") == "cp1.json"
    # 哈希链连续
    lines = [json.loads(x) for x in (sd / "hashes.jsonl").read_text(encoding="utf-8").splitlines() if x.strip()]
    assert lines and all(lines[i]["prev"] == lines[i - 1]["sha256"] for i in range(1, len(lines)))
    assert d2.health()["ok"] is True


def test_selfstate_new_fields_and_prompt_reference(tmp_path):
    st = SelfState(session_id="s1", goal="目标X", pressure=0.4, load=0.3, m7=0.2)
    d = st.to_dict()
    for k in ("pressure", "load", "m7", "state_version", "last_failures", "deadline"):
        assert k in d
    st2 = SelfState.from_dict(d)
    assert st2.pressure == 0.4 and st2.state_version == 1
    sd = tmp_path / "state"
    daemon = SelfDaemon(sd, session_id="s1")
    with daemon:
        daemon.on_event({"type": "task_start", "task_id": "task9", "goal": "目标X",
                         "commitments": ["不许绕过裁判"]})
    # 运行时从同一 state 目录读回；下一轮 prompt 必须引用目标/承诺/失败假设
    from xiaoyuan_brain.integrated_brain import IntegratedRuntime, build_integrated_prompt
    loaded = SelfDaemon(sd, session_id="s1").load_state()
    prompt = build_integrated_prompt({"prompt": "做题"}, loaded, [])
    assert "目标X" in prompt["user"] and "不许绕过裁判" in prompt["user"]
    assert "压力=" in prompt["user"] and "检查点=" in prompt["user"]