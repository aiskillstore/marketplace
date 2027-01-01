---
name: comfyui-video-workflow
description: "Production headless ComfyUI video generation workflows using strict API-format JSON graphs, pinned checkpoint/sampler seeds, VRAM-safe `VAEDecodeTiled`, and deterministic VideoHelperSuite MP4 assembly."
license: MIT
metadata:
  category: "Diffusion Video Models"
  version: "2.4.0"
---

# ComfyUI Video Workflow

Production headless ComfyUI video generation workflows using strict API-format JSON graphs, pinned checkpoint/sampler seeds, VRAM-safe `VAEDecodeTiled`, and deterministic VideoHelperSuite MP4 assembly.

## Workspace & Compiler Baseline Check (Step 1)

When this skill is active in an AI coding agent (`Cursor`, `Claude Code`, `Windsurf`, `OpenCode`, `Codex`, or `Cline`), run the bundled `check-comfyui-video-workflow.mjs --json` workspace diagnostic script from the project root as Step 1 before generating, refactoring, or reviewing code:

```console
node .agents/skills/comfyui-video-workflow/scripts/check-comfyui-video-workflow.mjs --json || node "$HOME/.agents/skills/comfyui-video-workflow/scripts/check-comfyui-video-workflow.mjs" --json || node "%USERPROFILE%/.agents/skills/comfyui-video-workflow/scripts/check-comfyui-video-workflow.mjs" --json || node .claude/skills/comfyui-video-workflow/scripts/check-comfyui-video-workflow.mjs --json || node .cursor/skills/comfyui-video-workflow/scripts/check-comfyui-video-workflow.mjs --json
```

*(Resolves both project-local installs at `.agents/skills/comfyui-video-workflow/scripts/check-comfyui-video-workflow.mjs`, `.claude/skills/comfyui-video-workflow/scripts/check-comfyui-video-workflow.mjs`, `.cursor/skills/comfyui-video-workflow/scripts/check-comfyui-video-workflow.mjs` and global `-g` installs at `~/.agents/skills/comfyui-video-workflow/`.)*

## When to Use

Apply this skill when working on tasks involving:

- Exporting and parameterizing ComfyUI API-format JSON graphs for automated `/prompt` queue execution
- Preventing out-of-memory crashes during multi-frame video decode using `VAEDecodeTiled` and bounded batch sizes
- Pinning model filenames, LoRA weights, sampler schedulers, and seeds for reproducible ComfyUI video pipelines
- Wiring `VHS_VideoCombine` outputs with clean `yuv420p` H.264/ProRes encoding and deterministic filename prefixes

## Architecture & Implementation Rules

### 1. Strict API-Format Graph Hygiene & Reproducible Node Pinning
- Persist production pipelines in ComfyUI API prompt format (`{ node_id: { class_type, inputs } }`) rather than UI canvas layout JSON so headless `/prompt` workers execute deterministically without frontend parsing.
- Pin exact checkpoint, VAE, CLIP, and custom-node commit hashes alongside explicit numeric `seed`, `steps`, `cfg`, `sampler_name`, and `scheduler` inputs—never leave `control_after_generate` randomized in automated runs.
- Validate every `[upstream_node_id, output_slot_index]` edge against the live `/object_info` schema before queuing jobs so missing custom nodes fail fast prior to GPU allocation.

### 2. Tiled Latent Video Decoding & Deterministic VHS Export
- Replace monolithic `VAEDecode` nodes with `VAEDecodeTiled` (`tile_size: 512`, `overlap: 64`, `temporal_size: 16`) on video latents so 49-to-81 frame batches never spike VRAM past 24 GB cards.
- Resize conditioning images explicitly with `ImageScaleBy` or divisible-by-16 `ImageScale` nodes prior to latent encoding so non-standard aspect ratios never trigger tensor-shape mismatch errors.
- Configure `VHS_VideoCombine` with explicit `frame_rate`, `format: video/h264-mp4`, `pix_fmt: yuv420p`, `crf: 18`, and `save_metadata: false` for clean, player-compatible distribution files.

### 3. Reference Pattern (`workflows/comfyui/video_i2v_api_graph.json`)

```json
{
  "1": {
    "class_type": "CheckpointLoaderSimple",
    "inputs": { "ckpt_name": "wan21_i2v_480p_bf16.safetensors" }
  },
  "2": {
    "class_type": "LoadImage",
    "inputs": { "image": "keyframes/shot_001_keyframe.png", "upload": "image" }
  },
  "3": {
    "class_type": "ImageScale",
    "inputs": {
      "image": ["2", 0],
      "upscale_method": "lanczos",
      "width": 832,
      "height": 480,
      "crop": "center"
    }
  },
  "4": {
    "class_type": "CLIPTextEncode",
    "inputs": {
      "clip": ["1", 1],
      "text": "Slow steady dolly-in across rain-slick cobblestone street, warm tungsten reflections, 35mm cinema lens"
    }
  },
  "5": {
    "class_type": "CLIPTextEncode",
    "inputs": {
      "clip": ["1", 1],
      "text": "flicker, warped hands, morphing architecture, watermark, compression artifacts"
    }
  },
  "9": {
    "class_type": "VAEEncode",
    "inputs": { "pixels": ["3", 0], "vae": ["1", 2] }
  },
  "6": {
    "class_type": "KSampler",
    "inputs": {
      "model": ["1", 0], "positive": ["4", 0], "negative": ["5", 0], "latent_image": ["9", 0],
      "seed": 42019847, "steps": 28, "cfg": 5.5,
      "sampler_name": "dpmpp_2m", "scheduler": "karras", "denoise": 1.0
    }
  },
  "7": {
    "class_type": "VAEDecodeTiled",
    "inputs": {
      "samples": ["6", 0], "vae": ["1", 2],
      "tile_size": 512, "overlap": 64, "temporal_size": 16, "temporal_overlap": 4
    }
  },
  "8": {
    "class_type": "VHS_VideoCombine",
    "inputs": {
      "images": ["7", 0],
      "frame_rate": 16,
      "loop_count": 0,
      "filename_prefix": "renders/shot_001",
      "format": "video/h264-mp4",
      "pix_fmt": "yuv420p",
      "crf": 18,
      "save_metadata": false,
      "pingpong": false,
      "save_output": true
    }
  }
}
```

## ComfyUI Video Workflow Workspace & Architecture Baseline Check (Baseline CLI)

When implementing, refactoring, or auditing ComfyUI Video Workflow modules, use the bundled read-only workspace inspector to inspect `workflows/comfyui/video_i2v_api_graph.json`, `package.json`, target `*.json` files, and ComfyUI Video Workflow architectural gates (`pinnedCheckpointAndDeterministicKSampler`, `tiledLatentVaeDecode`, `vhsVideoCombineYuv420pExport`, `noUntiledVaeDecodeOrPathTraversalPrefixHygiene`) before modifying files:

```console
node .agents/skills/comfyui-video-workflow/scripts/check-comfyui-video-workflow.mjs --json
```

*(If loaded from `.cursor/skills/comfyui-video-workflow` or `.claude/skills/comfyui-video-workflow`, run the corresponding `scripts/check-comfyui-video-workflow.mjs` path from the workspace root.)*

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON workspace diagnostics (`comfyuiWorkflowJsonReady`, `targetFilesFound`, `pinnedCheckpointAndDeterministicKSampler`, `tiledLatentVaeDecode`, `vhsVideoCombineYuv420pExport`, `noUntiledVaeDecodeOrPathTraversalPrefixHygiene`, `strictPassed`, `recommendations`) |
| `--strict` | Exit with code 1 if `comfyuiWorkflowJsonReady`, `targetFilesFound`, `pinnedCheckpointAndDeterministicKSampler`, `tiledLatentVaeDecode`, `vhsVideoCombineYuv420pExport`, or `noUntiledVaeDecodeOrPathTraversalPrefixHygiene` fail (supported alone or combined with `--json` / `--schema`) |
| `--schema` | Print resolved ComfyUI Video Workflow manifest inventory, matched files per gate, and anti-pattern diagnostics |
| `--cwd <dir>` | Inspect a target workspace directory instead of the current working directory |

## Implementation Workflow

1. Verify installed ComfyUI custom nodes and model files against `/object_info` before submitting parameterized API prompt graphs. Run `node .agents/skills/comfyui-video-workflow/scripts/check-comfyui-video-workflow.mjs --json` from the workspace root to inspect active workspace baseline settings in one read-only pass.
2. Implement composable changes following `references/architecture-rules.md`.
3. Add or update deterministic tests covering nominal paths, boundary conditions, and failure states.
4. Verify workspace baseline invariants with `node .agents/skills/comfyui-video-workflow/scripts/check-comfyui-video-workflow.mjs --strict` and walk through `references/verification-checklist.md` before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
