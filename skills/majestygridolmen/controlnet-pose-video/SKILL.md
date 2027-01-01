---
name: controlnet-pose-video
description: "Production pose-conditioned video diffusion preprocessing covering adaptive One-Euro low-pass keypoint filtering, confidence-gated occlusion interpolation, and scheduled ControlNet conditioning weights."
license: MIT
metadata:
  category: "Diffusion Video Models"
  version: "2.4.0"
---

# ControlNet Pose Video

Production pose-conditioned video diffusion preprocessing covering adaptive One-Euro low-pass keypoint filtering, confidence-gated occlusion interpolation, and scheduled ControlNet conditioning weights.

## Workspace & Compiler Baseline Check (Step 1)

When this skill is active in an AI coding agent (`Cursor`, `Claude Code`, `Windsurf`, `OpenCode`, `Codex`, or `Cline`), run the bundled `check-controlnet-pose-video.mjs --json` workspace diagnostic script from the project root as Step 1 before generating, refactoring, or reviewing code:

```console
node .agents/skills/controlnet-pose-video/scripts/check-controlnet-pose-video.mjs --json || node "$HOME/.agents/skills/controlnet-pose-video/scripts/check-controlnet-pose-video.mjs" --json || node "%USERPROFILE%/.agents/skills/controlnet-pose-video/scripts/check-controlnet-pose-video.mjs" --json || node .claude/skills/controlnet-pose-video/scripts/check-controlnet-pose-video.mjs --json || node .cursor/skills/controlnet-pose-video/scripts/check-controlnet-pose-video.mjs --json
```

*(Resolves both project-local installs at `.agents/skills/controlnet-pose-video/scripts/check-controlnet-pose-video.mjs`, `.claude/skills/controlnet-pose-video/scripts/check-controlnet-pose-video.mjs`, `.cursor/skills/controlnet-pose-video/scripts/check-controlnet-pose-video.mjs` and global `-g` installs at `~/.agents/skills/controlnet-pose-video/`.)*

## When to Use

Apply this skill when working on tasks involving:

- Driving consistent character choreography in video diffusion models using OpenPose or DWPose skeleton sequences
- Eliminating high-frequency limb jitter and hand flicker from raw frame-by-frame pose estimators
- Bridging brief pose-detector dropouts (occluded wrists/ankles) with bounded confidence-weighted interpolation
- Tuning `controlnet_conditioning_scale`, `control_guidance_start`, and `control_guidance_end` to avoid stiff renders

## Architecture & Implementation Rules

### 1. Adaptive One-Euro Keypoint Filtering & Occlusion Bridging
- Filter raw per-frame 2D OpenPose/DWPose coordinates through an adaptive One-Euro low-pass filter (`min_cutoff`, `beta`, `d_cutoff`) so stationary joints stop jittering while fast dance or martial-arts gestures remain lag-free.
- Gate raw detections on confidence thresholds (`confidence >= 0.35`) and linearly bridge short dropouts (<= 6 frames) rather than letting missing joints snap suddenly to `(0, 0)`.
- Normalize keypoint aspect ratios and render clean black-background stick skeletons at the exact diffusion target resolution (`width x height`) so ControlNet spatial feature maps align pixel-for-pixel.

### 2. Scheduled ControlNet Conditioning & Frame-Count Parity
- Apply moderate `controlnet_conditioning_scale` (`0.65`-`0.85`) and release pose lock early (`control_guidance_start=0.0`, `control_guidance_end=0.82`) so late denoising steps refine clothing folds, lighting, and hair naturally.
- Assert strict length parity between pose conditioning frames and `num_frames` before invoking the pipeline; off-by-one conditioning lists silently misalign choreography or crash batch concatenation.
- Pair pose conditioning with a fixed subject reference (IP-Adapter or consistent LoRA seed) because pose skeletons constrain geometry only and do not preserve facial identity or wardrobe.

### 3. Reference Pattern (`src/diffusion/pose_video_conditioner.py`)

```python3
from __future__ import annotations

from dataclasses import dataclass
import math


@dataclass(frozen=True)
class Keypoint2D:
    x: float
    y: float
    confidence: float


@dataclass(frozen=True)
class PoseControlSchedule:
    controlnet_conditioning_scale: float = 0.78
    control_guidance_start: float = 0.0
    control_guidance_end: float = 0.82


class OneEuroFilter:
    # Adaptive low-pass filter minimizing slow-motion jitter without high-speed lag.
    def __init__(self, fps: float, min_cutoff: float = 1.2, beta: float = 0.015, d_cutoff: float = 1.0) -> None:
        self.dt = 1.0 / max(1.0, fps)
        self.min_cutoff, self.beta, self.d_cutoff = min_cutoff, beta, d_cutoff
        self._x_prev: float | None = None
        self._dx_prev: float = 0.0

    def _alpha(self, cutoff: float) -> float:
        tau = 1.0 / (2.0 * math.pi * max(1e-4, cutoff))
        return 1.0 / (1.0 + tau / self.dt)

    def update(self, value: float) -> float:
        if self._x_prev is None:
            self._x_prev = value
            return value
        dx = (value - self._x_prev) / self.dt
        a_d = self._alpha(self.d_cutoff)
        dx_hat = a_d * dx + (1.0 - a_d) * self._dx_prev
        a_x = self._alpha(self.min_cutoff + self.beta * abs(dx_hat))
        x_hat = a_x * value + (1.0 - a_x) * self._x_prev
        self._x_prev, self._dx_prev = x_hat, dx_hat
        return x_hat


def smooth_pose_sequence(
    frames: list[list[Keypoint2D]], fps: float, min_confidence: float = 0.35
) -> list[list[Keypoint2D]]:
    if not frames:
        raise ValueError("Pose sequence must contain at least one frame")
    joint_count = len(frames[0])
    filters = [(OneEuroFilter(fps), OneEuroFilter(fps)) for _ in range(joint_count)]
    last_valid: list[Keypoint2D | None] = [None] * joint_count
    smoothed: list[list[Keypoint2D]] = []
    for frame in frames:
        if len(frame) != joint_count:
            raise ValueError(f"Expected {joint_count} keypoints per frame, got {len(frame)}")
        out_joints: list[Keypoint2D] = []
        for idx, kp in enumerate(frame):
            if kp.confidence >= min_confidence:
                fx, fy = filters[idx]
                clean = Keypoint2D(fx.update(kp.x), fy.update(kp.y), kp.confidence)
                last_valid[idx] = clean
                out_joints.append(clean)
            elif (prev := last_valid[idx]) is not None:
                out_joints.append(Keypoint2D(prev.x, prev.y, 0.0))
            else:
                out_joints.append(Keypoint2D(0.0, 0.0, 0.0))
        smoothed.append(out_joints)
    return smoothed
```

## ControlNet Pose Video Workspace & Architecture Baseline Check (Baseline CLI)

When implementing, refactoring, or auditing ControlNet Pose Video modules, use the bundled read-only workspace inspector to inspect `pyproject.toml`, `requirements.txt`, target `*.py` files, and ControlNet Pose Video architectural gates (`adaptiveOneEuroKeypointFilter`, `boundedConditioningScaleAndGuidanceEnd`, `confidenceGatingAndOcclusionHold`, `noOverdrivenControlNetScaleAboveOneHygiene`) before modifying files:

```console
node .agents/skills/controlnet-pose-video/scripts/check-controlnet-pose-video.mjs --json
```

*(If loaded from `.cursor/skills/controlnet-pose-video` or `.claude/skills/controlnet-pose-video`, run the corresponding `scripts/check-controlnet-pose-video.mjs` path from the workspace root.)*

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON workspace diagnostics (`poseConditionerPyprojectReady`, `targetFilesFound`, `adaptiveOneEuroKeypointFilter`, `boundedConditioningScaleAndGuidanceEnd`, `confidenceGatingAndOcclusionHold`, `noOverdrivenControlNetScaleAboveOneHygiene`, `strictPassed`, `recommendations`) |
| `--strict` | Exit with code 1 if `poseConditionerPyprojectReady`, `targetFilesFound`, `adaptiveOneEuroKeypointFilter`, `boundedConditioningScaleAndGuidanceEnd`, `confidenceGatingAndOcclusionHold`, or `noOverdrivenControlNetScaleAboveOneHygiene` fail (supported alone or combined with `--json` / `--schema`) |
| `--schema` | Print resolved ControlNet Pose Video manifest inventory, matched files per gate, and anti-pattern diagnostics |
| `--cwd <dir>` | Inspect a target workspace directory instead of the current working directory |

## Implementation Workflow

1. Inspect raw pose keypoint confidence distributions, frame rate, and target diffusion resolution before tuning One-Euro cutoff parameters. Run `node .agents/skills/controlnet-pose-video/scripts/check-controlnet-pose-video.mjs --json` from the workspace root to inspect active workspace baseline settings in one read-only pass.
2. Implement composable changes following `references/architecture-rules.md`.
3. Add or update deterministic tests covering nominal paths, boundary conditions, and failure states.
4. Verify workspace baseline invariants with `node .agents/skills/controlnet-pose-video/scripts/check-controlnet-pose-video.mjs --strict` and walk through `references/verification-checklist.md` before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
