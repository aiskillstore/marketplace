---
name: animatediff-pipelines
description: "Production AnimateDiff video generation pipelines combining SD1.5/SDXL base checkpoints with `MotionAdapter` modules, linear-beta `DDIMScheduler` configuration, FreeInit temporal refinement, and sliding context windows."
license: MIT
metadata:
  category: "Diffusion Video Models"
  version: "2.4.0"
---

# AnimateDiff Pipelines

Production AnimateDiff video generation pipelines combining SD1.5/SDXL base checkpoints with `MotionAdapter` modules, linear-beta `DDIMScheduler` configuration, FreeInit temporal refinement, and sliding context windows.

## Workspace & Compiler Baseline Check (Step 1)

When this skill is active in an AI coding agent (`Cursor`, `Claude Code`, `Windsurf`, `OpenCode`, `Codex`, or `Cline`), run the bundled `check-animatediff-pipelines.mjs --json` workspace diagnostic script from the project root as Step 1 before generating, refactoring, or reviewing code:

```console
node .agents/skills/animatediff-pipelines/scripts/check-animatediff-pipelines.mjs --json || node "$HOME/.agents/skills/animatediff-pipelines/scripts/check-animatediff-pipelines.mjs" --json || node "%USERPROFILE%/.agents/skills/animatediff-pipelines/scripts/check-animatediff-pipelines.mjs" --json || node .claude/skills/animatediff-pipelines/scripts/check-animatediff-pipelines.mjs --json || node .cursor/skills/animatediff-pipelines/scripts/check-animatediff-pipelines.mjs --json
```

*(Resolves both project-local installs at `.agents/skills/animatediff-pipelines/scripts/check-animatediff-pipelines.mjs`, `.claude/skills/animatediff-pipelines/scripts/check-animatediff-pipelines.mjs`, `.cursor/skills/animatediff-pipelines/scripts/check-animatediff-pipelines.mjs` and global `-g` installs at `~/.agents/skills/animatediff-pipelines/`.)*

## When to Use

Apply this skill when working on tasks involving:

- Wiring Hugging Face `AnimateDiffPipeline` with `MotionAdapter` v1.5.2/v3 or MotionLoRA camera adapters
- Eliminating temporal shimmer and background collapse via `DDIMScheduler(beta_schedule='linear', clip_sample=False)`
- Boosting motion coherence across 16-to-32 frame clips using `enable_free_init` spatio-temporal frequency filtering
- Building seamless looping animations with deterministic seeds, `enable_vae_slicing()`, and atomic GIF/MP4 export

## Architecture & Implementation Rules

### 1. Linear-Beta DDIM Scheduling & MotionAdapter Compatibility
- Configure `DDIMScheduler.from_pretrained(..., subfolder='scheduler', clip_sample=False, timestep_spacing='linspace', beta_schedule='linear', steps_offset=1)`; leaving default `scaled_linear` or `clip_sample=True` degrades AnimateDiff temporal continuity.
- Match `MotionAdapter` architecture strictly to the base checkpoint family (SD 1.5 motion modules with SD 1.5 UNet checkpoints; SDXL motion modules with SDXL checkpoints) and verify 512x512 / 512x768 native resolutions.
- Use `num_frames=16` as the core native window of standard MotionAdapters, or configure overlapping sliding context windows (stride `4`, context `16`, closed-loop wrap) for longer sequences without temporal amnesia.

### 2. FreeInit Temporal Refinement, VRAM Slicing & Clean Export
- Enable `pipe.enable_free_init(num_iters=3, method='butterworth', order=4, spatial_stop_frequency=0.25, temporal_stop_frequency=0.25)` on complex camera moves to align low-frequency latent motion across frames.
- Pair `pipe.enable_vae_slicing()` with `pipe.enable_model_cpu_offload()` and `torch.inference_mode()` so 16-to-32 frame batches run reliably on 12-16 GB consumer GPUs.
- Stage rendered clips through `export_to_gif` or `export_to_video` into a temporary file and atomically commit via `os.replace()` with CUDA cache cleanup in `finally`.

### 3. Reference Pattern (`src/diffusion/animatediff_runner.py`)

```python3
from __future__ import annotations

from dataclasses import dataclass
import os
from pathlib import Path
import torch
from diffusers import AnimateDiffPipeline, DDIMScheduler, MotionAdapter
from diffusers.utils import export_to_video


@dataclass(frozen=True)
class AnimateDiffSpec:
    prompt: str
    negative_prompt: str
    output_path: Path
    seed: int
    width: int = 512
    height: int = 768
    num_frames: int = 16
    num_inference_steps: int = 28
    guidance_scale: float = 7.5
    use_free_init: bool = True


def build_animatediff_pipeline(base_model_id: str, adapter_id: str) -> AnimateDiffPipeline:
    adapter = MotionAdapter.from_pretrained(adapter_id, torch_dtype=torch.float16)
    pipe = AnimateDiffPipeline.from_pretrained(base_model_id, motion_adapter=adapter, torch_dtype=torch.float16)
    pipe.scheduler = DDIMScheduler.from_pretrained(
        base_model_id, subfolder="scheduler", clip_sample=False,
        timestep_spacing="linspace", beta_schedule="linear", steps_offset=1,
    )
    pipe.enable_vae_slicing()
    pipe.enable_model_cpu_offload()
    return pipe


def render_animatediff_clip(pipe: AnimateDiffPipeline, spec: AnimateDiffSpec) -> Path:
    if not (8 <= spec.num_frames <= 32):
        raise ValueError(f"AnimateDiff num_frames must be 8..32 per context pass, got {spec.num_frames}")
    if spec.width % 8 != 0 or spec.height % 8 != 0:
        raise ValueError("Width and height must be multiples of 8")

    if spec.use_free_init:
        pipe.enable_free_init(num_iters=3, method="butterworth", order=4, spatial_stop_frequency=0.25, temporal_stop_frequency=0.25)
    else:
        pipe.disable_free_init()

    generator = torch.Generator(device="cpu").manual_seed(spec.seed)
    tmp_path = spec.output_path.with_suffix(".tmp.mp4")
    try:
        with torch.inference_mode():
            frames = pipe(
                prompt=spec.prompt, negative_prompt=spec.negative_prompt,
                width=spec.width, height=spec.height, num_frames=spec.num_frames,
                num_inference_steps=spec.num_inference_steps, guidance_scale=spec.guidance_scale,
                generator=generator,
            ).frames[0]
        spec.output_path.parent.mkdir(parents=True, exist_ok=True)
        export_to_video(frames, str(tmp_path), fps=8)
        os.replace(tmp_path, spec.output_path)
        return spec.output_path
    finally:
        if tmp_path.exists():
            tmp_path.unlink()
        if torch.cuda.is_available():
            torch.cuda.empty_cache()
```

## AnimateDiff Pipelines Workspace & Architecture Baseline Check (Baseline CLI)

When implementing, refactoring, or auditing AnimateDiff Pipelines modules, use the bundled read-only workspace inspector to inspect `pyproject.toml`, `requirements.txt`, target `*.py` files, and AnimateDiff Pipelines architectural gates (`motionAdapterAndLinearBetaDdim`, `freeInitButterworthAndVaeSlicing`, `contextWindowFrameBoundsAndAtomicExport`, `noClipSampleTrueInAnimateDiffDdimHygiene`) before modifying files:

```console
node .agents/skills/animatediff-pipelines/scripts/check-animatediff-pipelines.mjs --json
```

*(If loaded from `.cursor/skills/animatediff-pipelines` or `.claude/skills/animatediff-pipelines`, run the corresponding `scripts/check-animatediff-pipelines.mjs` path from the workspace root.)*

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON workspace diagnostics (`animatediffDiffusersPyprojectReady`, `targetFilesFound`, `motionAdapterAndLinearBetaDdim`, `freeInitButterworthAndVaeSlicing`, `contextWindowFrameBoundsAndAtomicExport`, `noClipSampleTrueInAnimateDiffDdimHygiene`, `strictPassed`, `recommendations`) |
| `--strict` | Exit with code 1 if `animatediffDiffusersPyprojectReady`, `targetFilesFound`, `motionAdapterAndLinearBetaDdim`, `freeInitButterworthAndVaeSlicing`, `contextWindowFrameBoundsAndAtomicExport`, or `noClipSampleTrueInAnimateDiffDdimHygiene` fail (supported alone or combined with `--json` / `--schema`) |
| `--schema` | Print resolved AnimateDiff Pipelines manifest inventory, matched files per gate, and anti-pattern diagnostics |
| `--cwd <dir>` | Inspect a target workspace directory instead of the current working directory |

## Implementation Workflow

1. Verify base checkpoint family (SD1.5 vs SDXL), matching `MotionAdapter` weights, and `DDIMScheduler` linear-beta settings before running inference. Run `node .agents/skills/animatediff-pipelines/scripts/check-animatediff-pipelines.mjs --json` from the workspace root to inspect active workspace baseline settings in one read-only pass.
2. Implement composable changes following `references/architecture-rules.md`.
3. Add or update deterministic tests covering nominal paths, boundary conditions, and failure states.
4. Verify workspace baseline invariants with `node .agents/skills/animatediff-pipelines/scripts/check-animatediff-pipelines.mjs --strict` and walk through `references/verification-checklist.md` before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
