---
name: flux-image-generation
description: "Production FLUX diffusion inference architecture covering bfloat16 precision, deterministic seeded generation, multiples-of-16 dimension guards, VAE slicing/tiling, and GPU VRAM hygiene."
license: MIT
metadata:
  category: "AI Image Generation"
  version: "2.4.0"
---

# FLUX Image Generation

Production FLUX diffusion inference architecture covering bfloat16 precision, deterministic seeded generation, multiples-of-16 dimension guards, VAE slicing/tiling, and GPU VRAM hygiene.

## When to Use

Apply this skill when working on tasks involving:

- Deploying FLUX.1 Schnell/Dev diffusion pipelines with PyTorch `bfloat16` and Hugging Face `diffusers`
- Preventing CUDA out-of-memory crashes via pixel-budget caps, VAE tiling/slicing, and sequential/model CPU offload
- Enforcing deterministic `torch.Generator` seeding, guidance/step guardrails, and reproducible model revisions
- Isolating single-GPU inference queues with strict per-request timeout and VRAM recovery semantics

## Workspace & Compiler Baseline Check (Step 1)

When this skill is active in an AI coding agent (`Cursor`, `Claude Code`, `Windsurf`, `OpenCode`, `Codex`, or `Cline`), immediately run the bundled `check-flux-image-generation.mjs --json` workspace diagnostic script from the project root as Step 1 before generating, refactoring, or reviewing code:

```console
node .agents/skills/flux-image-generation/scripts/check-flux-image-generation.mjs --json || node .claude/skills/flux-image-generation/scripts/check-flux-image-generation.mjs --json || node .cursor/skills/flux-image-generation/scripts/check-flux-image-generation.mjs --json
```

*(Automatically resolves whether the skill is installed at `.agents/skills/flux-image-generation/scripts/check-flux-image-generation.mjs`, `.claude/skills/flux-image-generation/scripts/check-flux-image-generation.mjs`, or `.cursor/skills/flux-image-generation/scripts/check-flux-image-generation.mjs`.)*

## Architecture & Implementation Rules

### 1. Deterministic Seeded Inference, Precision Pinning & Dimension Bounds
- Load FLUX weights at an immutable commit revision (`revision=...`) in `torch.bfloat16` (avoiding `float16` overflow in DiT attention blocks) and wrap every forward pass in `torch.inference_mode()`.
- Validate output width and height as exact multiples of 16 within a strict pixel ceiling (e.g., `width * height <= 2_097_152`) and cap `num_inference_steps` / `guidance_scale` per model variant (`schnell` vs `dev`).
- Construct an explicit per-request `torch.Generator(device=...).manual_seed(seed)` rather than mutating global RNG state so outputs remain reproducible and isolated across jobs.

### 2. GPU VRAM Hygiene, VAE Tiling & OOM-Resilient Queue Isolation
- Enable `pipe.vae.enable_slicing()` and `pipe.vae.enable_tiling()` (plus `enable_model_cpu_offload()` on 16-24 GB GPUs) so high-resolution decodes never spike past VRAM capacity.
- Serialize GPU inference behind a bounded worker semaphore (`max_concurrent_jobs = 1` per device) and avoid calling `torch.cuda.empty_cache()` on the happy path where it stalls allocator reuse.
- Catch `torch.cuda.OutOfMemoryError` explicitly, release tensor references, invoke `gc.collect()` + `torch.cuda.empty_cache()`, and fail the oversized job cleanly without poisoning subsequent requests.

### 3. Reference Pattern (`src/inference/flux_worker.py`)

```python3
from __future__ import annotations

import gc
import io
import threading
from dataclasses import dataclass
from typing import Literal

import torch
from diffusers import FluxPipeline

MAX_PIXELS = 2_097_152  # 1448x1448 ceiling for predictable 24 GB VRAM footprint
MIN_DIM = 256
MAX_DIM = 1536


@dataclass(frozen=True)
class FluxRequest:
    prompt: str
    width: int = 1024
    height: int = 1024
    num_inference_steps: int = 4
    guidance_scale: float = 0.0
    seed: int = 42
    max_sequence_length: int = 256
    output_format: Literal["PNG", "WEBP"] = "WEBP"

    def validate(self) -> None:
        if not self.prompt or len(self.prompt.strip()) == 0:
            raise ValueError("prompt must be non-empty")
        if self.width < MIN_DIM or self.width > MAX_DIM or self.width % 16 != 0:
            raise ValueError("width must be in [256, 1536] and divisible by 16")
        if self.height < MIN_DIM or self.height > MAX_DIM or self.height % 16 != 0:
            raise ValueError("height must be in [256, 1536] and divisible by 16")
        if self.width * self.height > MAX_PIXELS:
            raise ValueError(f"pixel area exceeds ceiling of {MAX_PIXELS}")
        if not (1 <= self.num_inference_steps <= 50):
            raise ValueError("num_inference_steps must be within [1, 50]")
        if not (0.0 <= self.guidance_scale <= 15.0):
            raise ValueError("guidance_scale must be within [0.0, 15.0]")
        if not (16 <= self.max_sequence_length <= 512):
            raise ValueError("max_sequence_length must be within [16, 512]")


class FluxInferenceWorker:
    """Single-GPU serialized FLUX worker with bfloat16 precision and OOM recovery."""

    def __init__(
        self,
        model_id: str,
        *,
        revision: str,
        enable_cpu_offload: bool = True,
    ) -> None:
        self._lock = threading.Lock()
        self._device = "cuda" if torch.cuda.is_available() else "cpu"
        dtype = torch.bfloat16 if self._device == "cuda" else torch.float32

        pipe = FluxPipeline.from_pretrained(
            model_id,
            revision=revision,
            torch_dtype=dtype,
        )
        pipe.vae.enable_slicing()
        pipe.vae.enable_tiling()
        if self._device == "cuda" and enable_cpu_offload:
            pipe.enable_model_cpu_offload()
        else:
            pipe.to(self._device)
        self._pipe = pipe

    def generate(self, req: FluxRequest) -> bytes:
        req.validate()
        generator_device = "cpu" if self._device == "cuda" else self._device
        generator = torch.Generator(device=generator_device).manual_seed(req.seed)

        with self._lock:
            try:
                with torch.inference_mode():
                    result = self._pipe(
                        prompt=req.prompt,
                        width=req.width,
                        height=req.height,
                        num_inference_steps=req.num_inference_steps,
                        guidance_scale=req.guidance_scale,
                        max_sequence_length=req.max_sequence_length,
                        generator=generator,
                    )
                    image = result.images[0]
            except torch.cuda.OutOfMemoryError as exc:
                gc.collect()
                if torch.cuda.is_available():
                    torch.cuda.empty_cache()
                raise RuntimeError("CUDA OOM during FLUX decode; VRAM cache flushed") from exc

            buf = io.BytesIO()
            image.save(buf, format=req.output_format, quality=90)
            return buf.getvalue()
```

## FLUX Image Generation Workspace & Architecture Baseline Check (Baseline CLI)

When implementing, refactoring, or auditing FLUX Image Generation modules, use the bundled read-only workspace inspector to inspect `pyproject.toml`, `requirements.txt`, `uv.lock`, target `*.py` files, and FLUX Image Generation architectural gates (`dimensionAndPixelCeilingValidation`, `pinnedRevisionAndVaeTiling`, `serializedInferenceModeAndOomRecovery`, `noGradEnabledOrTrustRemoteCodeHygiene`) before modifying files:

```console
node .agents/skills/flux-image-generation/scripts/check-flux-image-generation.mjs --json
```

*(If loaded from `.cursor/skills/flux-image-generation` or `.claude/skills/flux-image-generation`, run the corresponding `scripts/check-flux-image-generation.mjs` path from the workspace root.)*

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON workspace diagnostics (`fluxDiffusersPyprojectReady`, `targetFilesFound`, `dimensionAndPixelCeilingValidation`, `pinnedRevisionAndVaeTiling`, `serializedInferenceModeAndOomRecovery`, `noGradEnabledOrTrustRemoteCodeHygiene`, `strictPassed`, `recommendations`) |
| `--strict` | Exit with code 1 if `fluxDiffusersPyprojectReady`, `targetFilesFound`, `dimensionAndPixelCeilingValidation`, `pinnedRevisionAndVaeTiling`, `serializedInferenceModeAndOomRecovery`, or `noGradEnabledOrTrustRemoteCodeHygiene` fail (supported alone or combined with `--json` / `--schema`) |
| `--schema` | Print resolved FLUX Image Generation manifest inventory, matched files per gate, and anti-pattern diagnostics |
| `--cwd <dir>` | Inspect a target workspace directory instead of the current working directory |

## Implementation Workflow

1. Inspect model checkpoint revision pinning, GPU VRAM capacity, dtype selection (`bfloat16`), and worker concurrency locks before editing. Run `node .agents/skills/flux-image-generation/scripts/check-flux-image-generation.mjs --json` from the workspace root to inspect active workspace baseline settings in one read-only pass.
2. Implement composable changes following `references/architecture-rules.md`.
3. Add or update deterministic tests covering nominal paths, boundary conditions, and failure states.
4. Verify workspace baseline invariants with `node .agents/skills/flux-image-generation/scripts/check-flux-image-generation.mjs --strict` and walk through `references/verification-checklist.md` before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
