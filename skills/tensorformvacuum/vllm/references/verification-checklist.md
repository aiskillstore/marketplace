# vLLM — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] Model weights pin an exact commit `revision`, explicit `dtype`, `gpu_memory_utilization` in `[0.50, 0.95]`, and `trust_remote_code=False`.
- [ ] `enable_prefix_caching=True`, `enable_chunked_prefill=True`, `max_num_seqs`, and `max_output_tokens_cap` are explicitly configured and validated.
- [ ] Serving endpoints bind behind authenticated internal gateways with admission-time prompt-length checks against `max_model_len`.

## 2. Runtime & Reliability Verification

- [ ] Cancelling an in-flight stream invokes `await engine.abort(request_id)` cleanly so KV-cache blocks return to the pool immediately.
- [ ] Sustained load testing validates zero KV-cache preemption thrashing and tracks `ttft_ms`, `total_ms`, and `gpu_cache_usage_perc`.
- [ ] Out-of-range `max_tokens` or `gpu_memory_utilization` configurations fail closed at startup or request admission.
