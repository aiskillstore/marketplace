# ControlNet Pose Video — Detailed Architecture Guide (Python / One-Euro Temporal Pose Smoothing & ControlNet Guidance Scheduling)

## 1. Adaptive One-Euro Keypoint Filtering & Occlusion Bridging

- Filter raw per-frame 2D OpenPose/DWPose coordinates through an adaptive One-Euro low-pass filter (`min_cutoff`, `beta`, `d_cutoff`) so stationary joints stop jittering while fast dance or martial-arts gestures remain lag-free.
- Gate raw detections on confidence thresholds (`confidence >= 0.35`) and linearly bridge short dropouts (<= 6 frames) rather than letting missing joints snap suddenly to `(0, 0)`.
- Normalize keypoint aspect ratios and render clean black-background stick skeletons at the exact diffusion target resolution (`width x height`) so ControlNet spatial feature maps align pixel-for-pixel.
- Prefer DWPose over legacy OpenPose when hands and facial orientation matter because whole-body keypoints stabilize finger geometry during medium shots.
- Clamp interpolated bone lengths against the subject's median torso scale so noisy outlier frames cannot stretch arms to impossible proportions.

## 2. Scheduled ControlNet Conditioning & Frame-Count Parity

- Apply moderate `controlnet_conditioning_scale` (`0.65`-`0.85`) and release pose lock early (`control_guidance_start=0.0`, `control_guidance_end=0.82`) so late denoising steps refine clothing folds, lighting, and hair naturally.
- Assert strict length parity between pose conditioning frames and `num_frames` before invoking the pipeline; off-by-one conditioning lists silently misalign choreography or crash batch concatenation.
- Pair pose conditioning with a fixed subject reference (IP-Adapter or consistent LoRA seed) because pose skeletons constrain geometry only and do not preserve facial identity or wardrobe.
- When transitioning between fast cuts, reset the One-Euro filter state on cut boundaries so the previous shot's skeleton never bleeds across the new framing.
- Save rendered debug overlay videos (skeleton blended at 35% opacity over source footage) to inspect alignment before spending GPU budget on full denoising.
