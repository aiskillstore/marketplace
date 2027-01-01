---
name: udio-audio-generation
description: "Production Udio AI music post-production engineering covering equal-power raised-cosine crossfading across 32-second extensions, DC-offset removal, `-1.0 dBTP` true-peak protection, and streaming loudness mastering."
license: MIT
metadata:
  category: "Audio Speech And Music AI"
  version: "2.4.0"
---

# Udio Audio Generation

Production Udio AI music post-production engineering covering equal-power raised-cosine crossfading across 32-second extensions, DC-offset removal, `-1.0 dBTP` true-peak protection, and streaming loudness mastering.

## When to Use

Apply this skill when working on tasks involving:

- Stitching Udio 32-second generated segments and extensions seamlessly without boundary clicks or volume dips
- Mastering AI-generated music stems to streaming targets (`-14.0 LUFS`, `-1.0 dBTP`) at 48 kHz / 24-bit WAV
- Eliminating sub-bass DC bias and inter-sample true-peak clipping before video muxing or distribution
- Building deterministic audio post-processing chains for Udio vocal, drum, bass, and harmonic stem exports

## Workspace & Compiler Baseline Check (Step 1)

When this skill is active in an AI coding agent (`Cursor`, `Claude Code`, `Windsurf`, `OpenCode`, `Codex`, or `Cline`), immediately run the bundled `check-udio-audio-generation.mjs --json` workspace diagnostic script from the project root as Step 1 before generating, refactoring, or reviewing code:

```console
node .agents/skills/udio-audio-generation/scripts/check-udio-audio-generation.mjs --json || node .claude/skills/udio-audio-generation/scripts/check-udio-audio-generation.mjs --json || node .cursor/skills/udio-audio-generation/scripts/check-udio-audio-generation.mjs --json
```

*(Automatically resolves whether the skill is installed at `.agents/skills/udio-audio-generation/scripts/check-udio-audio-generation.mjs`, `.claude/skills/udio-audio-generation/scripts/check-udio-audio-generation.mjs`, or `.cursor/skills/udio-audio-generation/scripts/check-udio-audio-generation.mjs`.)*

## Architecture & Implementation Rules

### 1. Equal-Power Raised-Cosine Crossfading & Phase-Safe Splicing
- Splice Udio extension boundaries using equal-power cosine/sine gain curves (`cos(t * pi/2)` fade-out paired with `sin(t * pi/2)` fade-in) rather than linear ramps, preventing audible `-3 dB` center-of-fade volume dips.
- Remove DC offset (`mean` subtraction or `highpass=f=20`) before crossfading and limiting so low-frequency bias never wastes headroom or causes splice clicks.
- Align extension splice windows strictly to matching sample rates (`48000 Hz`) and channel counts (stereo float32 internal headroom) before quantizing final delivery files.

### 2. Streaming Loudness Normalization & 24-Bit Archival Export
- Master final full-length tracks with FFmpeg `loudnorm=I=-14.0:TP=-1.0:LRA=7.0` at `48000 Hz` (`pcm_s24le` archival WAV plus optional 256k AAC web derivative) to meet streaming loudness norms without squashing dynamic transients.
- Measure integrated loudness and true peak with an initial `print_format=json` analysis pass on production releases, feeding measured parameters into a linear second pass for minimal pumping.
- Enforce bounded finite sample values (`[-1.0, 1.0]` clamped) and atomic `.tmp.wav` promotion so interrupted mastering runs never leave truncated audio assets.

### 3. Reference Pattern (`src/audio/udio_mastering.py`)

```python3
from __future__ import annotations

from dataclasses import dataclass
import math
import os
from pathlib import Path
import proc_runner


@dataclass(frozen=True)
class MasteringTarget:
    sample_rate_hz: int = 48000
    integrated_lufs: float = -14.0
    true_peak_dbtp: float = -1.0
    loudness_range_lu: float = 7.0


def remove_dc_offset(samples: list[float]) -> list[float]:
    if not samples:
        return []
    mean = sum(samples) / len(samples)
    return [max(-1.0, min(1.0, s - mean)) for s in samples]


def equal_power_crossfade(head: list[float], tail: list[float], overlap_samples: int) -> list[float]:
    if overlap_samples < 0:
        raise ValueError("overlap_samples must be non-negative")
    clean_head, clean_tail = remove_dc_offset(head), remove_dc_offset(tail)
    n = min(overlap_samples, len(clean_head), len(clean_tail))
    if n == 0:
        return clean_head + clean_tail

    blended: list[float] = []
    head_offset = len(clean_head) - n
    for i in range(n):
        phase = ((i + 0.5) / n) * (math.pi / 2.0)
        mixed = clean_head[head_offset + i] * math.cos(phase) + clean_tail[i] * math.sin(phase)
        blended.append(max(-1.0, min(1.0, mixed)))
    return clean_head[:head_offset] + blended + clean_tail[n:]


def master_udio_wav(source_wav: Path, output_wav: Path, target: MasteringTarget) -> Path:
    af_chain = (
        f"highpass=f=22,loudnorm=I={target.integrated_lufs:.1f}"
        f":TP={target.true_peak_dbtp:.1f}:LRA={target.loudness_range_lu:.1f},"
        f"aresample={target.sample_rate_hz}"
    )
    tmp_wav = output_wav.with_suffix(".tmp.wav")
    try:
        output_wav.parent.mkdir(parents=True, exist_ok=True)
        cmd = [
            "ffmpeg", "-nostdin", "-hide_banner", "-loglevel", "error", "-y",
            "-i", str(source_wav), "-af", af_chain,
            "-c:a", "pcm_s24le", "-ar", str(target.sample_rate_hz), "-ac", "2", str(tmp_wav),
        ]
        proc_runner.run(cmd, check=True, timeout=300)
        os.replace(tmp_wav, output_wav)
        return output_wav
    finally:
        if tmp_wav.exists():
            tmp_wav.unlink()
```

## Udio Audio Generation Workspace & Architecture Baseline Check (Baseline CLI)

When implementing, refactoring, or auditing Udio Audio Generation modules, use the bundled read-only workspace inspector to inspect `pyproject.toml`, `requirements.txt`, target `*.py` files, and Udio Audio Generation architectural gates (`dcOffsetRemovalAndSampleClamping`, `equalPowerCosSinCrossfade`, `highpassLoudnormAndPcm24LeAtomicWav`, `noShellTrueFfmpegMasteringHygiene`) before modifying files:

```console
node .agents/skills/udio-audio-generation/scripts/check-udio-audio-generation.mjs --json
```

*(If loaded from `.cursor/skills/udio-audio-generation` or `.claude/skills/udio-audio-generation`, run the corresponding `scripts/check-udio-audio-generation.mjs` path from the workspace root.)*

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON workspace diagnostics (`udioMasteringPyprojectReady`, `targetFilesFound`, `dcOffsetRemovalAndSampleClamping`, `equalPowerCosSinCrossfade`, `highpassLoudnormAndPcm24LeAtomicWav`, `noShellTrueFfmpegMasteringHygiene`, `strictPassed`, `recommendations`) |
| `--strict` | Exit with code 1 if `udioMasteringPyprojectReady`, `targetFilesFound`, `dcOffsetRemovalAndSampleClamping`, `equalPowerCosSinCrossfade`, `highpassLoudnormAndPcm24LeAtomicWav`, or `noShellTrueFfmpegMasteringHygiene` fail (supported alone or combined with `--json` / `--schema`) |
| `--schema` | Print resolved Udio Audio Generation manifest inventory, matched files per gate, and anti-pattern diagnostics |
| `--cwd <dir>` | Inspect a target workspace directory instead of the current working directory |

## Implementation Workflow

1. Inspect Udio chunk sample rates, extension splice offsets, and peak headroom before running equal-power crossfading and loudness mastering. Run `node .agents/skills/udio-audio-generation/scripts/check-udio-audio-generation.mjs --json` from the workspace root to inspect active workspace baseline settings in one read-only pass.
2. Implement composable changes following `references/architecture-rules.md`.
3. Add or update deterministic tests covering nominal paths, boundary conditions, and failure states.
4. Verify workspace baseline invariants with `node .agents/skills/udio-audio-generation/scripts/check-udio-audio-generation.mjs --strict` and walk through `references/verification-checklist.md` before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
