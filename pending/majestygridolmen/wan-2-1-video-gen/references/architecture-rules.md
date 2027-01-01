# Wan 2.1 Video Gen — Detailed Architecture Guide (Python / Diffusers WanPipeline, FP32 AutoencoderKLWan & Flow-Shift Scheduling)

## 1. Mixed-Precision FP32 VAE Fidelity & Resolution-Matched Flow Shift

- Load `AutoencoderKLWan` explicitly in `torch.float32` while running the DiT backbone and UMT5 encoder in `torch.bfloat16`; FP16/BF16 VAE decoding introduces green/magenta temporal color drift on Wan2.1 latents.
- Configure `UniPCMultistepScheduler` with `prediction_type='flow_prediction'` and resolution-appropriate `flow_shift` (`3.0` for 480p `832x480`, `5.0` for 720p `1280x720`) so early denoising timesteps establish coherent global motion.
- Validate `num_frames` satisfies `(num_frames - 1) % 4 == 0` (canonical `81` frames = 5 seconds at `16 fps`) and dimensions are divisible by 16 before allocating latent tensors.
- Supply a clean, consistent negative prompt targeting temporal artifacts (`overexposed, static, blurred details, jitter, worst quality, low quality`) with `guidance_scale=5.0` to stabilize high-frequency textures.
- For 14B models on single 24 GB GPUs, pair `enable_model_cpu_offload()` with group offloading or FP8 quantized transformer layers rather than shrinking `flow_shift`.

## 2. Deterministic Seeding, Memory Lifecycle & 16 FPS Atomic Export

- Use a deterministic CPU `torch.Generator().manual_seed(seed)` and `torch.inference_mode()` so multi-worker render fleets reproduce exact motion takes across retries.
- Guard every pipeline invocation with `try / finally` temporary-file cleanup and `torch.cuda.empty_cache()` so OOM exceptions never leak zombie allocations into the worker pool.
- Export Wan2.1 frame sequences at native `16 fps` via `export_to_video` into a `.tmp.mp4` staging artifact before atomic `os.replace()` promotion.
- Keep prompts focused on physically plausible single-shot motion within 5 seconds; split multi-scene narratives into separate Wan2.1 shots stitched in post.
- Record `model_id`, `flow_shift`, `seed`, `guidance_scale`, and `num_frames` in a sibling JSON sidecar for full shot-level auditability.
