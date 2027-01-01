# ControlNet Pose Video — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] Raw pose sequences pass through `OneEuroFilter` with confidence gating (`min_confidence >= 0.35`) to eliminate zero-snap limb glitches.
- [ ] ControlNet schedule caps `controlnet_conditioning_scale` (`0.65`-`0.85`) and releases conditioning via `control_guidance_end <= 0.85`.
- [ ] Pose frame sequence validates identical joint count per frame and exact frame-count parity with the video diffusion pipeline.

## 2. Runtime & Reliability Verification

- [ ] Filtered pose sequence reduces stationary wrist jitter variance by >70% while tracking rapid gestures within 1-2 frames.
- [ ] Mismatched joint arrays or empty pose sequences fail immediately with `ValueError` prior to GPU allocation.
- [ ] Debug overlay video confirms skeleton joints align cleanly over subject limbs across the entire clip duration.
