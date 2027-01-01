# -*- coding: utf-8 -*-
"""sevenb_kernel.py —— 真实本地 7B/8B 内核（旧 DeepSeek-R1-Distill-Qwen-7B 或 Qwen3-8B + 可选 LoRA）。

口径：
  * 惰性加载：只有调用 load()/__call__() 才 import torch/transformers/peft；
  * 4bit NF4 量化，单进程只加载一个模型（8GB WDDM 不能同进程放两个大模型）；
  * 输入 prompt → 输出原始文本；JSON 解析/白名单校验由 SevenBKernel 负责；
  * base_profile="deepseek_r1" 保持旧行为；base_profile="qwen3" 使用 Qwen3 chat template，
    enable_thinking=False，prefill 为空，不写死 R1 的 </think> 预填。
"""
from __future__ import annotations

import hashlib
import json
import math
import os
import subprocess
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any, Dict, Optional

DEFAULT_MODEL_PATH = r"D:\AI模型\DeepSeek-R1-Distill-Qwen-7B"
QWEN3_MODEL_PATH = r"D:\AI模型\Qwen3-8B"
DEFAULT_OLLAMA_MODEL = "xiaoyuan-qwen3-v6-q4mix"
# 桌面聊天默认快路径：实测 Q5_0 全量比 FFN Q4_0 显著保真（seed108 翻转 20/30 vs 16/30、
# route 100% vs 94.12%、hedge 95.59% vs 70.59%），在 CUDA 后端下仍保持 ~38 tok/s。
DEFAULT_CHAT_OLLAMA_MODEL = "xiaoyuan-qwen3-v5healthy-q5all"
DEFAULT_OLLAMA_URL = "http://127.0.0.1:11434"
# LB-1.1：默认不加载任何旧 adapter；新 adapter 必须显式传入（避免旧 physics adapter 误挂）。
DEFAULT_ADAPTER_PATH = None


def _sha256_file(path: str | Path) -> str:
    p = Path(path)
    if not p.exists():
        return ""
    h = hashlib.sha256()
    with p.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def _sha256_text(text: str) -> str:
    return hashlib.sha256(str(text or "").encode("utf-8")).hexdigest()


def adapter_compatibility_error(base_model: str, adapter_path: str,
                                base_profile: str = "") -> str:
    """防呆：禁止把旧 Qwen2/DeepSeek 的 v3 adapter 加载到 Qwen3-8B（或反向混加载）。"""
    if not adapter_path:
        return ""
    cfg_path = Path(adapter_path) / "adapter_config.json"
    if not cfg_path.exists():
        return ""
    try:
        import json
        cfg = json.loads(cfg_path.read_text(encoding="utf-8"))
    except Exception:  # noqa: BLE001
        return ""
    ab = str(cfg.get("base_model_name_or_path") or "")
    bm = str(base_model or "")
    hay = (bm + " " + str(base_profile or "")).lower()
    ab_low = ab.lower()
    base_is_qwen3 = ("qwen3" in hay)
    adapter_is_qwen3 = ("qwen3" in ab_low)
    if base_is_qwen3 and ("deepseek" in ab_low or "qwen2" in ab_low or adapter_is_qwen3 is False and ab):
        return f"adapter_incompatible_with_qwen3: adapter_base={ab}"
    if (not base_is_qwen3) and adapter_is_qwen3:
        return f"qwen3_adapter_incompatible_with_old_base: adapter_base={ab}"
    return ""


class RealSevenBInvoker:
    """真实本地小脑推理包装；对外只是 Callable[[str], str]（兼容旧调用）。"""

    def __init__(self, model_path: str = DEFAULT_MODEL_PATH,
                 adapter_path: Optional[str] = DEFAULT_ADAPTER_PATH,
                 *, max_new_tokens: int = 96, load_in_4bit: bool = True,
                 trust_remote_code: bool = True,
                 base_profile: str = "deepseek_r1",
                 chat_template: str = "",
                 enable_thinking: Optional[bool] = None,
                 prefill: Optional[str] = None) -> None:
        self.model_path = str(model_path)
        self.adapter_path = str(adapter_path) if adapter_path else ""
        self.max_new_tokens = int(max_new_tokens)
        self.load_in_4bit = bool(load_in_4bit)
        self.trust_remote_code = bool(trust_remote_code)
        self.base_profile = str(base_profile or "deepseek_r1")
        if chat_template:
            self.chat_template = str(chat_template)
        else:
            self.chat_template = "qwen3" if self.base_profile == "qwen3" else "deepseek_r1"
        if enable_thinking is None:
            self.enable_thinking = False if self.chat_template == "qwen3" else None
        else:
            self.enable_thinking = bool(enable_thinking)
        if prefill is None:
            # 旧 R1 行为由 IntegratedBrain 传 "</think>\n\n"；Qwen3 不预填任何思维块。
            self.prefill = "" if self.chat_template == "qwen3" else ""
        else:
            self.prefill = str(prefill)
        self.model: Any = None
        self.tok: Any = None
        self.loaded = False
        self.load_s = 0.0
        self.calls = 0
        self.total_latency_s = 0.0
        self.last_latency_s = 0.0
        self.last_error = ""
        self.peak_memory_mb = 0.0
        self.last_prompt_tokens = 0
        self.last_generated_tokens = 0
        self.last_tokens_per_s = 0.0
        self.adapter_sha = ""
        self.chat_template_sha = ""
        self.revision = ""
        self.model_type = ""
        self.num_hidden_layers = 0
        self.hidden_size = 0
        self.gpu_name = ""

    def _apply_template(self, messages: list[dict[str, str]]) -> str:
        kwargs: Dict[str, Any] = {"tokenize": False, "add_generation_prompt": True}
        if self.chat_template == "qwen3" or self.enable_thinking is not None:
            kwargs["enable_thinking"] = bool(self.enable_thinking) if self.chat_template == "qwen3" else self.enable_thinking
        try:
            text = self.tok.apply_chat_template(messages, **kwargs)
        except TypeError:
            kwargs.pop("enable_thinking", None)
            text = self.tok.apply_chat_template(messages, **kwargs)
        except Exception:  # noqa: BLE001
            text = "\n".join(str(m.get("content", "")) for m in messages)
        return str(text)

    def load(self) -> None:
        if self.loaded:
            return
        t0 = time.time()
        try:
            import torch
            from transformers import AutoModelForCausalLM, AutoTokenizer, BitsAndBytesConfig
            self.tok = AutoTokenizer.from_pretrained(self.model_path, trust_remote_code=self.trust_remote_code)
            if self.tok.pad_token is None:
                self.tok.pad_token = self.tok.eos_token
            self.tok.padding_side = "left"
            self.chat_template_sha = _sha256_text(getattr(self.tok, "chat_template", "") or "")
            kwargs: Dict[str, Any] = {"trust_remote_code": self.trust_remote_code,
                                      "device_map": {"": 0} if (self.load_in_4bit and torch.cuda.is_available()) else "auto",
                                      "torch_dtype": torch.bfloat16}
            if self.load_in_4bit:
                kwargs["quantization_config"] = BitsAndBytesConfig(
                    load_in_4bit=True, bnb_4bit_quant_type="nf4",
                    bnb_4bit_use_double_quant=True,
                    bnb_4bit_compute_dtype=torch.bfloat16,
                    llm_int8_skip_modules=([] if self.chat_template == "qwen3" else None))
            self.model = AutoModelForCausalLM.from_pretrained(self.model_path, **kwargs)
            cfg = getattr(self.model, "config", None)
            self.model_type = str(getattr(cfg, "model_type", "") or "")
            self.num_hidden_layers = int(getattr(cfg, "num_hidden_layers", 0) or 0)
            self.hidden_size = int(getattr(cfg, "hidden_size", 0) or 0)
            self.revision = str(getattr(cfg, "_commit_hash", "") or "")
            if self.adapter_path and Path(self.adapter_path).exists():
                err = adapter_compatibility_error(self.model_path, self.adapter_path, self.base_profile)
                if err:
                    raise ValueError(err)
                from peft import PeftModel
                self.model = PeftModel.from_pretrained(self.model, self.adapter_path)
                self.adapter_sha = _sha256_file(Path(self.adapter_path) / "adapter_model.safetensors")
            self.model.eval()
            # 本机 Qwen3 generation_config 的 use_cache 默认是 false；必须显式开启 KV cache，
            # 否则每生成一个 token 都重算整段前缀（实测 3.3 vs 8.1 tok/s）。
            try:
                self.model.generation_config.use_cache = True
            except Exception:
                pass
            if torch.cuda.is_available():
                self.gpu_name = torch.cuda.get_device_name(0)
                torch.cuda.reset_peak_memory_stats()
            self.loaded = True
            self.load_s = round(time.time() - t0, 2)
        except Exception as exc:  # noqa: BLE001
            self.last_error = f"{type(exc).__name__}: {exc}"[:500]
            self.loaded = False
            raise

    def __call__(self, prompt: Any, prefill: str = "", max_new_tokens: Optional[int] = None) -> str:
        if not self.loaded:
            self.load()
        import torch
        t0 = time.time()
        if isinstance(prompt, dict):
            messages = []
            if prompt.get("system"):
                messages.append({"role": "system", "content": str(prompt["system"])})
            messages.append({"role": "user", "content": str(prompt.get("user", ""))})
        else:
            messages = [{"role": "user", "content": str(prompt)}]
        text = self._apply_template(messages)
        pf = str(prefill or "") if prefill is not None else ""
        if self.chat_template == "qwen3" and pf == "</think>\n\n":
            pf = ""  # 防呆：Qwen3 绝不沿用 R1 预填
        if pf:
            text = text + pf
        enc = self.tok(text, return_tensors="pt", add_special_tokens=False).to(self.model.device)
        with torch.inference_mode():
            mt = int(max_new_tokens) if max_new_tokens else self.max_new_tokens
            gen = self.model.generate(**enc, max_new_tokens=mt, do_sample=False,
                                      use_cache=True,
                                      pad_token_id=self.tok.eos_token_id)
        new_tokens = gen[0][enc["input_ids"].shape[1]:]
        out = pf + self.tok.decode(new_tokens, skip_special_tokens=True)
        gen_elapsed = max(1e-6, time.time() - t0)
        self.last_prompt_tokens = int(enc["input_ids"].shape[1])
        self.last_generated_tokens = int(new_tokens.shape[0])
        self.last_tokens_per_s = round(self.last_generated_tokens / gen_elapsed, 2)
        self.calls += 1
        self.last_latency_s = round(gen_elapsed, 3)
        self.total_latency_s += self.last_latency_s
        if torch.cuda.is_available():
            self.peak_memory_mb = round(torch.cuda.max_memory_allocated() / (1024 * 1024), 1)
        return out

    def health(self) -> Dict[str, Any]:
        alloc = reserved = 0.0
        try:
            import torch
            if torch.cuda.is_available():
                alloc = round(torch.cuda.memory_allocated() / (1024 * 1024), 1)
                reserved = round(torch.cuda.memory_reserved() / (1024 * 1024), 1)
        except Exception:  # noqa: BLE001
            pass
        return {
            "kind": "real_local_lm",
            "loaded": self.loaded,
            "model_path": self.model_path,
            "base_profile": self.base_profile,
            "chat_template": self.chat_template,
            "enable_thinking": self.enable_thinking,
            "chat_template_sha": self.chat_template_sha,
            "revision": self.revision,
            "model_type": self.model_type,
            "num_hidden_layers": self.num_hidden_layers,
            "hidden_size": self.hidden_size,
            "gpu_name": self.gpu_name,
            "adapter_path": self.adapter_path,
            "adapter_sha": self.adapter_sha[:16],
            "max_new_tokens": self.max_new_tokens,
            "load_s": self.load_s,
            "calls": self.calls,
            "total_latency_s": round(self.total_latency_s, 2),
            "avg_latency_s": round(self.total_latency_s / self.calls, 3) if self.calls else 0.0,
            "last_prompt_tokens": self.last_prompt_tokens,
            "last_generated_tokens": self.last_generated_tokens,
            "last_tokens_per_s": self.last_tokens_per_s,
            "peak_memory_mb": self.peak_memory_mb,
            "gpu_allocated_mb": alloc,
            "gpu_reserved_mb": reserved,
            "last_error": self.last_error,
        }

    def unload(self) -> None:
        try:
            import torch
            if self.model is not None:
                del self.model
            self.model = None
            self.tok = None
            self.loaded = False
            if torch.cuda.is_available():
                torch.cuda.empty_cache()
        except Exception as exc:  # noqa: BLE001
            self.last_error = f"unload:{type(exc).__name__}: {exc}"[:200]


class OllamaInvoker:
    """快速本地小脑后端：Ollama(llama.cpp/CUDA) 常驻热模型 + GGUF 量化权重。

    与 RealSevenBInvoker 对外同接口：callable(prompt, prefill="", max_new_tokens=None) -> str。
    prompt 可为 {"system":..., "user":...} 或纯字符串；由 Ollama 用模型自带 Qwen3 chat
    template 渲染，`think=False` 关闭 Qwen3 思考块，输出与一体脑训练分布一致。
    """

    def __init__(self, model: str = DEFAULT_OLLAMA_MODEL,
                 base_url: str = DEFAULT_OLLAMA_URL, *,
                 max_new_tokens: int = 512,
                 num_ctx: int = 2048,
                 num_gpu: int = 99,
                 temperature: float = 0.0,
                 keep_alive: str = "30m",
                 warmup: bool = True,
                 think: bool = False,
                 timeout_s: float = 180.0) -> None:
        self.model = str(model or DEFAULT_OLLAMA_MODEL)
        self.resolved_model = ""
        self.base_url = str(base_url or DEFAULT_OLLAMA_URL).rstrip("/")
        self.max_new_tokens = int(max_new_tokens)
        self.num_ctx = int(num_ctx)
        self.num_gpu = int(num_gpu)
        self.temperature = float(temperature)
        self.keep_alive = str(keep_alive)
        self.warmup = bool(warmup)
        self.think = bool(think)
        self.timeout_s = float(timeout_s)
        self.model_path = self.model
        self.adapter_path = ""
        self.base_profile = "qwen3"
        self.chat_template = "qwen3"
        self.enable_thinking = bool(think)
        self.loaded = False
        self.load_s = 0.0
        self.warmup_s = 0.0
        self.calls = 0
        self.total_latency_s = 0.0
        self.last_latency_s = 0.0
        self.last_error = ""
        self.peak_memory_mb = 0.0
        self.last_prompt_tokens = 0
        self.last_generated_tokens = 0
        self.last_tokens_per_s = 0.0
        self.last_load_duration_s = 0.0
        self.last_first_token_s = 0.0
        self.adapter_sha = ""
        self.chat_template_sha = ""
        self.revision = ""
        self.model_type = "qwen3"
        self.num_hidden_layers = 0
        self.hidden_size = 0
        self.gpu_name = ""
        self.gpu_percent = 0.0
        self.backend_library = ""
        self.last_logprobs: list = []
        self.ctx_limit_warnings = 0

    def _http_json(self, method: str, path: str, payload: Optional[Dict[str, Any]] = None,
                   timeout_s: Optional[float] = None) -> Dict[str, Any]:
        url = self.base_url + path
        data = None
        headers = {}
        if payload is not None:
            data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
            headers["Content-Type"] = "application/json; charset=utf-8"
        req = urllib.request.Request(url, data=data, headers=headers, method=method)
        try:
            with urllib.request.urlopen(req, timeout=timeout_s or self.timeout_s) as resp:
                raw = resp.read().decode("utf-8", errors="replace")
            return json.loads(raw) if raw.strip() else {}
        except urllib.error.HTTPError as exc:
            body = ""
            try:
                body = exc.read().decode("utf-8", errors="replace")[:500]
            except Exception:
                pass
            raise RuntimeError(f"ollama_http_{exc.code}: {body or exc.reason}") from exc
        except urllib.error.URLError as exc:
            raise RuntimeError(f"ollama_unreachable: {self.base_url} ({exc.reason})") from exc
        except TimeoutError as exc:
            raise RuntimeError(f"ollama_timeout: {self.base_url}{path}") from exc

    def _find_model(self) -> str:
        tags = self._http_json("GET", "/api/tags", timeout_s=10.0)
        names = [str(m.get("name") or m.get("model") or "") for m in (tags.get("models") or []) if isinstance(m, dict)]
        if self.model in names:
            return self.model
        base = self.model.split(":")[0]
        for n in names:
            if n.split(":")[0] == base:
                return n
        return ""

    def _ps_info(self) -> Dict[str, Any]:
        try:
            ps = self._http_json("GET", "/api/ps", timeout_s=5.0)
        except Exception:  # noqa: BLE001
            return {}
        target = self.resolved_model or self.model
        base = target.split(":")[0]
        for m in (ps.get("models") or []):
            if not isinstance(m, dict):
                continue
            name = str(m.get("name") or m.get("model") or "")
            if name == target or name.split(":")[0] == base:
                size = float(m.get("size") or 0)
                size_vram = float(m.get("size_vram") or 0)
                pct = round(100.0 * size_vram / size, 1) if size > 0 else 0.0
                return {"name": name, "size": size, "size_vram": size_vram,
                        "vram_percent": pct, "context_length": m.get("context_length")}
        return {}

    @staticmethod
    def _detect_gpu_name() -> str:
        try:
            cp = subprocess.run(
                ["nvidia-smi", "--query-gpu=name", "--format=csv,noheader"],
                capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=5,
                creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
            )
            if cp.returncode == 0:
                lines = [x.strip() for x in cp.stdout.splitlines() if x.strip()]
                if lines:
                    return lines[0]
        except Exception:  # noqa: BLE001
            pass
        return ""

    def load(self) -> None:
        if self.loaded:
            return
        t0 = time.time()
        try:
            matched = self._find_model()
            if not matched:
                try:
                    from .ollama_runtime import ensure_ollama_model_registered
                    reg = ensure_ollama_model_registered(self.model, self.base_url)
                    if reg.get('ok'):
                        matched = self._find_model()
                except Exception:
                    pass
            if not matched:
                raise RuntimeError(
                    f"ollama_model_missing: {self.model}（Ollama 未安装该模型且未找到可自动注册的本地 GGUF；"
                    f"请确认 ollama list 中有此模型后再启动）")
            self.resolved_model = matched
            self.gpu_name = self._detect_gpu_name()
            try:
                from .ollama_runtime import detect_base_url_library
                self.backend_library = detect_base_url_library(self.base_url)
            except Exception:  # noqa: BLE001
                self.backend_library = ""
            if self.warmup:
                wt = time.time()
                self._chat_request(
                    messages=[{"role": "user", "content": "ping"}],
                    max_new_tokens=1, num_ctx=self.num_ctx,
                )
                self.warmup_s = round(time.time() - wt, 2)
            ps = self._ps_info()
            if ps:
                self.gpu_percent = float(ps.get("vram_percent") or 0.0)
                if self.gpu_percent <= 0.0:
                    self.gpu_name = ""
            self.loaded = True
            self.load_s = round(time.time() - t0, 2)
            self.last_error = ""
        except Exception as exc:  # noqa: BLE001
            self.last_error = f"{type(exc).__name__}: {exc}"[:500]
            self.loaded = False
            raise

    def unload(self) -> None:
        try:
            if self.loaded:
                self._http_json("POST", "/api/generate",
                                {"model": self.resolved_model or self.model, "keep_alive": 0, "stream": False},
                                timeout_s=10.0)
        except Exception as exc:  # noqa: BLE001
            self.last_error = f"unload:{type(exc).__name__}: {exc}"[:200]
        finally:
            self.loaded = False

    @staticmethod
    def _messages_from_prompt(prompt: Any) -> list[dict[str, str]]:
        if isinstance(prompt, list):
            out: list[dict[str, str]] = []
            for m in prompt:
                if isinstance(m, dict) and m.get("role") in ("system", "user", "assistant"):
                    out.append({"role": str(m["role"]), "content": str(m.get("content") or "")})
            return out
        if isinstance(prompt, dict):
            msgs: list[dict[str, str]] = []
            system = str(prompt.get("system") or "").strip()
            if system:
                msgs.append({"role": "system", "content": system})
            extra = prompt.get("messages")
            if isinstance(extra, list):
                for m in extra:
                    if isinstance(m, dict) and m.get("role") in ("system", "user", "assistant"):
                        msgs.append({"role": str(m["role"]), "content": str(m.get("content") or "")})
                return msgs
            user = prompt.get("user")
            if user is None:
                user = prompt.get("prompt")
            msgs.append({"role": "user", "content": str(user or "")})
            return msgs
        return [{"role": "user", "content": str(prompt or "")}]

    def _normalize_prefill(self, prefill: Optional[str]) -> str:
        pf = str(prefill or "")
        # 与 RealSevenBInvoker 相同防呆：Qwen3 绝不沿用 R1 的 </think> 预填
        if self.chat_template == "qwen3" and pf == "</think>\n\n":
            pf = ""
        return pf

    def _chat_payload(self, messages: list[dict[str, str]], *, max_new_tokens: int,
                      num_ctx: int, stream: bool = False, prefill: str = "",
                      logprobs: bool = False) -> Dict[str, Any]:
        msgs = list(messages)
        pf = self._normalize_prefill(prefill)
        payload: Dict[str, Any] = {
            "model": self.resolved_model or self.model,
            "messages": msgs,
            "stream": bool(stream),
            "think": bool(self.think),
            "keep_alive": self.keep_alive,
            "options": {
                "num_gpu": int(self.num_gpu),
                "num_ctx": int(num_ctx),
                "num_predict": int(max_new_tokens),
                "temperature": float(self.temperature),
            },
        }
        if pf:
            # Ollama continue=True + 末尾 assistant 消息实现真正的前缀续写，
            # 返回文本按 RealSevenBInvoker 契约拼回 pf + content。
            msgs.append({"role": "assistant", "content": pf})
            payload["continue"] = True
        if logprobs:
            payload["logprobs"] = True
            if not stream:
                payload["top_logprobs"] = 10
        return payload

    def _chat_request(self, messages: list[dict[str, str]], *, max_new_tokens: int,
                      num_ctx: int, prefill: str = "", logprobs: bool = False) -> Dict[str, Any]:
        payload = self._chat_payload(messages, max_new_tokens=max_new_tokens,
                                     num_ctx=num_ctx, stream=False,
                                     prefill=prefill, logprobs=logprobs)
        return self._http_json("POST", "/api/chat", payload)

    def _check_ctx_pressure(self) -> None:
        if self.last_prompt_tokens and self.last_prompt_tokens >= max(64, self.num_ctx - 128):
            self.ctx_limit_warnings += 1

    def _update_seq_conf(self, lps_list: Any) -> None:
        vals: list[float] = []
        if isinstance(lps_list, list):
            for item in lps_list:
                try:
                    if isinstance(item, dict) and item.get("logprob") is not None:
                        lp = float(item["logprob"])
                        if math.isfinite(lp):
                            vals.append(lp)
                except Exception:
                    continue
        if vals:
            mean_lp = sum(vals) / len(vals)
            self.last_seq_mean_logprob = round(mean_lp, 6)
            self.last_seq_conf = round(math.exp(mean_lp), 6)
        else:
            self.last_seq_mean_logprob = None
            self.last_seq_conf = None

    def _record_stream_stats(self, resp: Dict[str, Any], t0: float,
                             first_token_t: Optional[float],
                             stream_lps: Optional[list] = None) -> None:
        eval_ns = float(resp.get("eval_duration") or 0)
        load_ns = float(resp.get("load_duration") or 0)
        self.last_prompt_tokens = int(resp.get("prompt_eval_count") or 0)
        self.last_generated_tokens = int(resp.get("eval_count") or 0)
        self.last_load_duration_s = round(load_ns / 1e9, 3)
        self.last_tokens_per_s = (round(self.last_generated_tokens / (eval_ns / 1e9), 2)
                                  if eval_ns > 0 and self.last_generated_tokens > 0 else 0.0)
        self.calls += 1
        self.last_latency_s = round(max(1e-6, time.time() - t0), 3)
        self.total_latency_s += self.last_latency_s
        self.last_first_token_s = round(float(first_token_t), 3) if first_token_t is not None else 0.0
        self.last_error = ""
        if stream_lps:
            self.last_logprobs = stream_lps
        else:
            self.last_logprobs = resp.get("logprobs") or [] if isinstance(resp.get("logprobs"), list) else []
        self._update_seq_conf(self.last_logprobs)
        self._check_ctx_pressure()
        ps = self._ps_info()
        if ps:
            self.gpu_percent = float(ps.get("vram_percent") or 0.0)
            self.peak_memory_mb = round(float(ps.get("size_vram") or 0) / (1024 * 1024), 1)

    def __call__(self, prompt: Any, prefill: str = "", max_new_tokens: Optional[int] = None,
                 logprobs: bool = False) -> str:
        if not self.loaded:
            self.load()
        t0 = time.time()
        messages = self._messages_from_prompt(prompt)
        pf = self._normalize_prefill(prefill)
        mt = int(max_new_tokens) if max_new_tokens else self.max_new_tokens
        try:
            resp = self._chat_request(messages=messages, max_new_tokens=mt, num_ctx=self.num_ctx,
                                      prefill=pf, logprobs=logprobs)
        except Exception as exc:  # noqa: BLE001
            self.last_error = f"{type(exc).__name__}: {exc}"[:500]
            self.last_latency_s = round(time.time() - t0, 3)
            raise
        msg = resp.get("message") if isinstance(resp.get("message"), dict) else {}
        content = str(msg.get("content") or "")
        gen_elapsed = max(1e-6, time.time() - t0)
        eval_ns = float(resp.get("eval_duration") or 0)
        load_ns = float(resp.get("load_duration") or 0)
        self.last_prompt_tokens = int(resp.get("prompt_eval_count") or 0)
        self.last_generated_tokens = int(resp.get("eval_count") or 0)
        self.last_load_duration_s = round(load_ns / 1e9, 3)
        self.last_tokens_per_s = (round(self.last_generated_tokens / (eval_ns / 1e9), 2)
                                  if eval_ns > 0 and self.last_generated_tokens > 0 else 0.0)
        self.calls += 1
        self.last_first_token_s = self.last_latency_s = round(gen_elapsed, 3)
        self.total_latency_s += self.last_latency_s
        self.last_error = ""
        self.last_logprobs = resp.get("logprobs") or [] if isinstance(resp.get("logprobs"), list) else []
        self._update_seq_conf(self.last_logprobs)
        self._check_ctx_pressure()
        ps = self._ps_info()
        if ps:
            self.gpu_percent = float(ps.get("vram_percent") or 0.0)
            self.peak_memory_mb = round(float(ps.get("size_vram") or 0) / (1024 * 1024), 1)
        return pf + content

    def stream(self, prompt: Any, prefill: str = "",
               max_new_tokens: Optional[int] = None, on_delta=None,
               logprobs: bool = False) -> str:
        """同一 /api/chat、同一 options 的流式版本（只把 stream 改为 true）。

        返回与 __call__ 完全相同的完整文本（含 prefill 前缀）；
        on_delta(piece) 只回调新生成片段。决策/路由/签收仍由完整文本解析，不因流式改变。
        logprobs=True 时收集每个流式 chunk 自带 token logprob，写入 self.last_logprobs
        并更新 self.last_seq_conf（真实几何平均概率），供末那识事后概率自观。
        """
        if not self.loaded:
            self.load()
        t0 = time.time()
        messages = self._messages_from_prompt(prompt)
        pf = self._normalize_prefill(prefill)
        mt = int(max_new_tokens) if max_new_tokens else self.max_new_tokens
        payload = self._chat_payload(messages, max_new_tokens=mt, num_ctx=self.num_ctx,
                                     stream=True, prefill=pf, logprobs=logprobs)
        data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        req = urllib.request.Request(self.base_url + "/api/chat", data=data,
                                     headers={"Content-Type": "application/json; charset=utf-8"},
                                     method="POST")
        parts: list[str] = []
        last: Dict[str, Any] = {}
        stream_lps: list = []
        first_token_t: Optional[float] = None
        try:
            with urllib.request.urlopen(req, timeout=self.timeout_s) as resp:
                for raw_line in resp:
                    line = raw_line.decode("utf-8", errors="replace").strip()
                    if not line:
                        continue
                    try:
                        obj = json.loads(line)
                    except json.JSONDecodeError:
                        continue
                    if obj.get("error"):
                        raise RuntimeError(f"ollama_stream_error: {obj.get('error')}")
                    msg = obj.get("message") if isinstance(obj.get("message"), dict) else {}
                    piece = str(msg.get("content") or "")
                    if piece:
                        if first_token_t is None:
                            first_token_t = time.time() - t0
                        parts.append(piece)
                        if on_delta is not None:
                            try:
                                on_delta(piece)
                            except Exception:  # noqa: BLE001
                                pass
                    if logprobs and isinstance(obj.get("logprobs"), list):
                        stream_lps.extend(obj["logprobs"])
                    if obj.get("done"):
                        last = obj
        except urllib.error.HTTPError as exc:
            body = ""
            try:
                body = exc.read().decode("utf-8", errors="replace")[:500]
            except Exception:
                pass
            self.last_error = f"ollama_http_{exc.code}: {body or exc.reason}"[:500]
            self.last_latency_s = round(time.time() - t0, 3)
            raise RuntimeError(self.last_error) from exc
        except urllib.error.URLError as exc:
            self.last_error = f"ollama_unreachable: {self.base_url} ({exc.reason})"[:500]
            self.last_latency_s = round(time.time() - t0, 3)
            raise RuntimeError(self.last_error) from exc
        except TimeoutError as exc:
            self.last_error = f"ollama_timeout: {self.base_url}/api/chat"[:500]
            self.last_latency_s = round(time.time() - t0, 3)
            raise RuntimeError(self.last_error) from exc
        self._record_stream_stats(last, t0, first_token_t, stream_lps=stream_lps)
        return pf + "".join(parts)

    def health(self) -> Dict[str, Any]:
        return {
            "kind": "ollama_lm",
            "backend": "ollama",
            "backend_library": self.backend_library,
            "loaded": self.loaded,
            "model_path": self.model,
            "model_name": self.resolved_model or self.model,
            "base_url": self.base_url,
            "base_profile": self.base_profile,
            "chat_template": self.chat_template,
            "enable_thinking": self.enable_thinking,
            "adapter_path": "",
            "adapter_sha": "",
            "num_ctx": self.num_ctx,
            "num_gpu": self.num_gpu,
            "max_new_tokens": self.max_new_tokens,
            "load_s": self.load_s,
            "warmup_s": self.warmup_s,
            "calls": self.calls,
            "total_latency_s": round(self.total_latency_s, 2),
            "avg_latency_s": round(self.total_latency_s / self.calls, 3) if self.calls else 0.0,
            "last_latency_s": self.last_latency_s,
            "last_prompt_tokens": self.last_prompt_tokens,
            "last_generated_tokens": self.last_generated_tokens,
            "last_tokens_per_s": self.last_tokens_per_s,
            "last_load_duration_s": self.last_load_duration_s,
            "last_first_token_s": self.last_first_token_s,
            "gpu_name": self.gpu_name,
            "gpu_percent": self.gpu_percent,
            "vram_resident_percent": self.gpu_percent,
            "gpu_percent_semantics": "vram_resident_ratio_not_sm_utilization",
            "ctx_limit_warnings": self.ctx_limit_warnings,
            "peak_memory_mb": self.peak_memory_mb,
            "last_error": self.last_error,
        }


__all__ = ["RealSevenBInvoker", "OllamaInvoker", "DEFAULT_MODEL_PATH", "QWEN3_MODEL_PATH",
           "DEFAULT_ADAPTER_PATH", "DEFAULT_OLLAMA_MODEL", "DEFAULT_CHAT_OLLAMA_MODEL",
           "DEFAULT_OLLAMA_URL", "adapter_compatibility_error"]