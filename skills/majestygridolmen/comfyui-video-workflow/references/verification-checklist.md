# ComfyUI Video Workflow — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] Workflow is stored in canonical ComfyUI API JSON format with pinned checkpoint names, explicit integer `seed`, and deterministic sampler settings.
- [ ] Latent video decoding uses `VAEDecodeTiled` with bounded spatial and temporal tile sizes to avoid OOM spikes.
- [ ] `VHS_VideoCombine` outputs `video/h264-mp4` with `pix_fmt: yuv420p`, `crf: 18`, and sanitized relative `filename_prefix`.

## 2. Runtime & Reliability Verification

- [ ] Preflight validator confirms every `class_type` and input key exists in the target server's `/object_info` response.
- [ ] Submitting the same graph twice with identical `seed` produces consistent motion trajectories and completes under memory ceiling.
- [ ] Timeout handler invokes `/interrupt` and releases GPU memory cleanly when a stalled worker exceeds budget.
