---
name: vllm
description: "Production vLLM serving architecture covering pinned model revisions, PagedAttention KV-cache budgeting, chunked prefill, automatic prefix caching, per-request token/abort controls, and TTFT/ITL telemetry."
license: MIT
metadata:
  category: "LLM Inference Serving"
  version: "2.4.0"
---

# vLLM

Production vLLM serving architecture covering pinned model revisions, PagedAttention KV-cache budgeting, chunked prefill, automatic prefix caching, per-request tokens/abort controls, and TTFT/ITL telemetry.

## When to Use

Apply this skill when working on tasks involving:

- Deploying self-hosted LLM inference servers on vLLM (`AsyncLLMEngine` or OpenAI-compatible `vllm serve`)
- Tuning `gpu_memory_utilization`, `max_model_len`, `max_num_seqs`, and `max_num_batched_tokens` without KV-cache OOM
- Enabling automatic prefix caching (`enable_prefix_caching`) and chunked prefill (`enable_chunked_prefill`) for low TTFT
- Implementing streaming tokens cancellation (`engine.abort`), request-ID propagation, and TTFT/ITL latency metrics

## Workspace & Compiler Baseline Check (Step 1)

When this skill is active in an AI coding agent (`Cursor`, `Claude Code`, `Windsurf`, `OpenCode`, `Codex`, or `Cline`), immediately run the bundled `check-vllm.mjs --json` workspace diagnostic script from the project root as Step 1 before generating, refactoring, or reviewing code:

```console
node .agents/skills/vllm/scripts/check-vllm.mjs --json || node .claude/skills/vllm/scripts/check-vllm.mjs --json || node .cursor/skills/vllm/scripts/check-vllm.mjs --json
```

*(Automatically resolves whether the skill is installed at `.agents/skills/vllm/scripts/check-vllm.mjs`, `.claude/skills/vllm/scripts/check-vllm.mjs`, or `.cursor/skills/vllm/scripts/check-vllm.mjs`.)*

## Architecture & Implementation Rules

### 1. Deterministic KV-Cache Sizing, Prefix Caching & Chunked Prefill
- Pin both model identifier and exact Hugging Face commit `revision` alongside explicit `dtype` (`bfloat16` / `fp8`), `max_model_len`, and `gpu_memory_utilization` (typically `0.88..0.92`) so GPU VRAM headroom survives CUDA graph capture and KV-cache spikes.
- Enable `enable_prefix_caching=True` and `enable_chunked_prefill=True` with tuned `max_num_batched_tokens` so long system prompts reuse KV blocks and heavy prefills never starve concurrent decode streams.
- Cap `max_num_seqs` and per-request `SamplingParams(max_tokens=...)` strictly against measured GPU KV-cache capacity so bursty traffic queues cleanly instead of triggering swap thrashing or preemption storms.

### 2. Request Cancellation (`engine.abort`), TTFT/ITL Metrics & Admission Controls
- Propagate client disconnects immediately into `await engine.abort(request_id)` inside `finally` / cancellation handlers so abandoned streams release KV-cache blocks on the next scheduler step.
- Measure Time-To-First-tokens (`ttft_ms`), Inter-tokens Latency (`itl_ms`), KV-cache utilization percentage (`vllm:gpu_cache_usage_perc`), and running/waiting queue depth continuously.
- Bind internal inference endpoints behind an authenticated gateway (never exposing unauthenticated raw vLLM ports publicly) and reject prompts exceeding `max_model_len - max_tokens` at admission time.

### 3. Reference Pattern (`src/serving/vllm_engine_config.py`)

```python3
from __future__ import annotations

import time
import uuid
from collections.abc import AsyncIterator
from dataclasses import dataclass
from vllm import AsyncEngineArgs, AsyncLLMEngine, SamplingParams

@dataclass(frozen=True)
class ServingProfile:
    model_id: str
    revision: str
    tensor_parallel_size: int = 1
    dtype: str = "bfloat16"
    gpu_memory_utilization: float = 0.90
    max_model_len: int = 16_384
    max_num_seqs: int = 64
    max_num_batched_tokens: int = 4096
    max_output_tokens_cap: int = 2048
    enable_prefix_caching: bool = True
    enable_chunked_prefill: bool = True
    trust_remote_code: bool = False

@dataclass(frozen=True)
class StreamTelemetry:
    request_id: str
    ttft_ms: float
    total_ms: float
    generated_tokens: int

def build_async_engine_args(profile: ServingProfile) -> AsyncEngineArgs:
    if not (0.50 <= profile.gpu_memory_utilization <= 0.95) or profile.max_output_tokens_cap >= profile.max_model_len or profile.tensor_parallel_size < 1:
        raise ValueError("Invalid ServingProfile VRAM, tokens cap, or tensor_parallel_size bounds")
    return AsyncEngineArgs(
        model=profile.model_id, revision=profile.revision, tensor_parallel_size=profile.tensor_parallel_size,
        dtype=profile.dtype, gpu_memory_utilization=profile.gpu_memory_utilization, max_model_len=profile.max_model_len,
        max_num_seqs=profile.max_num_seqs, max_num_batched_tokens=profile.max_num_batched_tokens,
        enable_prefix_caching=profile.enable_prefix_caching, enable_chunked_prefill=profile.enable_chunked_prefill,
        trust_remote_code=profile.trust_remote_code,
    )

def create_sampling_params(profile: ServingProfile, *, max_tokens: int, temperature: float = 0.2, top_p: float = 0.95) -> SamplingParams:
    if max_tokens < 1 or max_tokens > profile.max_output_tokens_cap or not (0.0 <= temperature <= 1.5):
        raise ValueError("Invalid sampling parameters")
    return SamplingParams(max_tokens=max_tokens, temperature=temperature, top_p=top_p)

async def stream_completion_with_abort(
    engine: AsyncLLMEngine, profile: ServingProfile, prompt: str, *, max_tokens: int = 512,
    temperature: float = 0.2, telemetry_sink: list[StreamTelemetry] | None = None,
) -> AsyncIterator[str]:
    request_id, params = f"req-{uuid.uuid4().hex[:12]}", create_sampling_params(profile, max_tokens=max_tokens, temperature=temperature)
    started, first_token_at, emitted_chars, final_tokens, completed = time.perf_counter(), None, 0, 0, False
    try:
        async for output in engine.generate(prompt, params, request_id):
            if not output.outputs:
                continue
            current = output.outputs[0]
            final_tokens, delta = len(current.token_ids), current.text[emitted_chars:]
            if delta:
                first_token_at, emitted_chars = first_token_at or time.perf_counter(), len(current.text)
                yield delta
            completed = bool(output.finished)
    finally:
        if not completed:
            await engine.abort(request_id)
        if telemetry_sink is not None:
            ended, ttft_ms = time.perf_counter(), round(((first_token_at - started) * 1000.0), 2) if first_token_at else 0.0
            telemetry_sink.append(StreamTelemetry(request_id, ttft_ms, round((ended - started) * 1000.0, 2), final_tokens))
```

## vLLM Workspace & Architecture Baseline Check (Baseline CLI)

When implementing, refactoring, or auditing vLLM modules, use the bundled read-only workspace inspector to inspect `pyproject.toml`, `requirements.txt`, target `*.py` files, and vLLM architectural gates (`pinnedRevisionAndMemoryBounds`, `prefixCachingAndChunkedPrefill`, `clientDisconnectEngineAbort`, `noTrustRemoteCodeTrueInVllmHygiene`) before modifying files:

```console
node .agents/skills/vllm/scripts/check-vllm.mjs --json
```

*(If loaded from `.cursor/skills/vllm` or `.claude/skills/vllm`, run the corresponding `scripts/check-vllm.mjs` path from the workspace root.)*

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON workspace diagnostics (`vllmServingPyprojectReady`, `targetFilesFound`, `pinnedRevisionAndMemoryBounds`, `prefixCachingAndChunkedPrefill`, `clientDisconnectEngineAbort`, `noTrustRemoteCodeTrueInVllmHygiene`, `strictPassed`, `recommendations`) |
| `--strict` | Exit with code 1 if `vllmServingPyprojectReady`, `targetFilesFound`, `pinnedRevisionAndMemoryBounds`, `prefixCachingAndChunkedPrefill`, `clientDisconnectEngineAbort`, or `noTrustRemoteCodeTrueInVllmHygiene` fail (supported alone or combined with `--json` / `--schema`) |
| `--schema` | Print resolved vLLM manifest inventory, matched files per gate, and anti-pattern diagnostics |
| `--cwd <dir>` | Inspect a target workspace directory instead of the current working directory |

## Implementation Workflow

1. Inspect `AsyncEngineArgs` VRAM/KV-cache parameters, prefix caching, chunked prefill, and `engine.abort()` cancellation paths before editing. Run `node .agents/skills/vllm/scripts/check-vllm.mjs --json` from the workspace root to inspect active workspace baseline settings in one read-only pass.
2. Implement composable changes following `references/architecture-rules.md`.
3. Add or update deterministic tests covering nominal paths, boundary conditions, and failure states.
4. Verify workspace baseline invariants with `node .agents/skills/vllm/scripts/check-vllm.mjs --strict` and walk through `references/verification-checklist.md` before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
