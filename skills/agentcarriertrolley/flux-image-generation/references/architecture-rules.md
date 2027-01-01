# FLUX Image Generation — Detailed Architecture Guide (Python / PyTorch / Diffusers FLUX GPU Pipeline)

## 1. Deterministic Seeded Inference, Precision Pinning & Dimension Bounds

- Load FLUX weights at an immutable commit revision (`revision=...`) in `torch.bfloat16` (avoiding `float16` overflow in DiT attention blocks) and wrap every forward pass in `torch.inference_mode()`.
- Validate output width and height as exact multiples of 16 within a strict pixel ceiling (e.g., `width * height <= 2_097_152`) and cap `num_inference_steps` / `guidance_scale` per model variant (`schnell` vs `dev`).
- Construct an explicit per-request `torch.Generator(device=...).manual_seed(seed)` rather than mutating global RNG state so outputs remain reproducible and isolated across jobs.
- Distinguish guidance-distilled FLUX checkpoints (`guidance_scale=0.0`, 4 steps for Schnell) from classifier-free/embedded-guidance checkpoints (20-35 steps for Dev) via explicit variant presets.
- Sanitize prompt token lengths against both CLIP-L (77 tokens) and T5-XXL (`max_sequence_length <= 512`) limits before tokenization to prevent silent truncation.

## 2. GPU VRAM Hygiene, VAE Tiling & OOM-Resilient Queue Isolation

- Enable `pipe.vae.enable_slicing()` and `pipe.vae.enable_tiling()` (plus `enable_model_cpu_offload()` on 16-24 GB GPUs) so high-resolution decodes never spike past VRAM capacity.
- Serialize GPU inference behind a bounded worker semaphore (`max_concurrent_jobs = 1` per device) and avoid calling `torch.cuda.empty_cache()` on the happy path where it stalls allocator reuse.
- Catch `torch.cuda.OutOfMemoryError` explicitly, release tensor references, invoke `gc.collect()` + `torch.cuda.empty_cache()`, and fail the oversized job cleanly without poisoning subsequent requests.
- Warm up the pipeline once during worker startup with a minimal 256x256 1-step dummy pass so CUDA kernel compilation finishes before readiness probes admit traffic.
- Log peak allocated VRAM (`torch.cuda.max_memory_allocated()`), wall-clock denoise latency, model revision, and seed per generation for reproducible debugging.
