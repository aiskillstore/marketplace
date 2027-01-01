---
name: cogvideox-inference
description: "Production CogVideoX text-to-video and image-to-video inference engineering covering `4k + 1` frame-count invariants, `bfloat16` precision, `CogVideoXDPMScheduler`, 3D-VAE tiling/slicing, and deterministic CUDA teardown."
license: MIT
metadata:
  category: "Diffusion Video Models"
  version: "2.4.0"
---

# CogVideoX Inference

Production CogVideoX text-to-video and image-to-video inference engineering covering `4k + 1` frame-count invariants, `bfloat16` precision, `CogVideoXDPMScheduler`, 3D-VAE tiling/slicing, and deterministic CUDA teardown.

## Workspace & Compiler Baseline Check (Step 1)

When this skill is active in an AI coding agent (`Cursor`, `Claude Code`, `Windsurf`, `OpenCode`, `Codex`, or `Cline`), run the bundled `check-cogvideox-inference.mjs --json` workspace diagnostic script from the project root as Step 1 before generating, refactoring, or reviewing code:

```console
node .agents/skills/cogvideox-inference/scripts/check-cogvideox-inference.mjs --json || node "$HOME/.agents/skills/cogvideox-inference/scripts/check-cogvideox-inference.mjs" --json || node "%USERPROFILE%/.agents/skills/cogvideox-inference/scripts/check-cogvideox-inference.mjs" --json || node .claude/skills/cogvideox-inference/scripts/check-cogvideox-inference.mjs --json || node .cursor/skills/cogvideox-inference/scripts/check-cogvideox-inference.mjs --json
```

*(Resolves both project-local installs at `.agents/skills/cogvideox-inference/scripts/check-cogvideox-inference.mjs`, `.claude/skills/cogvideox-inference/scripts/check-cogvideox-inference.mjs`, `.cursor/skills/cogvideox-inference/scripts/check-cogvideox-inference.mjs` and global `-g` installs at `~/.agents/skills/cogvideox-inference/`.)*

## When to Use

Apply this skill when working on tasks involving:

- Running `CogVideoX-2b` or `CogVideoX-5b` video generation pipelines cleanly via Hugging Face `diffusers`
- Enforcing CogVideoX 3D-VAE temporal compression constraints (`num_frames = 4k + 1`, e.g. 49 frames at 8 fps)
- Eliminating CUDA OOM errors on 16-24 GB GPUs with `enable_model_cpu_offload`, `vae.enable_slicing()`, and `vae.enable_tiling()`
- Building deterministic, seeded inference workers with atomic MP4 writes and strict GPU memory cleanup

## Architecture & Implementation Rules

### 1. 3D-VAE Temporal Geometry, bfloat16 Precision & DPM Scheduler Setup
- Validate `num_frames` satisfies `(num_frames - 1) % 4 == 0` (typically `49` frames for 6-second clips at `8 fps`) and match native resolution (`720x480` for CogVideoX-5B) before entering the denoising loop.
- Load `CogVideoX-5b` weights in `torch.bfloat16` on Ampere+ GPUs (`fp16` only on `CogVideoX-2b` or non-bf16 hardware) and attach `CogVideoXDPMScheduler.from_config(pipe.scheduler.config, timestep_spacing='trailing')` for sharper temporal convergence.
- Enable `use_dynamic_cfg=True` with `guidance_scale` around `6.0` and `num_inference_steps=50` while supplying an explicit `torch.Generator` seed for reproducible multi-shot iteration.

### 2. VRAM-Bounded 3D-VAE Tiling & Fail-Closed Artifact Persistence
- Call `pipe.enable_model_cpu_offload()`, `pipe.vae.enable_slicing()`, and `pipe.vae.enable_tiling()` during pipeline initialization so 3D-VAE decoding stays bounded on single 24 GB GPUs.
- Wrap inference inside `with torch.inference_mode():` and clear intermediate CUDA allocations (`torch.cuda.empty_cache()`) inside a `finally` block so failed jobs never poison subsequent queue items.
- Export decoded frames to a temporary `.tmp.mp4` via `export_to_video(..., fps=8)` and promote with `os.replace()` so downstream consumers never observe partial renders.

### 3. Reference Pattern (`src/diffusion/cogvideox_worker.py`)

```python3
from __future__ import annotations

from dataclasses import dataclass
import os
from pathlib import Path
import torch
from diffusers import CogVideoXDPMScheduler, CogVideoXPipeline
from diffusers.utils import export_to_video


@dataclass(frozen=True)
class CogVideoXRequest:
    prompt: str
    output_path: Path
    seed: int
    num_frames: int = 49
    width: int = 720
    height: int = 480
    guidance_scale: float = 6.0
    num_inference_steps: int = 50
    fps: int = 8


def build_cogvideox_pipeline(model_id: str, revision: str) -> CogVideoXPipeline:
    dtype = torch.bfloat16 if torch.cuda.is_bf16_supported() else torch.float16
    pipe = CogVideoXPipeline.from_pretrained(model_id, revision=revision, torch_dtype=dtype)
    pipe.scheduler = CogVideoXDPMScheduler.from_config(
        pipe.scheduler.config,
        timestep_spacing="trailing",
    )
    pipe.enable_model_cpu_offload()
    pipe.vae.enable_slicing()
    pipe.vae.enable_tiling()
    return pipe


def generate_cogvideox_clip(pipe: CogVideoXPipeline, req: CogVideoXRequest) -> Path:
    if req.num_frames < 9 or (req.num_frames - 1) % 4 != 0:
        raise ValueError(f"CogVideoX requires num_frames = 4k + 1 (>= 9), got {req.num_frames}")
    if req.width % 16 != 0 or req.height % 16 != 0:
        raise ValueError("Width and height must be multiples of 16")

    generator = torch.Generator(device="cpu").manual_seed(req.seed)
    tmp_path = req.output_path.with_suffix(".tmp.mp4")
    try:
        with torch.inference_mode():
            result = pipe(
                prompt=req.prompt,
                num_videos_per_prompt=1,
                num_inference_steps=req.num_inference_steps,
                num_frames=req.num_frames,
                width=req.width,
                height=req.height,
                guidance_scale=req.guidance_scale,
                use_dynamic_cfg=True,
                generator=generator,
            )
            frames = result.frames[0]
        req.output_path.parent.mkdir(parents=True, exist_ok=True)
        export_to_video(frames, str(tmp_path), fps=req.fps)
        os.replace(tmp_path, req.output_path)
        return req.output_path
    finally:
        if tmp_path.exists():
            tmp_path.unlink()
        if torch.cuda.is_available():
            torch.cuda.empty_cache()
```

## CogVideoX Inference Workspace & Architecture Baseline Check (Baseline CLI)

When implementing, refactoring, or auditing CogVideoX Inference modules, use the bundled read-only workspace inspector to inspect `pyproject.toml`, `requirements.txt`, target `*.py` files, and CogVideoX Inference architectural gates (`dpmTrailingSchedulerAnd3dVaeTiling`, `frameCount4kPlus1AndMod16Guard`, `inferenceModeDynamicCfgAndAtomicExport`, `noUntiledCogVideoXVaeOrTrustRemoteCodeHygiene`) before modifying files:

```console
node .agents/skills/cogvideox-inference/scripts/check-cogvideox-inference.mjs --json
```

*(If loaded from `.cursor/skills/cogvideox-inference` or `.claude/skills/cogvideox-inference`, run the corresponding `scripts/check-cogvideox-inference.mjs` path from the workspace root.)*

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON workspace diagnostics (`cogvideoxDiffusersPyprojectReady`, `targetFilesFound`, `dpmTrailingSchedulerAnd3dVaeTiling`, `frameCount4kPlus1AndMod16Guard`, `inferenceModeDynamicCfgAndAtomicExport`, `noUntiledCogVideoXVaeOrTrustRemoteCodeHygiene`, `strictPassed`, `recommendations`) |
| `--strict` | Exit with code 1 if `cogvideoxDiffusersPyprojectReady`, `targetFilesFound`, `dpmTrailingSchedulerAnd3dVaeTiling`, `frameCount4kPlus1AndMod16Guard`, `inferenceModeDynamicCfgAndAtomicExport`, or `noUntiledCogVideoXVaeOrTrustRemoteCodeHygiene` fail (supported alone or combined with `--json` / `--schema`) |
| `--schema` | Print resolved CogVideoX Inference manifest inventory, matched files per gate, and anti-pattern diagnostics |
| `--cwd <dir>` | Inspect a target workspace directory instead of the current working directory |

## Implementation Workflow

1. Check GPU VRAM, bf16 support, pinned Hugging Face model revision, and target `4k + 1` frame count before initializing `CogVideoXPipeline`. Run `node .agents/skills/cogvideox-inference/scripts/check-cogvideox-inference.mjs --json` from the workspace root to inspect active workspace baseline settings in one read-only pass.
2. Implement composable changes following `references/architecture-rules.md`.
3. Add or update deterministic tests covering nominal paths, boundary conditions, and failure states.
4. Verify workspace baseline invariants with `node .agents/skills/cogvideox-inference/scripts/check-cogvideox-inference.mjs --strict` and walk through `references/verification-checklist.md` before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
