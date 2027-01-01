# AI Video Gen Kit — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] Every `ShotSpec` enforces `width % 16 == 0`, `height % 16 == 0`, `4k + 1` latent frame count, and deterministic SHA-256 seed derivation.
- [ ] Diffusion backends execute inside `torch.inference_mode()` with per-shot intermediate cleanup between sequential renders.
- [ ] FFmpeg concat assembly passes explicit argument arrays (`shell=False`), `yuv420p` encoding, `+faststart`, and atomic `os.replace()` promotion.

## 2. Runtime & Reliability Verification

- [ ] Re-rendering a single shot with identical `project_seed` and `shot_id` produces the exact derived integer seed and matching frame count.
- [ ] A 3-shot storyboard completes back-to-back without monotonic VRAM growth or orphaned `.tmp.mp4` files on failure.
- [ ] `ffprobe` verifies continuous timestamps, `yuv420p` pixel format, and valid moov atom placement on the assembled MP4.
