# vLLM — Detailed Architecture Guide (Python / vLLM (`AsyncLLMEngine`, PagedAttention & Continuous Batching))

## 1. Deterministic KV-Cache Sizing, Prefix Caching & Chunked Prefill

- Pin both model identifier and exact Hugging Face commit `revision` alongside explicit `dtype` (`bfloat16` / `fp8`), `max_model_len`, and `gpu_memory_utilization` (typically `0.88..0.92`) so GPU VRAM headroom survives CUDA graph capture and KV-cache spikes.
- Enable `enable_prefix_caching=True` and `enable_chunked_prefill=True` with tuned `max_num_batched_tokens` so long system prompts reuse KV blocks and heavy prefills never starve concurrent decode streams.
- Cap `max_num_seqs` and per-request `SamplingParams(max_tokens=...)` strictly against measured GPU KV-cache capacity so bursty traffic queues cleanly instead of triggering swap thrashing or preemption storms.
- Keep `trust_remote_code=False` by default unless a specific architecture revision has been security-audited and hash-pinned inside an isolated serving image.
- Configure explicit tensor parallelism (`tensor_parallel_size`) matching NVLink topology and verify CUDA graph warmup completes before marking Kubernetes readiness probes healthy.

## 2. Request Cancellation (`engine.abort`), TTFT/ITL Metrics & Admission Controls

- Propagate client disconnects immediately into `await engine.abort(request_id)` inside `finally` / cancellation handlers so abandoned streams release KV-cache blocks on the next scheduler step.
- Measure Time-To-First-Token (`ttft_ms`), Inter-Token Latency (`itl_ms`), KV-cache utilization percentage (`vllm:gpu_cache_usage_perc`), and running/waiting queue depth continuously.
- Bind internal inference endpoints behind an authenticated gateway (never exposing unauthenticated raw vLLM ports publicly) and reject prompts exceeding `max_model_len - max_tokens` at admission time.
- Use guided decoding (`guided_json` / structured output backends) only with pre-compiled bounded schemas and monitor schema-compilation CPU overhead under cold starts.
- Benchmark throughput and tail latency across realistic prompt-length distributions (`vllm bench serve`) before raising `max_num_seqs` in production.
