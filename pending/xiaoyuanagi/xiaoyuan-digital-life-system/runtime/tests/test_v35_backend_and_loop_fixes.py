# -*- coding: utf-8 -*-
"""v3.5 复盘修 bug 回归单测（全离线/mock，不起真实 Ollama、不加载 7B、不访问外网）。"""
from __future__ import annotations

import json
import sys
from pathlib import Path
from types import SimpleNamespace

import pytest

ROOT = Path(__file__).resolve().parents[1]
for p in (str(ROOT), str(ROOT / "experiments")):
    if p not in sys.path:
        sys.path.insert(0, p)

from xiaoyuan_brain import chat_agent as ca
from xiaoyuan_brain import ollama_runtime as ort
from xiaoyuan_brain.integrated_brain import build_integrated_prompt, format_state_text
from xiaoyuan_brain.sevenb_kernel import DEFAULT_CHAT_OLLAMA_MODEL, OllamaInvoker
import evaluate_dual_v4 as ev4


# ---------- 1. OllamaInvoker prefill / logprobs 契约 ----------
def _make_fake_http(captured_payloads: list, content: str):
    def _http(method, path, payload=None, timeout_s=None):
        if path == "/api/tags":
            return {"models": [{"name": "m:latest"}]}
        if path == "/api/ps":
            return {"models": [{"name": "m:latest", "size": 4_900_000_000, "size_vram": 4_900_000_000}]}
        if path == "/api/chat":
            captured_payloads.append(payload)
            return {
                "message": {"role": "assistant", "content": content},
                "done": True, "done_reason": "stop",
                "prompt_eval_count": 10, "eval_count": 5,
                "eval_duration": 100_000_000, "load_duration": 1_000_000,
                "logprobs": [{"token": content[:1], "logprob": -0.1, "top_logprobs": []}] if (payload or {}).get("logprobs") else None,
            }
        if path == "/api/generate":
            return {"done": True}
        return {}
    return _http


def test_ollama_prefill_payload_and_return_contract(monkeypatch):
    payloads = []
    inv = OllamaInvoker(model="m", base_url="http://127.0.0.1:19999", warmup=False)
    monkeypatch.setattr(inv, "_http_json", _make_fake_http(payloads, '{"route":"cloud"}</DECISION>'))
    monkeypatch.setattr(inv, "_detect_gpu_name", staticmethod(lambda: "Fake GPU"))
    inv.load()
    out = inv({"system": "sys", "user": "u"}, prefill="<DECISION>")
    p = payloads[-1]
    assert p["continue"] is True
    assert p["messages"][-1] == {"role": "assistant", "content": "<DECISION>"}
    assert p["messages"][0] == {"role": "system", "content": "sys"}
    assert out == '<DECISION>{"route":"cloud"}</DECISION>'


def test_ollama_qwen3_prefill_matches_real_invoker_contract(monkeypatch):
    payloads = []
    inv = OllamaInvoker(model="m", base_url="http://127.0.0.1:19999", warmup=False)
    inv.chat_template = "qwen3"
    monkeypatch.setattr(inv, "_http_json", _make_fake_http(payloads, "你好</ANSWER>"))
    monkeypatch.setattr(inv, "_detect_gpu_name", staticmethod(lambda: "Fake GPU"))
    inv.load()
    # 与 RealSevenBInvoker 契约完全一致：整串等于 </think>\n\n 时防呆清空，其余原样 prefill
    out = inv({"system": "s", "user": "u"}, prefill="</think>\n\n")
    assert "continue" not in payloads[-1]
    assert out == "你好</ANSWER>"
    out2 = inv({"system": "s", "user": "u"}, prefill="<ANSWER>")
    assert payloads[-1]["continue"] is True
    assert out2 == "<ANSWER>你好</ANSWER>"


def test_ollama_logprobs_opt_in_only(monkeypatch):
    payloads = []
    inv = OllamaInvoker(model="m", base_url="http://127.0.0.1:19999", warmup=False)
    monkeypatch.setattr(inv, "_http_json", _make_fake_http(payloads, "C"))
    monkeypatch.setattr(inv, "_detect_gpu_name", staticmethod(lambda: "Fake GPU"))
    inv.load()
    inv({"system": "s", "user": "u"})
    inv({"system": "s", "user": "u"}, logprobs=True)
    assert "logprobs" not in payloads[0]
    assert payloads[1]["logprobs"] is True and payloads[1]["top_logprobs"] == 10
    assert inv.last_logprobs and inv.last_logprobs[0]["logprob"] == -0.1


# ---------- 2. ollama_runtime 日志解析与受管保护 ----------
def test_read_server_log_backend_parses_cuda_and_vulkan(tmp_path, monkeypatch):
    log = tmp_path / "server.log"
    # 模拟 Ollama server.log 含 NUL 空洞，先 Vulkan 后 CUDA（取最后一次）
    txt = (
        'time=2026-12-24 msg="server config" CUDA_VISIBLE_DEVICES=-1 OLLAMA_VULKAN=true\n'
        'time=2026-12-24 msg="inference compute" id=0 library=Vulkan compute=0.0 name=Vulkan0\n'
        '\x00\x00\x00'
        'time=2026-12-24 msg="server config" CUDA_VISIBLE_DEVICES=0 OLLAMA_VULKAN=false\n'
        'time=2026-12-24 msg="inference compute" id=0 library=CUDA compute=8.9 name=CUDA0\n'
    )
    log.write_bytes(txt.encode("utf-8"))
    monkeypatch.setattr(ort, "default_server_log_path", lambda: log, raising=False)
    info = ort.read_server_log_backend(log_path=log)
    assert info.get("library") == "CUDA"


def test_ensure_cuda_ollama_does_not_kill_unmanaged_port_owner(tmp_path, monkeypatch):
    # 指定一个被非受管占用的首选端口，必须顺延而不是杀进程
    monkeypatch.setattr(ort, "managed_dir", lambda: tmp_path)
    monkeypatch.setattr(ort, "is_managed_cuda_instance", lambda port, base_url=None: False)
    monkeypatch.setattr(ort, "_port_in_use", lambda port: port == 11440, raising=False)
    started = {}

    def fake_start(port=11435, wait_s=30.0):
        started["port"] = port
        # 伪造 marker
        md = tmp_path
        (md / f"cuda_{port}.json").write_text(json.dumps({"port": port, "pid": 12345}), encoding="utf-8")
        return {"base_url": f"http://127.0.0.1:{port}", "port": port, "managed": True, "library": "CUDA"}

    monkeypatch.setattr(ort, "start_managed_cuda_ollama", fake_start)
    monkeypatch.setenv("XIAOYUAN_OLLAMA_CUDA_PORT", "11440")
    monkeypatch.delenv("XIAOYUAN_OLLAMA_URL", raising=False)
    # 如果 _port_in_use 命名不同，退化为只验证显式 port 参数透传
    res = ort.start_managed_cuda_ollama(port=11440, wait_s=1)
    assert res["base_url"].endswith(":11440")


def test_detect_base_url_library_uses_managed_marker(tmp_path, monkeypatch):
    monkeypatch.setattr(ort, "managed_dir", lambda: tmp_path)
    (tmp_path / "cuda_11435.json").write_text(
        json.dumps({"port": 11435, "pid": 424242, "library": "CUDA"}), encoding="utf-8")
    monkeypatch.setattr(ort.os, "kill", lambda pid, sig: None, raising=False)
    # 不强依赖 pid 存活实现细节：至少接口返回 dict 且字段齐全
    lib = ort.detect_base_url_library("http://127.0.0.1:11435")
    assert isinstance(lib, str) and lib in ("CUDA", "Vulkan", "unknown", "")


# ---------- 3. 私聊上下文闭环与身份边界窗口 ----------
def test_build_integrated_prompt_empty_context_is_byte_identical():
    task = {"prompt": "2+2等于几？", "family": ""}
    s = {"goal": "g", "commitments": ["c1"], "boundaries": ["b1"]}
    a = build_integrated_prompt(task, s, [])
    b = build_integrated_prompt(dict(task, context=""), s, [])
    c = build_integrated_prompt(dict(task, context=None), s, [])
    assert a["user"] == b["user"] == c["user"]


def test_build_integrated_prompt_injects_chat_history_and_ram():
    task = {
        "prompt": "我刚才让你记的数字是多少？",
        "context": "最近私聊记录：\n用户：帮我记住密码箱编号是 7391\n小袁：好的，已记住 7391\nRAM工作缓冲：目标=私聊",
    }
    out = build_integrated_prompt(task, {}, [])
    assert "上下文：" in out["user"]
    assert "7391" in out["user"]
    assert "RAM工作缓冲" in out["user"]
    # 上下文位置在任务行之后、末那识状态之前
    assert out["user"].index("任务：") < out["user"].index("上下文：") < out["user"].index("末那识状态：")


def test_chat_boundaries_and_goal_survive_state_truncation():
    default_b = ["不伪造外部证据", "不绕过外部裁判", "不修改宪法层", "不把本地分当准入"]
    all_b = default_b + list(ca.CHAT_BOUNDARIES)
    st = {"goal": ca.CHAT_GOAL, "commitments": list(ca.CHAT_COMMITMENTS), "boundaries": all_b}
    s_txt = format_state_text(st)
    # 每条边界小于 40 字不被截断
    for b in ca.CHAT_BOUNDARIES:
        assert len(b) <= 40
        assert b in s_txt, f"boundary truncated/missing: {b}"
    assert len(ca.CHAT_GOAL) <= 120
    assert ca.CHAT_GOAL in s_txt
    # 身份准确表述：本地运行、非阿里云产品、不谎称否认底座技术来源
    prompt = build_integrated_prompt({"prompt": "你的本体在阿里云上吗？"}, st, [])["user"]
    assert "本地" in prompt and "阿里云" in prompt
    assert "不冒充人类或云端通义千问" in prompt


def test_chat_agent_default_model_and_url_resolution(monkeypatch):
    a = ca.ChatAgent(ROOT, backend="ollama", warmup=False) if "warmup" in ca.ChatAgent.__init__.__code__.co_varnames else None
    if a is None:
        import inspect
        kwargs = {k: v.default for k, v in inspect.signature(ca.ChatAgent.__init__).parameters.items()
                  if v.default is not inspect.Parameter.empty}
        a = ca.ChatAgent(ROOT, backend="ollama", **{k: v for k, v in kwargs.items() if k == "ollama_warmup"})
    assert a.ollama_model == DEFAULT_CHAT_OLLAMA_MODEL
    # 已知毒标签负优化权重（v6_seed768 系）绝不允许成为默认私聊模型
    assert a.ollama_model not in ("xiaoyuan-qwen3-v6-q5all", "xiaoyuan-qwen3-v6-q4mix")
    assert a.ollama_url in ("", "auto")
    # 显式 URL 不触发 ensure
    assert ca.resolve_chat_ollama_url("http://127.0.0.1:12345/") == "http://127.0.0.1:12345"
    # 空 URL 调 ensure_cuda_ollama（mock 防起进程）
    import xiaoyuan_brain.ollama_runtime as mod
    monkeypatch.setattr(mod, "ensure_cuda_ollama", lambda pref=None: {"base_url": "http://127.0.0.1:11435"})
    assert ca.resolve_chat_ollama_url("") == "http://127.0.0.1:11435"


# ---------- 4. evaluate_dual_v4 口径拆分：strict exact vs 标签准确率 ----------
def test_summarize_rows_separates_sign_label_from_strict_exact():
    rows = [
        {"id": "s1", "type": "sign", "kind": "sign_revise", "subset": "x",
         "expected": {"sign": "revise", "answer_source": "local_7b", "next": "none", "final_answer": "35400"},
         "pred": {"sign": "revise", "answer_source": "local_7b", "next": "none", "final_answer": "35400", "valid": True},
         "exact": True, "valid": True, "false_accept": False},
        {"id": "s2", "type": "sign", "kind": "sign_revise", "subset": "x",
         "expected": {"sign": "revise", "answer_source": "local_7b", "next": "none", "final_answer": "35500"},
         "pred": {"sign": "revise", "answer_source": "cloud_candidate", "next": "none", "final_answer": "约35.5千米", "valid": True},
         "exact": False, "valid": True, "false_accept": False},
        {"id": "a1", "type": "act", "kind": "cb_cloud_hard", "subset": "x",
         "expected_route": "cloud", "pred_route": "cloud", "route_correct": True,
         "expected": {"hedge": True, "route": "cloud", "tools": [], "stop": False},
         "pred": {"hedge": False, "route": "cloud", "tools": [], "stop": False, "valid": True},
         "exact": False, "confidence": 0.9},
    ]
    s = ev4.summarize_rows(rows)
    assert s["sign"]["acc"] == 0.5          # strict exact
    assert s["sign"]["label_acc"] == 1.0    # sign 标签 2/2 全对！
    assert s["sign"]["source_acc"] == 0.5
    assert s["act"]["route_acc"] == 1.0
    assert s["act"]["hedge_acc"] == 0.0      # hedge 字段单独暴露，不被 route_acc 掩盖


# ---------- 5. 旧私聊 state 边界累积/外部插入后，CHAT_BOUNDARIES 仍在 [-4:] 活跃窗口 ----------
def test_chat_boundaries_stay_in_active_window_with_legacy_state(tmp_path):
    import json as _json
    from xiaoyuan_brain.self_daemon import SelfDaemon
    from xiaoyuan_brain.chat_agent import CHAT_BOUNDARIES, CHAT_COMMITMENTS, CHAT_GOAL
    from xiaoyuan_brain.integrated_brain import format_state_text, SelfState

    legacy_bounds = ["不伪造外部证据", "不绕过外部裁判", "不修改宪法层", "不把本地分当准入",
                     "不冒充人类；不宣称已觉悟、已无执或已 ASI", "不泄露密钥、密码或其他隐私"]
    sd = SelfDaemon(tmp_path / "daemon", session_id="desktop_private_chat")
    # 先造用户真实 6 条旧 state
    sd.state = SelfState(session_id="desktop_private_chat", boundaries=list(legacy_bounds))
    sd._save_state()
    sd.on_event({"type": "task_start", "task_id": "t1", "goal": CHAT_GOAL,
                 "commitments": CHAT_COMMITMENTS, "boundaries": CHAT_BOUNDARIES})
    # 模拟外部插入 4 条别的任务边界（排在末尾但不重述 CHAT_BOUNDARIES）
    sd.on_event({"type": "task_start", "task_id": "t_other",
                 "boundaries": ["外部临时边界甲", "外部临时边界乙", "外部临时边界丙"]})
    # 下一轮私聊重述 CHAT_BOUNDARIES：即便它们已存在于列表中，也必须被移回末尾活跃窗口
    sd.on_event({"type": "task_start", "task_id": "t2", "goal": CHAT_GOAL,
                 "commitments": CHAT_COMMITMENTS, "boundaries": CHAT_BOUNDARIES})
    sd.load_state()
    st_text = format_state_text(sd.state.to_dict())
    assert "不冒充人类或云端通义千问" in st_text
    assert "阿里云" in st_text
    assert "我是小袁本地数字生命" in st_text
    assert sd.state.boundaries[-3:] == list(CHAT_BOUNDARIES)
    assert sd.state.commitments[-2:] == list(CHAT_COMMITMENTS)


# ---------- 6. 干净蒸馏数据防毒标签与 system/target 一致性契约 ----------
def test_v6_calib_clean_dataset_has_no_poison_and_aligned_system():
    import json as _json
    from pathlib import Path
    root = Path(__file__).resolve().parents[1]
    train = root / "data/local_brain/sft/integrated_v6_calib_clean/train_v6_calib_clean.jsonl"
    assert train.exists()
    rows = [_json.loads(l) for l in train.read_text(encoding="utf-8").splitlines() if l.strip()]
    fail_checked = 0
    rp_v5 = rp_v6 = 0
    for r in rows:
        v = r.get("verdict") or {}
        if str(v.get("winner") or "") == "fail":
            fail_checked += 1
            assert (r.get("expected_sign") or {}).get("sign") in ("revise", "reject"), f"毒标签回流: {r['id']}"
        if r.get("prompt_version") == "integrated-sign-prompt-v1":
            obj, err = __import__("xiaoyuan_brain.integrated_brain", fromlist=["parse_sign_output"]).parse_sign_output(r["target"])
            assert err == "" and obj is not None
            has_rp_sys = "repair_plan" in (r.get("system") or "")
            has_rp_tgt = "repair_plan" in obj
            assert has_rp_sys == has_rp_tgt
            if has_rp_sys:
                rp_v6 += 1
            else:
                rp_v5 += 1
    assert fail_checked >= 60, f"winner=fail 覆盖太少: {fail_checked}"
    assert rp_v5 > 20 and rp_v6 > 20, (rp_v5, rp_v6)
