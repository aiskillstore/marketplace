# -*- coding: utf-8 -*-
"""v7.13 五位一体接线 + 统一 abstain 口径 单测。

覆盖：
  1) dual_brain 7B 主运行时 trace.five_in_one：河图/瑜伽/进化 由占位变为真实调用结果；
  2) 关闭开关（five_in_one=False）回到旧占位（A/B 对照臂）；
  3) integrated_brain 非双脑运行时同样接线；
  4) wanyi 字段改名 safety_gate_used_for_routing（不再有歧义 gate_used_for_routing）；
  5) 字面「不知道」→ abstain=True, reason=verbal_abstain, conf=0；
  6) run_rhythm() 在 7B 运行时上可执行 BrainRhythm。
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from xiaoyuan_brain.belief_guard import ABSTAIN_TEXT, finalize_belief  # noqa: E402
from xiaoyuan_brain.cerebrum_tool import CerebrumTool  # noqa: E402
from xiaoyuan_brain.dual_brain import DualBrainRuntime  # noqa: E402
from xiaoyuan_brain.integrated_brain import IntegratedBrain, IntegratedRuntime  # noqa: E402


def _dec(route="no_tool", **kw):
    base = {"route": route, "tools": {"code_sandbox": ["run_code"], "search": ["search"],
                                      "cloud": [], "no_tool": []}[route],
            "confidence": 0.8, "hedge": False, "stop": False, "risk": "low",
            "boundary_ok": True, "goal_aligned": True, "failure_mode": "none",
            "memory_write": ""}
    base.update(kw)
    return base


def _full(dec, answer=""):
    return "<DECISION>" + json.dumps(dec, ensure_ascii=False) + "</DECISION><ANSWER>" + answer + "</ANSWER>"


def _sign(sign="accept", source="local_7b", **kw):
    base = {"sign": sign, "reason": "ok", "answer_source": source,
            "confidence": 0.88, "evidence_refs": [], "next": "none", "final_answer": ""}
    base.update(kw)
    return "<SIGN>" + json.dumps(base, ensure_ascii=False) + "</SIGN>"


class ScriptInvoker:
    def __init__(self, texts):
        self.texts = list(texts)
        self.calls = []

    def __call__(self, prompt, prefill="", max_new_tokens=None):
        self.calls.append({"prompt": prompt, "max_new_tokens": max_new_tokens})
        t = self.texts[min(len(self.calls) - 1, len(self.texts) - 1)]
        return prefill + t


def _cerebrum(answer="X"):
    def transport(payload):
        body = {"candidates": [{"answer": answer, "evidence": ["cloud"], "uncertainty": 0.1}],
                "assumptions": [], "evidence_refs": ["cloud:evidence"],
                "uncertainty": 0.1, "next_tool_suggestion": "none"}
        return {"content": json.dumps(body, ensure_ascii=False), "error": ""}
    return CerebrumTool(transport=transport)


def _task(tid="v713", prompt="下面是一道单选题，请从 A、B、C、D 中选出正确答案。\n题目：What is the capital of France?\nA. Paris\nB. Rome\nC. Berlin\nD. Madrid\n答案："):
    return {"task_id": tid, "prompt": prompt, "family": "obqa_clean_v4", "allow_cloud": False,
            "budget": {"cloud_calls": 0}, "context": ""}


def test_dual_runtime_five_in_one_fully_wired(tmp_path):
    inv = ScriptInvoker([_full(_dec("no_tool"), "A"), _sign("accept", "local_7b")])
    rt = DualBrainRuntime(tmp_path / "data", IntegratedBrain(inv), cerebrum_tool=_cerebrum("A"),
                          max_cloud_tokens=0, evidence_first=False)
    tr = rt.run(_task("wired"))
    f5 = tr["five_in_one"]
    # 河图洛书：真实分类结果（不再只有硬编码 False）
    assert f5["hetu"]["classified"] is True
    assert f5["hetu"]["palace_name"] and f5["hetu"]["hexagram"] and f5["hetu"]["yao_index"]
    assert f5["hetu"]["gate_used_for_routing"] is False  # 诚实：只作分类坐标
    # 万物场论：字段改名，歧义消除
    assert f5["wanyi"]["safety_gate_used_for_routing"] is True
    assert "gate_used_for_routing" not in f5["wanyi"]
    # 瑜伽：observe → adapt_checklist → resonance 全部有真实输出
    yj = f5["yujia"]
    assert yj["observed"] is True and isinstance(yj["profile"], dict)
    assert yj["profile"].get("language") in ("zh", "en") and yj["profile"].get("domain")
    assert isinstance(yj["resonance"], dict) and "score" in yj["resonance"]
    assert isinstance(yj["checklist"], list) and len(yj["checklist"]) >= 1
    # 进化：观世音采集/观自在扫描/空殿反思/节律挂载
    evo = f5["evolution"]
    assert evo["guanshiyin_digest"]["events"] >= 2
    assert isinstance(evo["guanzizai"], dict) and "findings" in evo["guanzizai"]
    assert isinstance(evo["kongdian"], dict) and "insights" in evo["kongdian"]
    assert evo["rhythm"]["attached"] is True
    # 唯识仍在
    assert f5["weishi"]["self_id"]
    # 观世音事件真的落盘
    sense = tmp_path / "data" / "sense_events.jsonl"
    assert sense.exists() and len(sense.read_text(encoding="utf-8").splitlines()) >= 2


def test_dual_runtime_flag_off_restores_placeholders(tmp_path):
    inv = ScriptInvoker([_full(_dec("no_tool"), "A"), _sign("accept", "local_7b")])
    rt = DualBrainRuntime(tmp_path / "data", IntegratedBrain(inv), cerebrum_tool=_cerebrum("A"),
                          max_cloud_tokens=0, evidence_first=False, five_in_one=False)
    tr = rt.run(_task("flag_off"))
    f5 = tr["five_in_one"]
    assert f5["hetu"]["classified"] is False and f5["hetu"]["gate_used_for_routing"] is False
    assert "profile" not in f5["yujia"] and "observed" not in f5["yujia"]
    assert "guanzizai" not in f5["evolution"]
    assert not (tmp_path / "data" / "sense_events.jsonl").exists()


def test_integrated_runtime_five_in_one_wired(tmp_path):
    inv = ScriptInvoker([_full(_dec("no_tool"), "A")])
    rt = IntegratedRuntime(tmp_path / "data", IntegratedBrain(inv))
    tr = rt.run(_task("ib_wired"))
    f5 = tr["five_in_one"]
    assert f5["hetu"]["classified"] is True and f5["hetu"]["palace_name"]
    assert f5["wanyi"]["safety_gate_used_for_routing"] is True
    assert f5["yujia"]["observed"] is True and isinstance(f5["yujia"]["resonance"], dict)
    assert isinstance(f5["evolution"]["guanzizai"], dict)
    assert isinstance(f5["evolution"]["kongdian"], dict)


def test_verbal_abstain_unified(tmp_path):
    dec = {"confidence": 0.3, "hedge": True, "stop": True}
    b = finalize_belief(task={}, final_answer="不知道", answer_source="local_7b", decision=dec)
    assert b["abstain"] is True and b["abstain_reason"] == "verbal_abstain"
    assert b["answer_confidence"] == 0.0 and b["final_answer"] == ABSTAIN_TEXT
    b2 = finalize_belief(task={}, final_answer="不知道：当前没有可靠答案", answer_source="local_7b", decision=dec)
    assert b2["abstain"] is True and b2["abstain_reason"] == "verbal_abstain"
    b3 = finalize_belief(task={}, final_answer="B", answer_source="local_7b",
                         decision={"confidence": 0.88, "hedge": False, "stop": False})
    assert b3["abstain"] is False and b3["final_answer"] == "B"


def test_run_rhythm_on_dual_runtime(tmp_path):
    inv = ScriptInvoker([_full(_dec("no_tool"), "A"), _sign("accept", "local_7b")])
    rt = DualBrainRuntime(tmp_path / "data", IntegratedBrain(inv), cerebrum_tool=_cerebrum("A"),
                          max_cloud_tokens=0, evidence_first=False)
    rt.run(_task("rhythm_pre"))
    rep = rt.run_rhythm(cycles=1, interval_s=0.0)
    assert rep["cycles_done"] == 1 and not rep["errors"]
    assert (tmp_path / "data" / "rhythm_heartbeats.jsonl").exists()
    assert rt.rhythm.tick_count == 1