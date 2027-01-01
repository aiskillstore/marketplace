# CogVideoX Inference — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] `num_frames` strictly validates `(num_frames - 1) % 4 == 0` and spatial dimensions validate multiples of 16.
- [ ] Pipeline configures `CogVideoXDPMScheduler(..., timestep_spacing='trailing')`, `enable_model_cpu_offload()`, `vae.enable_slicing()`, and `vae.enable_tiling()`.
- [ ] Inference executes under `torch.inference_mode()` with a seeded `torch.Generator` and atomic `os.replace` MP4 write.

## 2. Runtime & Reliability Verification

- [ ] Invalid frame count (e.g. `num_frames=50`) fails fast with `ValueError` before GPU execution begins.
- [ ] Repeated runs with identical prompt and `seed` produce reproducible 49-frame clips without monotonic VRAM growth.
- [ ] Simulated write failure cleans up `.tmp.mp4` and invokes `torch.cuda.empty_cache()` in `finally`.
