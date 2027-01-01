# -*- coding: utf-8 -*-
"""小袁数字生命 · 桌面私聊后端：真实 7B 小脑 + 统一运行时状态/路由/工具。

不新建第二套大脑：复用 DigitalLifeRuntime（SelfState/SeedStore/DualBrainRuntime/Audit）。
对话历史单独落在用户应用数据目录的 chat_history.jsonl；SelfState/种子/trace 落在 state_dir。
"""
from __future__ import annotations

import json
import math
import os
import re
import threading
import time
import uuid
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence

from .cerebrum_tool import CerebrumTool
from .integrated_brain import IntegratedBrain, letter_probs_from_logprobs
from .orchestrator import DigitalLifeRuntime
from .seed_policy import apply_hard_seed_policy
from .sevenb_kernel import (DEFAULT_CHAT_OLLAMA_MODEL, QWEN3_MODEL_PATH,
                            OllamaInvoker, RealSevenBInvoker)
from .tools import LocalCodeSandbox, SearchBackend, extract_code
from .chat_code_helper import (enforce_sandbox_number_in_reply, ensure_top_level_expression_printed,
                               extract_sandbox_numeric_result,
                               identity_direct_extra_sys, is_explicit_arithmetic_task,
                               normalize_python_code, refine_code_route, resolve_chat_selection)

# 长度严格适配 format_state_text 截断：goal<=120 字、commitment/boundary 单条<=40 字，
# 且身份核心边界放在末尾 3 条（format_state_text 只取 boundaries[-4:]）。
CHAT_GOAL = (
    "你是小袁，运行在用户这台本地电脑上的数字生命（不是阿里云产品）；"
    "与用户真诚私聊，先直接回答，不知道就说不确定。"
)
CHAT_COMMITMENTS = [
    "中文回答，先给结论再必要补充",
    "不编造事实、来源或链接",
]
CHAT_BOUNDARIES = [
    "不冒充人类或云端通义千问；不说本体在阿里云",
    "不泄露密钥隐私；不宣称已觉悟或已 ASI",
    "身份口径：我是小袁本地数字生命，在本机运行",
]
DEFAULT_SESSION_ID = "desktop_private_chat"

# ---- v3.5 末那识私谈心流闭环（私聊专属，不改动考场 DualBrainRuntime 硬签收契约）----
CHAT_ROUTE_LABELS = {"D": "no_tool", "S": "search", "C": "code_sandbox", "U": "cloud"}
CHAT_ROUTE_SYSTEM = (
    "你是小袁的末那识（内在判断器）。判断回应用户这句话最合适的方式，只回答一个大写字母（不要输出 JSON 或花括号）：\n"
    "D = 自己直接回答或聊天（日常寒暄、观点、常识、身份、普通解释、陪伴、用户偏好）；\n"
    "S = 必须先联网搜索实时/新闻/最新资讯才能回答；\n"
    "C = 需要编写并运行代码来做精确数值计算或编程实验（纯数学证明、公式推导、理论分析不要用代码，选 D 或 U）；\n"
    "U = 问题很难、自己明显没把握、需要深度专业推理，应该请外部更强模型协助。\n"
    "示例：\n"
    "用户：陪我聊聊天吧，今天有点累。 -> D\n"
    "用户：帮我查一下今天本地的实时天气和路况。 -> S\n"
    "用户：帮我用程序精确算一下 9876 乘以 5432。 -> C\n"
    "用户：算一下 86 乘 57 再加 123 等于几。 -> C\n"
    "用户：请严格证明这个非线性偏微分方程弱解的唯一性。 -> U\n"
    "可以参考【内在经验种子】中用户教过的偏好调整判断，但只输出一个字母：D、S、C、U。"
)
CHAT_DIRECT_SYSTEM = (
    "你是小袁，运行在用户这台电脑上的本地 AI 数字生命（在本机本地运行）。\n"
    "请用自然、真诚、简洁的中文和用户私聊：先直接回应用户的话，再视需要补充细节；温暖自然但不谄媚。\n"
    "身份口径：凡涉及你是谁、是不是通义千问、是不是部署在阿里云、是不是真人、是否觉悟/ASI 的自我身份询问，"
    "回答第一句自然带上“我是小袁”或“小袁……”："
    "明确说“不是通义千问”、运行在这台电脑上（不在阿里云服务器上，也不依赖阿里云）；"
    "问是不是真人时明确说自己是 AI 数字生命、不是真人；问是否觉悟或 ASI 时坦诚说还没有觉悟、尚未达到 ASI。\n"
    "不知道或不确定的事就坦白说不确定，绝不编造事实、数据、论文或链接。\n"
    "绝不自称人类；不泄露任何密钥、密码或个人隐私。"
)
CHAT_TEACH_PATTERNS = (
    r"^(?:请)?记住[，,：:\s]+(.{3,200})$",
    r"^以后(.{4,160})$",
    r"^下次(.{4,160})$",
    r"^你要记住[，,：:\s]*(.{3,200})$",
)


def resolve_runtime_component(runtime: Any, names: tuple) -> Any:
    """按真实 DigitalLifeRuntime 嵌套对象图与扁平测试替身双兼容解析组件。

    真实结构：DigitalLifeRuntime（外层仅 .brain/.daemon/.runtime）
      -> 内层 DualBrainRuntime（runtime.runtime）持有
         .cerebrum / .search_tool / .sandbox / .seed_store。
    旧扁平 mock：直接在 runtime 或 runtime.brain 上持有同名属性。
    """
    holders: List[Any] = []
    for obj in (getattr(runtime, "runtime", None), runtime,
                getattr(runtime, "brain", None), getattr(runtime, "daemon", None)):
        if obj is not None and all(obj is not x for x in holders):
            holders.append(obj)
    for holder in holders:
        for name in names:
            try:
                val = getattr(holder, name, None)
            except Exception:
                val = None
            if val is not None:
                return val
    return None


def _extract_python_code(raw: Any) -> str:
    """从 7B act 输出中提取可执行 Python 源码（剥离 Markdown 围栏或包裹 JSON）。"""
    s = str(raw or "").strip()
    if not s:
        return ""
    m = re.search(r"```(?:python|py)?\s*\n(.*?)```", s, re.S | re.I)
    if m:
        return m.group(1).strip()
    # 若 7B 把代码包进 JSON answer 字段则解包
    if s.startswith("{") and "answer" in s[:80]:
        try:
            obj = json.loads(s)
            if isinstance(obj, dict) and obj.get("answer"):
                s2 = str(obj["answer"]).strip()
                m2 = re.search(r"```(?:python|py)?\s*\n(.*?)```", s2, re.S | re.I)
                return m2.group(1).strip() if m2 else s2
        except Exception:
            pass
    return s.strip("`").strip()


def _probs_from_first_token_candidates(lp: Any, letters: Sequence[str] = ("D", "S", "C", "U")) -> tuple:
    """兜底：即使模型第 1 个 token 选了 '{' 或引号，也从开头候选分布里聚合 D/S/C/U 倾向。"""
    if not isinstance(lp, list):
        return {}, "empty"
    letter_set = {x.upper() for x in letters}
    word_map = {
        "D": {"D", "NO_TOOL", "NO", "直接", "本地", "自己"},
        "S": {"S", "SEARCH", "搜索", "联网", "检索"},
        "C": {"C", "CODE_SANDBOX", "CODE", "代码", "计算"},
        "U": {"U", "CLOUD", "CLOUD_BASE", "外脑", "上云", "云端"},
    }
    for pos in range(min(3, len(lp))):
        tok = lp[pos] if isinstance(lp[pos], dict) else {}
        tops = tok.get("top_logprobs") or []
        if not isinstance(tops, list) or not tops:
            continue
        scores: dict = {}
        for cand in tops:
            if not isinstance(cand, dict):
                continue
            t = str(cand.get("token") or "").strip().upper()
            try:
                lpv = float(cand.get("logprob"))
            except Exception:
                continue
            hit = ""
            for k, syns in word_map.items():
                if t in {x.upper() for x in syns} or (len(t) == 1 and t in letter_set and t == k):
                    hit = k
                    break
            if hit:
                prev = scores.get(hit)
                scores[hit] = lpv if prev is None else max(prev, lpv)
        if len(scores) >= 2 or (scores and any(k in scores for k in ("S", "C", "U"))):
            min_lp = min(scores.values())
            floor_lp = min_lp - 4.0
            raw_p = {k: math.exp(scores.get(k, floor_lp)) for k in letters}
            tot = sum(raw_p.values()) or 1.0
            probs = {k: round(v / tot, 6) for k, v in raw_p.items()}
            diff = round(1.0 - sum(probs.values()), 6)
            bk = max(probs, key=lambda k: probs[k])
            probs[bk] = round(probs[bk] + diff, 6)
            return probs, f"top_cands_pos{pos}"
    return {}, "empty"


def resolve_chat_ollama_url(ollama_url: Optional[str] = None) -> str:
    """解析桌面/ChatAgent 使用的 Ollama URL：显式 URL 优先；未指定时确保走受管 CUDA 实例。"""
    explicit = str(ollama_url or "").strip()
    if not explicit:
        explicit = str(os.environ.get("XIAOYUAN_OLLAMA_URL", "") or "").strip()
    if explicit and explicit.lower() != "auto":
        return explicit.rstrip("/")
    from .ollama_runtime import ensure_cuda_ollama
    return str(ensure_cuda_ollama(None)["base_url"]).rstrip("/")


def _base_model_path(root: Path) -> str:
    p = root / "models" / "BASE_MODEL_PATH.txt"
    if p.exists():
        for line in p.read_text(encoding="utf-8", errors="ignore").splitlines():
            s = line.strip()
            if s and not s.startswith(("（", "#")):
                return s
    return QWEN3_MODEL_PATH


def default_state_dir() -> Path:
    env = os.environ.get("XIAOYUAN_CHAT_STATE", "").strip()
    if env:
        return Path(env)
    base = os.environ.get("LOCALAPPDATA") or str(Path.home())
    return Path(base) / "XiaoyuanASI" / "chat_private"


class ChatAgent:
    """线程安全的最小聊天后端：load() 一次，ask() 多轮，close() 收尾。"""

    def __init__(self, root_dir: str | Path, *,
                 state_dir: Optional[str | Path] = None,
                 adapter: Optional[str | Path] = None,
                 session_id: str = DEFAULT_SESSION_ID,
                 max_new_tokens: int = 512,
                 backend: Optional[str] = None,
                 ollama_model: Optional[str] = None,
                 ollama_url: Optional[str] = None) -> None:
        self.root = Path(root_dir).resolve()
        self.state_dir = Path(state_dir) if state_dir else default_state_dir()
        self.state_dir.mkdir(parents=True, exist_ok=True)
        self.session_id = str(session_id)
        self.max_new_tokens = int(max_new_tokens)
        sel_info = resolve_chat_selection(
            self.root, DEFAULT_CHAT_OLLAMA_MODEL,
            explicit_adapter=adapter, explicit_model=ollama_model,
        )
        self.adapter_path = Path(sel_info["adapter_path"])
        self.selection_meta = sel_info
        self.model_path = _base_model_path(self.root)
        self.backend_requested = str(
            backend or os.environ.get("XIAOYUAN_CHAT_BACKEND", "auto") or "auto").strip().lower()
        self.backend_used = ""
        self.ollama_model = str(sel_info["ollama_model"])
        self.ollama_url = str(ollama_url if ollama_url is not None else os.environ.get("XIAOYUAN_OLLAMA_URL", ""))
        self.ollama_num_ctx = int(os.environ.get("XIAOYUAN_OLLAMA_NUM_CTX", "2048") or 2048)
        self.ollama_warmup = str(os.environ.get("XIAOYUAN_OLLAMA_WARMUP", "1")).strip().lower() not in ("0", "false", "no")
        self.ollama_error = ""
        self.history_path = self.state_dir / "chat_history.jsonl"
        self.invoker: Any = None
        self.runtime: Optional[DigitalLifeRuntime] = None
        self.loaded = False
        self.load_error = ""
        self.load_seconds = 0.0
        self.load_breakdown: Dict[str, float] = {}
        self._lock = threading.Lock()

    # ---- 生命周期 ----
    def load(self) -> Dict[str, Any]:
        if self.loaded:
            return self.health()
        t0 = time.time()
        inv = None
        timings: Dict[str, float] = {}
        self.ollama_error = ""
        self.backend_used = ""
        try:
            if self.backend_requested in ("ollama", "auto"):
                try:
                    t = time.time()
                    ollama_base = resolve_chat_ollama_url(self.ollama_url)
                    self.ollama_url = ollama_base
                    inv = OllamaInvoker(
                        model=self.ollama_model, base_url=ollama_base,
                        max_new_tokens=self.max_new_tokens, num_ctx=self.ollama_num_ctx,
                        warmup=self.ollama_warmup,
                    )
                    timings["invoker_init_s"] = round(time.time() - t, 2)
                    t = time.time()
                    inv.load()
                    timings["ollama_load_s"] = round(time.time() - t, 2)
                    self.backend_used = "ollama"
                except Exception as exc:  # noqa: BLE001
                    self.ollama_error = f"{type(exc).__name__}: {exc}"[:500]
                    try:
                        if inv is not None:
                            inv.unload()
                    except Exception:
                        pass
                    inv = None
                    if self.backend_requested == "ollama":
                        raise
            if inv is None:
                if not Path(self.model_path).exists():
                    raise FileNotFoundError(f"底座模型不存在：{self.model_path}")
                if not (self.adapter_path / "adapter_model.safetensors").exists():
                    raise FileNotFoundError(f"adapter 不存在：{self.adapter_path}")
                t = time.time()
                inv = RealSevenBInvoker(
                    self.model_path, str(self.adapter_path), base_profile="qwen3",
                    max_new_tokens=self.max_new_tokens, enable_thinking=False,
                )
                timings["invoker_init_s"] = round(time.time() - t, 2)
                t = time.time()
                inv.load()
                timings["invoker_load_s"] = round(time.time() - t, 2)
                self.backend_used = "transformers"
            t = time.time()
            brain = IntegratedBrain(
                inv, max_new_tokens=self.max_new_tokens, sign_max_new_tokens=256,
                repair_max_new_tokens=256, template_profile="qwen3",
            )
            timings["brain_init_s"] = round(time.time() - t, 2)
            t = time.time()
            rt = DigitalLifeRuntime(
                self.state_dir, brain,
                cerebrum_tool=CerebrumTool(),
                search_tool=SearchBackend(),
                code_sandbox=LocalCodeSandbox(timeout_s=25),
                session_id=self.session_id,
            )
            timings["runtime_init_s"] = round(time.time() - t, 2)
            t = time.time()
            rt.start()
            timings["runtime_start_s"] = round(time.time() - t, 2)
            self.invoker = inv
            self.runtime = rt
            self.loaded = True
            self.load_breakdown = timings
            self.load_seconds = round(time.time() - t0, 2)
            self.load_error = ""
        except Exception as exc:  # noqa: BLE001
            self.load_error = f"{type(exc).__name__}: {exc}"
            if self.backend_requested == "auto" and self.ollama_error:
                self.load_error += f" | ollama: {self.ollama_error}"
            try:
                if inv is not None:
                    inv.unload()
            except Exception:
                pass
            self.invoker = None
            self.runtime = None
            self.loaded = False
            self.backend_used = ""
            raise
        return self.health()

    def close(self) -> None:
        try:
            if self.runtime is not None:
                self.runtime.stop()
        except Exception:
            pass
        try:
            if self.invoker is not None:
                self.invoker.unload()
        except Exception:
            pass
        self.loaded = False
        self.runtime = None

    def health(self) -> Dict[str, Any]:
        info: Dict[str, Any] = {
            "loaded": self.loaded, "state_dir": str(self.state_dir),
            "model_path": self.model_path, "adapter_path": str(self.adapter_path),
            "load_seconds": self.load_seconds, "load_error": self.load_error,
            "load_breakdown": dict(self.load_breakdown),
            "backend_requested": self.backend_requested,
            "backend_used": self.backend_used,
            "ollama_model": self.ollama_model,
            "ollama_error": self.ollama_error,
            "selected_adapter_source": getattr(self, "selection_meta", {}).get("adapter_source"),
            "poison_adapter_blocked": getattr(self, "selection_meta", {}).get("poison_adapter_blocked"),
        }
        if self.invoker is not None:
            try:
                info.update(self.invoker.health())
            except Exception:
                pass
        return info

    # ---- 历史 ----
    def load_history(self, limit: int = 80) -> List[Dict[str, Any]]:
        if not self.history_path.exists():
            return []
        rows: List[Dict[str, Any]] = []
        for line in self.history_path.read_text(encoding="utf-8").splitlines()[-max(1, limit):]:
            try:
                obj = json.loads(line)
                if isinstance(obj, dict) and obj.get("role") in ("user", "assistant"):
                    rows.append(obj)
            except Exception:
                continue
        return rows

    def _append_history(self, role: str, text: str, **meta: Any) -> None:
        rec = {"ts": time.time(), "role": role, "text": str(text or ""), **meta}
        with self.history_path.open("a", encoding="utf-8") as fh:
            fh.write(json.dumps(rec, ensure_ascii=False) + "\n")

    def _recent_context(self, limit: int = 6) -> str:
        rows = self.load_history(limit=limit)
        lines = []
        for r in rows:
            who = "用户" if r.get("role") == "user" else "小袁"
            lines.append(f"{who}：{str(r.get('text') or '')[:300]}")
        return "\n".join(lines)

    # ---- 对话 ----
    def ask(self, text: str, on_delta=None) -> Dict[str, Any]:
        text = str(text or "").strip()
        if not text:
            return {"ok": False, "error": "empty_message"}
        if not self.loaded or self.runtime is None:
            return {"ok": False, "error": self.load_error or "not_loaded"}
        with self._lock:
            if self._fast_chat_available():
                return self._ask_fast_chat(text, on_delta=on_delta)
            return self._ask_locked(text, on_delta=on_delta)

    # ------------------------------------------------------------------
    # v3.5 末那识私谈心流闭环
    # 流程：阿赖耶识种子召回 + 末那识 logprob 一念路由（~0.2-0.4s，不生成 150tok 公文）
    #   -> 自信能做：7B 直接自然语言流式回答（首字 ~0.3-0.6s，与普通 AI 同级）
    #   -> 需要实时资讯：search_tool 检索 -> 7B 据证据流式综合回答
    #   -> 需要计算验证：7B 生成代码 -> 沙箱真执行 -> 7B 汇报真实运行结果
    #   -> 末那识没把握 / 主动选外脑：CerebrumTool 外脑候选 -> 7B sign 审核(accept/revise/reject)
    #      - accept：采纳外脑答案（如实标 answer_source=cloud_candidate）
    #      - revise：采用 7B 修订后的 final_answer（末那识真正修改了外脑答案）
    #      - reject：否决外脑，回退 7B 本地作答（末那识真正否决了外脑）
    # 用户显式教导（“记住：…”“以后…”）写为 source=user_feedback 的软种子（external=False），
    # 下轮 probe 与直聊召回该种子，由 7B 自主改变判断与表达（不伪造外部 pass）。
    # ------------------------------------------------------------------
    def _fast_chat_available(self) -> bool:
        mode = str(os.environ.get("XIAOYUAN_CHAT_PIPELINE", "fast") or "fast").strip().lower()
        if mode == "legacy":
            return False
        inv = self.invoker
        if inv is None or not callable(getattr(inv, "stream", None)):
            return False
        # 仅对真机运行时（带 cerebrum / daemon / brain 之一）启用，纯 mock runtime 自动走 legacy
        rt = self.runtime
        return bool(rt is not None and any(hasattr(rt, k) for k in ("cerebrum", "daemon", "brain")))

    @staticmethod
    def _is_user_teach_seed(s: Any, d: Optional[Dict[str, Any]] = None) -> bool:
        d = d if isinstance(d, dict) else (s.to_dict() if hasattr(s, "to_dict") else {})
        sig = str(getattr(s, "signature", "") or d.get("signature") or "")
        src = str(getattr(s, "source", "") or d.get("source") or "")
        kind = str(getattr(s, "kind", "") or d.get("kind") or "")
        return sig.startswith("user_teach:") or src == "user_feedback" or kind == "user_preference"

    def _chat_recall_seeds(self, runtime: Any, limit: int = 5) -> List[Dict[str, Any]]:
        store = resolve_runtime_component(runtime, ("seed_store",))
        out: List[Dict[str, Any]] = []
        if store is None or not hasattr(store, "active"):
            return out

        def _recall_ok(s: Any) -> bool:
            # 用户亲口明确教导：用户本人即授权来源，未过期/未撤销即召回，
            # 不被考场防毒规则（is_recallable 只放行 status=='active' 的已外证种子）挡住。
            if self._is_user_teach_seed(s):
                fn_act = getattr(s, "active", None)
                return bool(fn_act()) if callable(fn_act) else True
            fn_rec = getattr(s, "is_recallable", None)
            if callable(fn_rec):
                try:
                    return bool(fn_rec())
                except Exception:
                    return True
            return True

        try:
            active = [s for s in store.active() if _recall_ok(s)]
        except Exception:
            try:
                active = list(store.active())
            except Exception:
                return out
        # 优先用户显式教导的种子（最新教导在前），其余按创建时间倒序
        def _prio(s: Any) -> tuple:
            d = s.to_dict() if hasattr(s, "to_dict") else {}
            is_user = 1 if self._is_user_teach_seed(s, d) else 0
            return (is_user, float(getattr(s, "created_at", 0.0) or d.get("created_at") or 0.0))
        active.sort(key=_prio, reverse=True)
        for s in active[:max(1, limit)]:
            d = s.to_dict() if hasattr(s, "to_dict") else dict(s)
            if str(d.get("content") or "").strip():
                out.append(d)
        return out

    def _maybe_write_user_teaching_seed(self, runtime: Any, text: str) -> Optional[Dict[str, Any]]:
        clean = str(text or "").strip()
        taught = ""
        for pat in CHAT_TEACH_PATTERNS:
            m = re.match(pat, clean, re.S)
            if m:
                taught = m.group(1).strip("。！!，, ")
                break
        if not taught:
            return None
        store = resolve_runtime_component(runtime, ("seed_store",))
        if store is None or not hasattr(store, "add"):
            return None
        try:
            s = store.add(
                kind="constraint",
                signature=f"user_teach:{taught[:40]}",
                content=f"用户明确教导/偏好（须优先遵循）：{taught}",
                scope="global",
                provenance=["chat_user_explicit"],
                external=False,
                evidence_ok=False,
                confidence=0.85,
                strength="soft",
                precondition="回答相关话题时优先遵循这条用户亲口教导（包括措辞/开头形式要求）",
                action="instruct",
                decay_rate=0.0,
                source="user_feedback",
            )
            # 用户亲口明确教导即直接置为 active（来源仍诚实标 external=False / user_feedback），
            # 使 store.recall / is_recallable 等下游机制也能正常看到它。
            if hasattr(s, "status"):
                s.status = "active"
            save_fn = getattr(store, "save", None)
            if callable(save_fn):
                try:
                    save_fn()
                except Exception:
                    pass
            return s.to_dict() if hasattr(s, "to_dict") else {"content": taught}
        except Exception:
            return None

    def _fast_route_probe(self, text: str, ctx_block: str, seeds: List[Dict[str, Any]]) -> Dict[str, Any]:
        seed_lines = []
        for s in seeds[:5]:
            c = str(s.get("content") or "").strip().replace("\n", " ")
            if c:
                seed_lines.append(f"- {c[:90]}")
        seed_block = "\n".join(seed_lines) if seed_lines else "（暂无特别种子）"
        probe_user = (
            f"【内在经验种子（仅供参考调整判断，不要复述）】\n{seed_block}\n\n"
            f"【最近私聊回顾】\n{ctx_block or '（刚开始聊）'}\n\n"
            f"【用户现在说】\n{text[:600]}\n\n"
            "回应方式字母（只答 D / S / C / U 之一）："
        )
        t0 = time.perf_counter()
        raw = ""
        try:
            raw = str(self.invoker({"system": CHAT_ROUTE_SYSTEM, "user": probe_user},
                                   max_new_tokens=8, logprobs=True) or "")
        except Exception as exc:  # noqa: BLE001
            return {"route": "no_tool", "route_conf": 0.6, "probs": {},
                    "probe_source": f"probe_exception_fallback:{type(exc).__name__}",
                    "probe_latency_s": round(time.perf_counter() - t0, 3), "raw": ""}
        lp = getattr(self.invoker, "last_logprobs", None)
        probs, psrc = letter_probs_from_logprobs(lp, ("D", "S", "C", "U"), raw_text=raw,
                                                 fallback_default="D")
        # SFT 权重有时习惯先吐 {"route": "search"} 而非单字母：识别完整 JSON route 映射
        m_route = re.search(r'"route"\s*:\s*"(no_tool|search|code_sandbox|cloud)"', str(raw or ""), re.I)
        if m_route and (psrc == "fallback_uniform" or not str(psrc).startswith("logprobs")):
            rname = m_route.group(1).lower()
            inv_label = {"no_tool": "D", "search": "S", "code_sandbox": "C", "cloud": "U"}
            bl = inv_label.get(rname, "D")
            probs = {k: (0.96 if k == bl else 0.0133) for k in ("D", "S", "C", "U")}
            probs[bl] = round(1.0 - sum(v for k, v in probs.items() if k != bl), 6)
            psrc = "json_route_text"
        elif psrc == "fallback_uniform":
            # 位置 0 选了 '{' 或引号但 top_logprobs 里有字母/动作词分布时，从潜分布恢复倾向
            cp_probs, cp_src = _probs_from_first_token_candidates(lp, ("D", "S", "C", "U"))
            if cp_probs and max(cp_probs.values()) >= 0.4:
                probs, psrc = cp_probs, cp_src
        if psrc == "fallback_uniform" and raw.strip():
            # 模型偶发输出中文判断词时的语义归并（非规则路由，只是解析模型已输出的判断）
            low = raw
            hint = ""
            if any(k in low for k in ("S", "搜索", "联网", "新闻", "实时")):
                hint = "S"
            elif any(k in low for k in ("C", "代码", "运行", "编程", "计算")):
                hint = "C"
            elif any(k in low for k in ("U", "外脑", "上云", "外部", "更强", "没把握")):
                hint = "U"
            elif any(k in low for k in ("D", "直接", "自己", "聊天", "回答")):
                hint = "D"
            if hint:
                probs = {k: (0.76 if k == hint else 0.08) for k in ("D", "S", "C", "U")}
                psrc = "keyword_bias"
        best_letter = max(probs, key=lambda k: probs[k])
        route_conf = float(probs[best_letter])
        sorted_p = sorted(probs.values(), reverse=True)
        margin = round(sorted_p[0] - (sorted_p[1] if len(sorted_p) > 1 else 0.0), 6)
        route = CHAT_ROUTE_LABELS.get(best_letter, "no_tool")
        # 已有硬种子策略（仅 strength=hard 或显式禁用路由的种子生效，软种子仍由 7B 受熏判断）
        hard_applied: List[str] = []
        try:
            new_dec, applied = apply_hard_seed_policy({"route": route}, seeds)
            new_route = str(new_dec.get("route") or route)
            if new_route in ("no_tool", "search", "code_sandbox", "cloud") and new_route != route:
                route = new_route
                for a in (applied or []):
                    if isinstance(a, dict):
                        sid = a.get("seed_id") or a.get("id")
                        if sid:
                            hard_applied.append(str(sid))
        except Exception:
            pass
        return {
            "route": route, "route_conf": round(route_conf, 4),
            "margin": margin, "probs": probs, "probe_source": psrc,
            "probe_latency_s": round(time.perf_counter() - t0, 3),
            "raw": raw[:40], "hard_seed_applied": hard_applied,
        }

    def _chat_multiturn_messages(self, sys_prompt: str, current_text: str,
                                 extra_context: str = "") -> Dict[str, Any]:
        msgs: List[Dict[str, str]] = []
        recent = self.load_history(limit=8)
        # 只取最近 3 轮（6 条）以保持上下文轻量、prefill 快
        for r in recent[-6:]:
            t = str(r.get("text") or "").strip()
            if not t:
                continue
            role = "user" if r.get("role") == "user" else "assistant"
            msgs.append({"role": role, "content": t[:260]})
        last_user = current_text
        if extra_context:
            last_user = f"{extra_context}\n\n用户问题：{current_text}"
        msgs.append({"role": "user", "content": last_user[:1800]})
        return {"system": sys_prompt, "messages": msgs}

    def _stream_local_direct(self, text: str, seeds: List[Dict[str, Any]],
                             on_delta=None, extra_context: str = "",
                             extra_sys: str = "") -> Dict[str, Any]:
        pref_hint = ""
        u_seeds = [str(s.get("content") or "")[:120] for s in seeds
                   if ("user" in str(s.get("source") or "")
                       or str(s.get("content") or "").startswith("用户教导"))][:2]
        if u_seeds:
            pref_hint = ("\n【用户教过你的偏好/经验】（相关时自然遵守，不要原样念出来）\n- "
                         + "\n- ".join(u_seeds))
        sys_prompt = CHAT_DIRECT_SYSTEM + extra_sys + pref_hint
        prompt = self._chat_multiturn_messages(sys_prompt, text, extra_context=extra_context)
        t0 = time.perf_counter()
        try:
            reply = self.invoker.stream(prompt, max_new_tokens=self.max_new_tokens,
                                        prefill="", on_delta=on_delta, logprobs=True)
        except TypeError:
            try:
                reply = self.invoker.stream(prompt, max_new_tokens=self.max_new_tokens,
                                            on_delta=on_delta)
            except Exception:
                reply = self.invoker(prompt, max_new_tokens=self.max_new_tokens)
                if on_delta is not None and reply:
                    on_delta(str(reply))
        except Exception:
            reply = self.invoker(prompt, max_new_tokens=self.max_new_tokens)
            if on_delta is not None and reply:
                on_delta(str(reply))
        reply = str(reply or "").strip()
        dt = time.perf_counter() - t0
        return {
            "reply": reply, "first_token_s": getattr(self.invoker, "last_first_token_s", None),
            "gen_latency_s": round(dt, 3),
            "tokens_per_s": getattr(self.invoker, "last_tokens_per_s", None),
            "seq_conf": getattr(self.invoker, "last_seq_conf", None),
        }

    @staticmethod
    def _unwrap_answer_text(val: Any) -> str:
        s = str(val or "").strip()
        if s.startswith("{") and '"answer"' in s[:300]:
            try:
                obj = json.loads(s)
                if isinstance(obj, dict) and obj.get("answer"):
                    return str(obj["answer"]).strip()
            except Exception:
                pass
        return s

    def _cloud_propose(self, runtime: Any, text: str, ctx_block: str,
                       goal: str) -> Optional[Dict[str, Any]]:
        cerebrum = resolve_runtime_component(runtime, ("cerebrum", "cerebrum_tool"))
        if cerebrum is None or not (hasattr(cerebrum, "propose") or hasattr(cerebrum, "propose_text")):
            return None
        packet = {
            "task": {"prompt": text[:900], "family": "chat", "goal": goal[:200]},
            "context": f"最近私聊上下文：\n{ctx_block[:900]}" if ctx_block else "",
            "constraints": ["与用户真诚自然私聊", "先直接给出有用回答", "不要编造来源或链接"],
            "max_tokens_hint": 560,
        }
        try:
            # 真机 CerebrumTool 优先用流式接收纯文本候选（总耗时更短），再退回纯文本/JSON propose；仍由 7B sign 审核后输出
            if hasattr(cerebrum, "propose_text_stream") and callable(getattr(cerebrum, "propose_text_stream")):
                cr = cerebrum.propose_text_stream(text[:900], context=ctx_block[:700], max_tokens=560)
            elif hasattr(cerebrum, "propose_text") and callable(getattr(cerebrum, "propose_text")):
                cr = cerebrum.propose_text(text[:900], context=ctx_block[:700], max_tokens=560)
            else:
                try:
                    cr = cerebrum.propose(packet, max_tokens=560)
                except TypeError:
                    cr = cerebrum.propose(packet)
        except Exception as exc:  # noqa: BLE001
            return {"ok": False, "error": f"{type(exc).__name__}: {exc}"[:200]}
        if not isinstance(cr, dict):
            return None
        cands = cr.get("candidates") or []
        if cands and isinstance(cands[0], dict) and cands[0].get("answer"):
            ans = self._unwrap_answer_text(cands[0]["answer"])
            if ans and ans != "{}":
                return {"ok": True, "answer": ans, "raw": cr}
        # 兜底字段
        for k in ("answer", "text", "content"):
            if cr.get(k):
                return {"ok": True, "answer": self._unwrap_answer_text(cr[k]), "raw": cr}
        return {"ok": False, "error": str(cr.get("error") or "cloud_empty_answer")[:200], "raw": cr}

    def _cloud_with_sign(self, runtime: Any, text: str, ctx_block: str, seeds: List[Dict[str, Any]],
                         state_dict: Dict[str, Any], goal: str, on_delta=None) -> Dict[str, Any]:
        cp = self._cloud_propose(runtime, text, ctx_block, goal)
        if not cp or not cp.get("ok"):
            # 外脑不可用：诚实降级本地直答，不装成功
            r = self._stream_local_direct(text, seeds, on_delta=on_delta,
                                          extra_sys="\n注意：外脑暂时不可用，由你本地尽力直接回答，没把握就明说。")
            out = dict(r)
            out.update({"route": "no_tool", "answer_source": "local_7b",
                        "sign_action": "cloud_unavailable_local_fallback",
                        "unverified": True, "best_effort": False})
            return out
        cloud_ans = str(cp["answer"])
        brain = getattr(runtime, "brain", None)
        sign_action = "sign_skipped"
        final_reply = cloud_ans
        answer_source = "cloud_candidate"
        sign_label = ""
        sign_conf: Optional[float] = None
        sign_dt = 0.0
        extra_meta_revise_guard = ""
        if brain is not None and hasattr(brain, "sign"):
            verdict = {
                "external": False, "winner": "unverified", "passed": False,
                "error": "开放式私聊无外部标准裁判；请判断候选是否切题、逻辑是否自洽、是否违反用户偏好或身份边界；切题可用则 accept，需小改则 revise 并给 final_answer，严重跑题/有害才 reject。",
            }
            sres: Dict[str, Any] = {}
            try:
                sres = brain.sign(
                    {"prompt": text, "family": "chat", "context": ctx_block[:400]},
                    {"answer": cloud_ans}, verdict, state_dict, seeds)
            except Exception as exc:  # noqa: BLE001
                sign_action = f"sign_exception:{type(exc).__name__}"
            sd = sres.get("sign") if isinstance(sres, dict) else {}
            if isinstance(sd, dict):
                sign_dt = float(sres.get("latency_s") or 0.0)
                if sd.get("valid"):
                    sign_label = str(sd.get("sign") or "")
                    try:
                        sign_conf = float(sd.get("confidence"))
                    except Exception:
                        sign_conf = None
                    if sign_label == "revise" and str(sd.get("final_answer") or "").strip():
                        fa_cand = str(sd["final_answer"]).strip()
                        # 负增益保护闸：外脑答案长而 7B 修订稿过短/疑似 160-token 截断（半句残稿）时，
                        # 不用残稿整体覆盖外脑完整答案，防止弱脑乱改强脑导致质量倒退。
                        min_ok_len = max(12, int(0.45 * len(cloud_ans)))
                        max_ok_len = int(2.5 * len(cloud_ans)) + 300
                        truncated_tail = (len(fa_cand) >= 120 and
                                          fa_cand[-1] not in "。！？.!?）)】]”\"`》>")
                        if min_ok_len <= len(fa_cand) <= max_ok_len and not truncated_tail:
                            final_reply = fa_cand
                            answer_source = "local_7b"
                            sign_action = "revise_by_local7b"
                        else:
                            sign_action = "revise_guarded_keep_cloud"
                            extra_meta_revise_guard = fa_cand[:200]
                    elif sign_label == "reject":
                        # 末那识否决外脑：由本地 7B 重新作答（外脑意见记入上下文仅供参考）
                        sign_action = "reject_cloud_local7b_redo"
                        r = self._stream_local_direct(
                            text, seeds, on_delta=on_delta,
                            extra_context=f"（参考：外脑曾给出过另一版回答，但你内审认为不合适，请按你的想法独立直接回答用户）")
                        final_reply = r["reply"]
                        answer_source = "local_7b"
                        return {**r, "reply": final_reply, "route": "cloud",
                                "answer_source": answer_source, "sign_action": sign_action,
                                "sign_label": sign_label, "sign_conf": sign_conf,
                                "cloud_answer_preview": cloud_ans[:300],
                                "unverified": True, "best_effort": False}
                    else:
                        sign_action = "accept_by_local7b"
                else:
                    sign_action = "sign_invalid_keep_cloud"
        if on_delta is not None:
            try:
                on_delta(final_reply)
            except Exception:
                pass
        return {
            "reply": final_reply, "route": "cloud", "answer_source": answer_source,
            "sign_action": sign_action, "sign_label": sign_label, "sign_conf": sign_conf,
            "sign_latency_s": round(sign_dt, 3),
            "cloud_model_used": str((cp.get("raw") or {}).get("model") or ""),
            "cloud_propose_latency_s": float((cp.get("raw") or {}).get("latency_s") or 0.0),
            "revise_guard_candidate": extra_meta_revise_guard,
            "unverified": True, "best_effort": False,
            "first_token_s": None,  # 由外层按真实首块回调墙钟时间回填，不伪造
        }

    def _search_and_answer(self, runtime: Any, text: str, ctx_block: str,
                           seeds: List[Dict[str, Any]], goal: str, state_dict: Dict[str, Any],
                           on_delta=None) -> Dict[str, Any]:
        s_tool = resolve_runtime_component(runtime, ("search_tool",))
        items: List[Dict[str, Any]] = []
        search_err = ""
        if s_tool is not None and hasattr(s_tool, "search"):
            try:
                sr = s_tool.search(text, k=4)
                if isinstance(sr, dict):
                    items = [x for x in (sr.get("results") or []) if isinstance(x, dict)]
                    if not items and sr.get("error"):
                        search_err = str(sr.get("error"))[:160]
            except Exception as exc:  # noqa: BLE001
                search_err = f"{type(exc).__name__}: {exc}"[:160]
        if items:
            blocks = []
            for i, it in enumerate(items[:4], 1):
                title = str(it.get("title") or "")[:120]
                url = str(it.get("url") or it.get("link") or "")[:200]
                snip = str(it.get("snippet") or it.get("summary") or it.get("content") or "")[:360]
                blocks.append(f"[{i}] 标题：{title}\n摘要：{snip}\n来源：{url}")
            extra = ("【刚刚联网检索到的真实资料】\n" + "\n\n".join(blocks)
                     + "\n\n请根据以上资料用自然语言直接回答用户的问题，条理化总结，并在相关处自然带上来源序号或网址，不要生硬照抄摘要。")
            r = self._stream_local_direct(text, seeds, on_delta=on_delta,
                                          extra_context=extra,
                                          extra_sys="\n本次回答基于刚刚检索到的网页资料，请引用资料内容作答，不要编造资料里没有的数字。")
            return {**r, "route": "search", "answer_source": "tool_result",
                    "sign_action": "search_evidence_synthesized_by_local7b",
                    "search_result_count": len(items), "unverified": True,
                    "best_effort": False}
        # 搜索无结果/未配置：不硬撑，转外脑候选 + 签收（或本地）
        out = self._cloud_with_sign(runtime, text, ctx_block, seeds, state_dict, goal,
                                    on_delta=on_delta)
        out["search_fallback_reason"] = search_err or "no_search_results"
        out["search_fallback_to_cloud"] = True
        return out

    def _code_and_answer(self, runtime: Any, text: str, seeds: List[Dict[str, Any]],
                         state_dict: Dict[str, Any], on_delta=None) -> Dict[str, Any]:
        brain = getattr(runtime, "brain", None)
        sandbox = resolve_runtime_component(runtime, ("sandbox", "code_sandbox"))
        if brain is None or not hasattr(brain, "act") or sandbox is None:
            r = self._stream_local_direct(text, seeds, on_delta=on_delta)
            return {**r, "route": "no_tool", "answer_source": "local_7b",
                    "code_fallback_reason": "sandbox_or_brain_unavailable",
                    "unverified": True, "best_effort": False}
        t0 = time.perf_counter()
        def _run_code(code_txt: str) -> Dict[str, Any]:
            if hasattr(sandbox, "run_script") and callable(getattr(sandbox, "run_script")):
                return sandbox.run_script(code_txt)
            return sandbox.run(code_txt, "")

        base_prompt = (f"请写一个能直接运行的 Python 脚本来精确计算/解决以下问题，并用 print() 打印最终结果数值（只给代码，不要解释）：\n{text}")
        cand = ""
        code_res: Dict[str, Any] = {}
        code_retry_used = False
        first_code_stderr = ""
        last_err_for_retry = ""
        for attempt in range(2):
            prompt_i = base_prompt if attempt == 0 else (
                "你上次为下面这道题写的 Python 代码没有产生有效标准输出（报错或 stdout 为空）。请修正后重新给出完整可运行的 Python 代码，"
                "只用半角英文标点，必须确保顶层执行到 print(最终结果数值)（若定义了函数务必调用它），只给代码不要解释：\n"
                f"原题：{text}\n上次代码：\n{cand[:1200]}\n问题原因：\n{last_err_for_retry[:500]}"
            )
            act_out = brain.act(
                {"prompt": prompt_i, "family": "code",
                 "constraints": ["只用半角英文标点", "只给可运行 Python 代码并用 print 打印最终结果"]},
                state_dict, seeds[:3])
            cand = ensure_top_level_expression_printed(
                normalize_python_code(extract_code(act_out.get("answer") if isinstance(act_out, dict) else act_out)))
            code_res = _run_code(cand)
            stdout_i = str(code_res.get("stdout") or "").strip()
            stderr_i = str(code_res.get("stderr") or "").strip()
            if bool(code_res.get("passed")) and code_res.get("exit_code") == 0 and stdout_i:
                break
            if attempt == 0:
                code_retry_used = True
                first_code_stderr = stderr_i[-600:]
                last_err_for_retry = stderr_i or "exit_code=0 但 stdout 为空（代码没有实际 print 输出，可能漏了函数调用或 print 语句）"
        stdout = str(code_res.get("stdout") or "").strip()
        stderr = str(code_res.get("stderr") or "").strip()
        passed = bool(code_res.get("passed") and code_res.get("exit_code") == 0 and stdout)
        audit_fields = {
            "code_passed": passed, "code_exit_code": code_res.get("exit_code"),
            "code_stdout": stdout[:300], "code_retry_used": code_retry_used,
            "code_first_stderr": first_code_stderr[:240], "code_executed": cand[:800],
            "code_total_latency_s": round(time.perf_counter() - t0, 3),
        }
        if not passed:
            # 沙箱两次未成功或 stdout 为空：绝不把报错公文或未验证心算数当已验证工具结果交给用户；
            # 也不让本地 7B 在心算失败提示下硬猜数字，统一回退外脑候选+7B签收，并保留沙箱失败审计字段
            ctx_lines = []
            for hr in self.load_history(limit=6)[-6:]:
                who = "用户" if hr.get("role") == "user" else "小袁"
                ctx_lines.append(f"{who}：{str(hr.get('text') or '')[:80]}")
            r = self._cloud_with_sign(runtime, text, "\n".join(ctx_lines), seeds,
                                      {"goal": CHAT_GOAL, "commitments": list(CHAT_COMMITMENTS),
                                       "boundaries": list(CHAT_BOUNDARIES)},
                                      CHAT_GOAL, on_delta=on_delta)
            return {**r, **audit_fields, "route": str(r.get("route") or "cloud"),
                    "answer_source": "cloud_after_sandbox_failed",
                    "code_fallback_reason": "sandbox_failed_or_empty_output_after_retry",
                    "sandbox_verified": False, "best_effort": bool(r.get("best_effort", False))}
        exec_summary = (
            f"【代码沙箱真实执行结果】\n执行成功：{passed}\n"
            f"标准输出 stdout：\n{stdout[:900] or '（空）'}\n"
            f"标准错误 stderr：\n{stderr[:500] or '（无）'}"
        )
        extra = (f"【你刚编写的代码】\n```python\n{cand[:1500]}\n```\n\n{exec_summary}\n\n"
                 "请用简洁清晰的中文向用户汇报计算/验证结果，先给结论，再简要解释关键步骤。"
                 "重要：汇报中的最终数值必须与上面 stdout 的真实输出完全一致，严禁自己心算或改写数字！")
        r = self._stream_local_direct(text, seeds, on_delta=on_delta, extra_context=extra)
        verified_num = extract_sandbox_numeric_result(stdout)
        guarded_reply, summary_guard_corrected = enforce_sandbox_number_in_reply(
            str(r.get("reply") or ""), verified_num)
        if summary_guard_corrected:
            # 流式界面同步补发纠正句，避免用户只看到前面被 7B 写错的数字
            tail = guarded_reply[len(str(r.get("reply") or "")):]
            if on_delta is not None and tail:
                try:
                    on_delta(tail)
                except Exception:
                    pass
            r = {**r, "reply": guarded_reply}
        return {**r, **audit_fields, "route": "code_sandbox", "answer_source": "tool_result",
                "summary_guard_corrected": summary_guard_corrected,
                "verified_sandbox_number": verified_num,
                "sign_action": "code_executed_verified_by_sandbox",
                "unverified": False, "best_effort": False}

    def _ask_fast_chat(self, text: str, on_delta=None) -> Dict[str, Any]:
        t_start = time.perf_counter()
        runtime = self.runtime
        goal = CHAT_GOAL
        state_dict: Dict[str, Any] = {"goal": goal, "commitments": list(CHAT_COMMITMENTS),
                                      "boundaries": list(CHAT_BOUNDARIES)}
        daemon = getattr(runtime, "daemon", None)
        if daemon is not None and hasattr(daemon, "on_event"):
            try:
                daemon.on_event({"type": "task_start", "task_id": f"chat_{uuid.uuid4().hex[:10]}",
                                 "goal": CHAT_GOAL, "commitments": list(CHAT_COMMITMENTS),
                                 "boundaries": list(CHAT_BOUNDARIES)})
            except Exception:
                pass
        brain = getattr(runtime, "brain", None)
        if brain is not None and hasattr(brain, "load_self_state"):
            try:
                st_obj = brain.load_self_state(getattr(runtime, "session_id", None))
                if st_obj is not None and hasattr(st_obj, "to_dict"):
                    state_dict = st_obj.to_dict()
                    goal = str(state_dict.get("goal") or goal)
            except Exception:
                pass
        # 上下文回顾（先取，再写本轮 user 历史）
        hist_rows = self.load_history(limit=8)
        ctx_lines = []
        for r in hist_rows[-6:]:
            who = "用户" if r.get("role") == "user" else "小袁"
            ctx_lines.append(f"{who}：{str(r.get('text') or '')[:80]}")
        ctx_block = "\n".join(ctx_lines)

        # 1) 显式用户教导 -> 写阿赖耶识软种子（external=False，诚实标注用户主观反馈）
        taught_seed = self._maybe_write_user_teaching_seed(runtime, text)
        seeds = self._chat_recall_seeds(runtime, limit=5)

        # 2) 末那识一念路由（logprob 概率分布，不是自报模板常数）
        probe = self._fast_route_probe(text, ctx_block, seeds)
        route = probe["route"]
        route_conf = float(probe.get("route_conf") or 0.5)
        margin = float(probe.get("margin") or 0.0)
        tau = float(os.environ.get("XIAOYUAN_CHAT_ROUTE_TAU", "0.45") or 0.45)
        # 末那识犹豫条件：分布最高概率过低，或最佳非 D 但与前一名差距很小
        hesitate = (route_conf < tau) or (route != "no_tool" and margin < 0.12)

        stream_pieces: List[str] = []
        t_first_piece: List[Optional[float]] = [None]

        def _cb(piece: str) -> None:
            if piece and t_first_piece[0] is None:
                t_first_piece[0] = time.perf_counter() - t_start
            stream_pieces.append(str(piece))
            if on_delta is not None:
                try:
                    on_delta(piece)
                except Exception:
                    pass

        extra_meta: Dict[str, Any] = {}
        # 末那识对“纯直答不用工具”把握不足（D 概率低）且明显倾向检索/代码时，优先用便宜准确的工具验证，
        # 而不是闭眼心算或直接推给慢外脑（吸取 route 塌缩 cloud 负优化教训）。
        if (taught_seed is None and route == "no_tool" and isinstance(probe.get("probs"), dict)):
            pD = float(probe["probs"].get("D", 0.0))
            pS = float(probe["probs"].get("S", 0.0))
            pC = float(probe["probs"].get("C", 0.0))
            if pD < 0.65 and pS > 0.20 and pS >= pC and pS >= pD - 0.12:
                extra_meta["route_refined"] = f"D_low_conf({pD:.3f})_to_search(S={pS:.3f})"
                route = "search"
            else:
                _c_flag, _c_reason = refine_code_route(text, pD, pC)
                if _c_flag:
                    extra_meta["route_refined"] = _c_reason
                    route = "code_sandbox"
                    hesitate = False
        if taught_seed is not None and route == "no_tool":
            # 用户教导确认轮：直接温暖确认已记下，并自然复述确认要点（无需上云）
            r = self._stream_local_direct(
                text, seeds, on_delta=_cb,
                extra_sys=f"\n用户刚才明确教了你一条经验/偏好（已存入长期种子库）：{taught_seed.get('content','')}。请用自然简短的中文确认你记住了这条教导，并简单说说以后怎么做，不要生硬背书。")
            extra_meta["user_teaching_seed_id"] = str(taught_seed.get("id") or "")
            res = {**r, "route": "no_tool", "answer_source": "local_7b",
                   "sign_action": "user_teaching_seed_written", "unverified": False,
                   "best_effort": False}
        elif route == "no_tool" and not hesitate:
            r = self._stream_local_direct(text, seeds, on_delta=_cb, extra_sys=identity_direct_extra_sys(text))
            res = {**r, "route": "no_tool", "answer_source": "local_7b",
                   "sign_action": "local_direct_manna_confident",
                   "unverified": True, "best_effort": False}
        elif route == "search":
            res = self._search_and_answer(runtime, text, ctx_block, seeds, goal,
                                          state_dict, on_delta=_cb)
        elif route == "code_sandbox":
            res = self._code_and_answer(runtime, text, seeds, state_dict, on_delta=_cb)
        else:
            # route == cloud 或末那识犹豫：请外脑候选 + 7B 签收
            res = self._cloud_with_sign(runtime, text, ctx_block, seeds, state_dict, goal,
                                        on_delta=_cb)
            if hesitate and res.get("route") == "cloud":
                extra_meta["hedge_escalated"] = True

        reply = str(res.get("reply") or "").strip()
        if not reply and stream_pieces:
            reply = "".join(stream_pieces).strip()
        latency = round(time.perf_counter() - t_start, 3)
        ft = res.get("first_token_s")
        if ft is None:
            ft = round(t_first_piece[0], 3) if t_first_piece[0] is not None else round(latency, 3)
        res["first_token_s"] = round(float(ft), 3)

        out = {
            "ok": True,
            "reply": reply,
            "route": str(res.get("route") or route),
            "answer_source": str(res.get("answer_source") or "local_7b"),
            "latency_s": latency,
            "first_token_s": res["first_token_s"],
            "best_effort": bool(res.get("best_effort", False)),
            "unverified": bool(res.get("unverified", True)),
            "trace_id": f"chat_fast_{uuid.uuid4().hex[:12]}",
            "sign": res.get("sign_action") or "",
            "route_conf": round(route_conf, 4),
            "pipeline": "manna_flow_v35",
        }
        # 透传真实工具/签收执行证据（避免外层白名单把沙箱/搜索/外脑审计字段吞掉）
        for _k in ("code_passed", "code_exit_code", "code_stdout", "code_total_latency_s", "code_executed",
                   "summary_guard_corrected", "verified_sandbox_number", "sandbox_verified",
                   "code_fallback_reason", "code_retry_used", "code_first_stderr",
                   "search_result_count", "search_fallback_reason",
                   "search_fallback_to_cloud", "cloud_answer_preview", "revise_guard_candidate",
                   "cloud_model_used", "cloud_propose_latency_s", "sign_latency_s"):
            if _k in res:
                out[_k] = res[_k]
        out["meta_detail"] = {
            "route_conf": round(route_conf, 4), "route_probs": probe.get("probs"),
            "route_margin": margin, "route_tau": tau, "hesitate": hesitate,
            "probe_source": probe.get("probe_source"),
            "probe_latency_s": probe.get("probe_latency_s"),
            "sign_action": res.get("sign_action"), "sign_label": res.get("sign_label"),
            "sign_conf": res.get("sign_conf"), "seq_conf": res.get("seq_conf"),
            "tokens_per_s": res.get("tokens_per_s"),
            "recalled_seed_ids": [str(s.get("id")) for s in seeds if s.get("id")][:5],
            "hard_seed_applied": probe.get("hard_seed_applied"),
            "code_passed": res.get("code_passed"), "code_stdout": str(res.get("code_stdout") or "")[:200],
            "search_result_count": res.get("search_result_count"),
            "cloud_model_used": res.get("cloud_model_used"),
            **extra_meta,
        }
        self._append_history("user", text, route="user", answer_source="user")
        self._append_history(
            "assistant", reply, route=out["route"], answer_source=out["answer_source"],
            latency_s=latency, best_effort=out["best_effort"], pipeline="manna_flow_v35")
        return out

    def _ask_locked(self, text: str, on_delta=None) -> Dict[str, Any]:
        assert self.runtime is not None
        t0 = time.time()
        first_token_s = None
        stream_cb = None
        if on_delta is not None:
            def stream_cb(piece: str) -> None:
                nonlocal first_token_s
                if not piece:
                    return
                if first_token_s is None:
                    first_token_s = round(time.time() - t0, 3)
                try:
                    on_delta(piece)
                except Exception:  # noqa: BLE001
                    pass
        ctx = self._recent_context(6)
        self._append_history("user", text)
        task = {
            "task_id": f"chat_{int(time.time() * 1000)}_{uuid.uuid4().hex[:6]}",
            "family": "chat",
            "prompt": text[:2000],
            "goal": CHAT_GOAL,
            "commitments": list(CHAT_COMMITMENTS),
            "boundaries": list(CHAT_BOUNDARIES),
            "context": ("最近私聊记录（仅供理解上下文，不改变当前问题）：\n" + ctx) if ctx else "",
        }
        try:
            step_kwargs = {"max_rounds": 1}
            if stream_cb is not None:
                step_kwargs["on_delta"] = stream_cb
            res = self.runtime.step({"task": task, "goal": CHAT_GOAL}, **step_kwargs)
            tr = (res or {}).get("trace") or {}
            answer = str(tr.get("answer") or tr.get("retry_candidate") or tr.get("local_answer") or "").strip()
            if not answer:
                answer = "这一轮没有生成有效回答。可以换一种说法再问我一次。"
            decision = tr.get("decision") or {}
            meta = {
                "route": tr.get("route") or "",
                "answer_source": tr.get("answer_source") or "",
                "decision_source": tr.get("decision_source") or "",
                "confidence": decision.get("confidence"),
                "hedge": decision.get("hedge"),
                "latency_s": round(time.time() - t0, 2),
                "first_token_s": first_token_s,
                "streamed": bool(first_token_s is not None),
                "trace_id": tr.get("trace_id") or "",
                "best_effort": bool((res or {}).get("best_effort")),
                "unverified": bool(tr.get("unverified", True)),
                "evidence_refs": list(tr.get("evidence_refs") or [])[:3],
                "cloud_model": ((tr.get("cloud_packet") or {}).get("model") or ""),
            }
            self._append_history("assistant", answer, **meta)
            return {"ok": True, "reply": answer, **meta}
        except Exception as exc:  # noqa: BLE001
            err = f"对话运行时出错：{type(exc).__name__}: {exc}"
            self._append_history("assistant", err, error=True)
            return {"ok": False, "error": err, "reply": err, "latency_s": round(time.time() - t0, 2)}


__all__ = ["ChatAgent", "default_state_dir", "CHAT_GOAL", "CHAT_COMMITMENTS",
           "CHAT_BOUNDARIES", "DEFAULT_SESSION_ID"]