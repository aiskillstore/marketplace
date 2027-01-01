# FLUX Image Generation — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] Model weights pin an immutable Hugging Face revision SHA and run under `torch.bfloat16` + `torch.inference_mode()`.
- [ ] Request validation enforces multiples-of-16 dimensions, pixel-area ceiling, and bounded inference step/guidance limits.
- [ ] VAE slicing/tiling and per-device serialization locks are enabled to prevent concurrent CUDA allocator thrashing.

## 2. Runtime & Reliability Verification

- [ ] Two runs with identical `(prompt, width, height, steps, seed)` produce matching images under fixed checkpoint revision.
- [ ] Simulated CUDA OOM recovers cleanly via cache flush and leaves the worker healthy for the next valid request.
- [ ] Peak VRAM telemetry remains below 85% of device capacity across maximum-allowed output resolution.
