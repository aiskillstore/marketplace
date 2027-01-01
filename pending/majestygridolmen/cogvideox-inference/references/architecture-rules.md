# CogVideoX Inference — Detailed Architecture Guide (Python / Diffusers CogVideoXPipeline, 3D-VAE Slicing & CPU Offload)

## 1. 3D-VAE Temporal Geometry, bfloat16 Precision & DPM Scheduler Setup

- Validate `num_frames` satisfies `(num_frames - 1) % 4 == 0` (typically `49` frames for 6-second clips at `8 fps`) and match native resolution (`720x480` for CogVideoX-5B) before entering the denoising loop.
- Load `CogVideoX-5b` weights in `torch.bfloat16` on Ampere+ GPUs (`fp16` only on `CogVideoX-2b` or non-bf16 hardware) and attach `CogVideoXDPMScheduler.from_config(pipe.scheduler.config, timestep_spacing='trailing')` for sharper temporal convergence.
- Enable `use_dynamic_cfg=True` with `guidance_scale` around `6.0` and `num_inference_steps=50` while supplying an explicit `torch.Generator` seed for reproducible multi-shot iteration.
- CogVideoX benefits from dense, descriptive single-paragraph prompts (50-120 words detailing subject, camera motion, lighting, and environment) rather than comma-separated keyword lists.
- Cache loaded T5 text encoder and transformer weights in a warm worker process rather than re-reading 20+ GB checkpoints per request.

## 2. VRAM-Bounded 3D-VAE Tiling & Fail-Closed Artifact Persistence

- Call `pipe.enable_model_cpu_offload()`, `pipe.vae.enable_slicing()`, and `pipe.vae.enable_tiling()` during pipeline initialization so 3D-VAE decoding stays bounded on single 24 GB GPUs.
- Wrap inference inside `with torch.inference_mode():` and clear intermediate CUDA allocations (`torch.cuda.empty_cache()`) inside a `finally` block so failed jobs never poison subsequent queue items.
- Export decoded frames to a temporary `.tmp.mp4` via `export_to_video(..., fps=8)` and promote with `os.replace()` so downstream consumers never observe partial renders.
- Use `enable_sequential_cpu_offload()` only as a fallback for <=12 GB GPUs because layer-wise offload trades ~2-3x latency for minimal VRAM footprint.
- Pin Hugging Face model revision SHAs (`revision=...`) in production services to guarantee identical tokenizer and scheduler behavior across deployments.
