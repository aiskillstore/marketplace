# Wan 2.1 Video Gen — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] `AutoencoderKLWan` loads strictly in `torch.float32` while the main transformer uses `torch.bfloat16`.
- [ ] `UniPCMultistepScheduler` sets `prediction_type='flow_prediction'` with `flow_shift=3.0` (480p) or `5.0` (720p).
- [ ] Job validator rejects non-`4n + 1` frame counts and non-multiple-of-16 dimensions prior to GPU inference.

## 2. Runtime & Reliability Verification

- [ ] Generated 81-frame clip plays smoothly at 16 fps with zero green/magenta VAE color drift.
- [ ] Identical `seed` and prompt inputs yield reproducible frame sequences across worker restarts.
- [ ] Exception during export removes `.tmp.mp4` and leaves zero stale CUDA cache allocations.
