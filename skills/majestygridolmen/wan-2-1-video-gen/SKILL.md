---
name: wan-2-1-video-gen
description: "Production Wan2.1 (1.3B and 14B) flow-matching video generation engineering covering resolution-matched `flow_shift` UniPC scheduling, FP32 3D-VAE color fidelity, `4n + 1` frame invariants, and VRAM offload hygiene."
license: MIT
metadata:
  category: "Diffusion Video Models"
  version: "2.4.0"
---

# Wan 2.1 Video Gen

Production Wan2.1 (1.3B and 14B) flow-matching video generation engineering covering resolution-matched `flow_shift` UniPC scheduling, FP32 3D-VAE color fidelity, `4n + 1` frame invariants, and VRAM offload hygiene.

## Workspace & Compiler Baseline Check (Step 1)

When this skill is active in an AI coding agent (`Cursor`, `Claude Code`, `Windsurf`, `OpenCode`, `Codex`, or `Cline`), run the bundled `check-wan-2-1-video-gen.mjs --json` workspace diagnostic script from the project root as Step 1 before generating, refactoring, or reviewing code:

```console
node .agents/skills/wan-2-1-video-gen/scripts/check-wan-2-1-video-gen.mjs --json || node "$HOME/.agents/skills/wan-2-1-video-gen/scripts/check-wan-2-1-video-gen.mjs" --json || node "%USERPROFILE%/.agents/skills/wan-2-1-video-gen/scripts/check-wan-2-1-video-gen.mjs" --json || node .claude/skills/wan-2-1-video-gen/scripts/check-wan-2-1-video-gen.mjs --json || node .cursor/skills/wan-2-1-video-gen/scripts/check-wan-2-1-video-gen.mjs --json
```

*(Resolves both project-local installs at `.agents/skills/wan-2-1-video-gen/scripts/check-wan-2-1-video-gen.mjs`, `.claude/skills/wan-2-1-video-gen/scripts/check-wan-2-1-video-gen.mjs`, `.cursor/skills/wan-2-1-video-gen/scripts/check-wan-2-1-video-gen.mjs` and global `-g` installs at `~/.agents/skills/wan-2-1-video-gen/`.)*

## When to Use

Apply this skill when working on tasks involving:

- Deploying `Wan2.1-T2V-1.3B`, `Wan2.1-T2V-14B`, or `Wan2.1-I2V-14B` pipelines via PyTorch and Diffusers
- Tuning `UniPCMultistepScheduler` `flow_shift` (`3.0` for 480p vs `5.0` for 720p) for crisp flow-matching motion
- Preventing color banding and chroma artifacts by loading `AutoencoderKLWan` in `torch.float32` alongside a `bfloat16` transformer
- Enforcing Wan2.1 `4n + 1` frame budgets (e.g., 81 frames at 16 fps) and divisible-by-16 dimensions in GPU workers

## Architecture & Implementation Rules

### 1. Mixed-Precision FP32 VAE Fidelity & Resolution-Matched Flow Shift
- Load `AutoencoderKLWan` explicitly in `torch.float32` while running the DiT backbone and UMT5 encoder in `torch.bfloat16`; FP16/BF16 VAE decoding introduces green/magenta temporal color drift on Wan2.1 latents.
- Configure `UniPCMultistepScheduler` with `prediction_type='flow_prediction'` and resolution-appropriate `flow_shift` (`3.0` for 480p `832x480`, `5.0` for 720p `1280x720`) so early denoising timesteps establish coherent global motion.
- Validate `num_frames` satisfies `(num_frames - 1) % 4 == 0` (canonical `81` frames = 5 seconds at `16 fps`) and dimensions are divisible by 16 before allocating latent tensors.

### 2. Deterministic Seeding, Memory Lifecycle & 16 FPS Atomic Export
- Use a deterministic CPU `torch.Generator().manual_seed(seed)` and `torch.inference_mode()` so multi-worker render fleets reproduce exact motion takes across retries.
- Guard every pipeline invocation with `try / finally` temporary-file cleanup and `torch.cuda.empty_cache()` so OOM exceptions never leak zombie allocations into the worker pool.
- Export Wan2.1 frame sequences at native `16 fps` via `export_to_video` into a `.tmp.mp4` staging artifact before atomic `os.replace()` promotion.

### 3. Reference Pattern (`src/diffusion/wan21_video_runner.py`)

```python3
from __future__ import annotations

from dataclasses import dataclass
import os
from pathlib import Path
import torch
from diffusers import AutoencoderKLWan, UniPCMultistepScheduler, WanPipeline
from diffusers.utils import export_to_video

DEFAULT_NEGATIVE_PROMPT = (
    "overexposed, static frame, blurred details, warped limbs, watermark, "
    "temporal flicker, low bitrate compression, worst quality"
)


@dataclass(frozen=True)
class Wan21Job:
    prompt: str
    output_path: Path
    seed: int
    width: int = 832
    height: int = 480
    num_frames: int = 81
    num_inference_steps: int = 35
    guidance_scale: float = 5.0
    negative_prompt: str = DEFAULT_NEGATIVE_PROMPT


def load_wan21_pipeline(model_id: str, height: int) -> WanPipeline:
    flow_shift = 5.0 if height >= 720 else 3.0
    vae = AutoencoderKLWan.from_pretrained(model_id, subfolder="vae", torch_dtype=torch.float32)
    pipe = WanPipeline.from_pretrained(model_id, vae=vae, torch_dtype=torch.bfloat16)
    pipe.scheduler = UniPCMultistepScheduler.from_config(
        pipe.scheduler.config,
        prediction_type="flow_prediction",
        flow_shift=flow_shift,
    )
    pipe.enable_model_cpu_offload()
    return pipe


def run_wan21_job(pipe: WanPipeline, job: Wan21Job) -> Path:
    if job.num_frames < 5 or (job.num_frames - 1) % 4 != 0:
        raise ValueError(f"Wan2.1 requires num_frames = 4n + 1, got {job.num_frames}")
    if job.width % 16 != 0 or job.height % 16 != 0:
        raise ValueError(f"Dimensions must be divisible by 16, got {job.width}x{job.height}")

    generator = torch.Generator(device="cpu").manual_seed(job.seed)
    tmp_path = job.output_path.with_suffix(".tmp.mp4")
    try:
        with torch.inference_mode():
            output = pipe(
                prompt=job.prompt,
                negative_prompt=job.negative_prompt,
                width=job.width,
                height=job.height,
                num_frames=job.num_frames,
                num_inference_steps=job.num_inference_steps,
                guidance_scale=job.guidance_scale,
                generator=generator,
            ).frames[0]
        job.output_path.parent.mkdir(parents=True, exist_ok=True)
        export_to_video(output, str(tmp_path), fps=16)
        os.replace(tmp_path, job.output_path)
        return job.output_path
    finally:
        if tmp_path.exists():
            tmp_path.unlink()
        if torch.cuda.is_available():
            torch.cuda.empty_cache()
```

## Wan 2.1 Video Gen Workspace & Architecture Baseline Check (Baseline CLI)

When implementing, refactoring, or auditing Wan 2.1 Video Gen modules, use the bundled read-only workspace inspector to inspect `pyproject.toml`, `requirements.txt`, target `*.py` files, and Wan 2.1 Video Gen architectural gates (`fp32AutoencoderKlWanAndBf16Transformer`, `unipcFlowPredictionAndResolutionFlowShift`, `wanFrame4nPlus1And16FpsAtomicExport`, `noFp16AutoencoderKlWanPrecisionLossHygiene`) before modifying files:

```console
node .agents/skills/wan-2-1-video-gen/scripts/check-wan-2-1-video-gen.mjs --json
```

*(If loaded from `.cursor/skills/wan-2-1-video-gen` or `.claude/skills/wan-2-1-video-gen`, run the corresponding `scripts/check-wan-2-1-video-gen.mjs` path from the workspace root.)*

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON workspace diagnostics (`wan21DiffusersPyprojectReady`, `targetFilesFound`, `fp32AutoencoderKlWanAndBf16Transformer`, `unipcFlowPredictionAndResolutionFlowShift`, `wanFrame4nPlus1And16FpsAtomicExport`, `noFp16AutoencoderKlWanPrecisionLossHygiene`, `strictPassed`, `recommendations`) |
| `--strict` | Exit with code 1 if `wan21DiffusersPyprojectReady`, `targetFilesFound`, `fp32AutoencoderKlWanAndBf16Transformer`, `unipcFlowPredictionAndResolutionFlowShift`, `wanFrame4nPlus1And16FpsAtomicExport`, or `noFp16AutoencoderKlWanPrecisionLossHygiene` fail (supported alone or combined with `--json` / `--schema`) |
| `--schema` | Print resolved Wan 2.1 Video Gen manifest inventory, matched files per gate, and anti-pattern diagnostics |
| `--cwd <dir>` | Inspect a target workspace directory instead of the current working directory |

## Implementation Workflow

1. Verify target resolution tier (480p vs 720p), GPU VRAM headroom, and `4n + 1` frame count before constructing `WanPipeline`. Run `node .agents/skills/wan-2-1-video-gen/scripts/check-wan-2-1-video-gen.mjs --json` from the workspace root to inspect active workspace baseline settings in one read-only pass.
2. Implement composable changes following `references/architecture-rules.md`.
3. Add or update deterministic tests covering nominal paths, boundary conditions, and failure states.
4. Verify workspace baseline invariants with `node .agents/skills/wan-2-1-video-gen/scripts/check-wan-2-1-video-gen.mjs --strict` and walk through `references/verification-checklist.md` before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
