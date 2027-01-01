# AnimateDiff Pipelines — Detailed Architecture Guide (Python / Diffusers AnimateDiffPipeline, MotionAdapter & FreeInit Temporal Consistency)

## 1. Linear-Beta DDIM Scheduling & MotionAdapter Compatibility

- Configure `DDIMScheduler.from_pretrained(..., subfolder='scheduler', clip_sample=False, timestep_spacing='linspace', beta_schedule='linear', steps_offset=1)`; leaving default `scaled_linear` or `clip_sample=True` degrades AnimateDiff temporal continuity.
- Match `MotionAdapter` architecture strictly to the base checkpoint family (SD 1.5 motion modules with SD 1.5 UNet checkpoints; SDXL motion modules with SDXL checkpoints) and verify 512x512 / 512x768 native resolutions.
- Use `num_frames=16` as the core native window of standard MotionAdapters, or configure overlapping sliding context windows (stride `4`, context `16`, closed-loop wrap) for longer sequences without temporal amnesia.
- Apply camera-motion LoRAs (pan, zoom, tilt) via `load_lora_weights` with conservative `adapter_weights` (`0.65`-`0.85`) so camera trajectories remain smooth without overriding subject geometry.
- Disable FreeInit (`disable_free_init()`) after high-fidelity hero passes if throughput matters, since `num_iters=3` triples denoising compute time.

## 2. FreeInit Temporal Refinement, VRAM Slicing & Clean Export

- Enable `pipe.enable_free_init(num_iters=3, method='butterworth', order=4, spatial_stop_frequency=0.25, temporal_stop_frequency=0.25)` on complex camera moves to align low-frequency latent motion across frames.
- Pair `pipe.enable_vae_slicing()` with `pipe.enable_model_cpu_offload()` and `torch.inference_mode()` so 16-to-32 frame batches run reliably on 12-16 GB consumer GPUs.
- Stage rendered clips through `export_to_gif` or `export_to_video` into a temporary file and atomically commit via `os.replace()` with CUDA cache cleanup in `finally`.
- Keep `guidance_scale` in the `7.0`-`8.0` band for SD 1.5 AnimateDiff checkpoints; values above `10.0` introduce high-frequency color burn that amplifies inter-frame flicker.
- Verify closed-loop animations by computing pixel L1 delta between the final frame and frame 0 when seamless looping is required.
