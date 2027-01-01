# AnimateDiff Pipelines — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] `DDIMScheduler` explicitly pins `beta_schedule='linear'`, `clip_sample=False`, `timestep_spacing='linspace'`, and `steps_offset=1`.
- [ ] Pipeline enables `enable_vae_slicing()` and `enable_model_cpu_offload()`, and toggles `enable_free_init` cleanly per spec.
- [ ] Frame count and multiple-of-8 spatial dimensions validate prior to denoising, with atomic `.tmp.mp4` promotion.

## 2. Runtime & Reliability Verification

- [ ] 16-frame render completes without temporal color-shift or background flicker at `guidance_scale=7.5`.
- [ ] Toggling `use_free_init=False` after a FreeInit run calls `disable_free_init()` and restores baseline step latency.
- [ ] Worker cleans up temp files and releases CUDA cache reliably after both normal completion and forced errors.
