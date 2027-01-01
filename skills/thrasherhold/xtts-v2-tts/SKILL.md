---
name: xtts-v2-tts
description: "Production Coqui XTTS-v2 neural text-to-speech engineering covering clean 6-12s speaker reference validation, cached `gpt_cond_latent` / `speaker_embedding` reuse, <=250-char punctuation chunking, and 24 kHz PCM stitching."
license: MIT
metadata:
  category: "Audio Speech And Music AI"
  version: "2.4.0"
---

# XTTS-v2 TTS

Production Coqui XTTS-v2 neural text-to-speech engineering covering clean 6-12s speaker reference validation, cached `gpt_cond_latent` / `speaker_embedding` reuse, <=250-char punctuation chunking, and 24 kHz PCM stitching.

## When to Use

Apply this skill when working on tasks involving:

- Deploying low-latency multilingual XTTS-v2 voice synthesis workers with cached speaker conditioning latents
- Preventing XTTS-v2 truncation, prosody collapse, and babbling by splitting scripts below the 250-character sequence ceiling
- Validating speaker reference WAV clips (6-12s clean mono speech, zero background music) before extracting embeddings
- Stitching chunked 24 kHz float32/int16 PCM waveforms with natural inter-sentence pauses and peak normalization

## Workspace & Compiler Baseline Check (Step 1)

When this skill is active in an AI coding agent (`Cursor`, `Claude Code`, `Windsurf`, `OpenCode`, `Codex`, or `Cline`), immediately run the bundled `check-xtts-v2-tts.mjs --json` workspace diagnostic script from the project root as Step 1 before generating, refactoring, or reviewing code:

```console
node .agents/skills/xtts-v2-tts/scripts/check-xtts-v2-tts.mjs --json || node .claude/skills/xtts-v2-tts/scripts/check-xtts-v2-tts.mjs --json || node .cursor/skills/xtts-v2-tts/scripts/check-xtts-v2-tts.mjs --json
```

*(Automatically resolves whether the skill is installed at `.agents/skills/xtts-v2-tts/scripts/check-xtts-v2-tts.mjs`, `.claude/skills/xtts-v2-tts/scripts/check-xtts-v2-tts.mjs`, or `.cursor/skills/xtts-v2-tts/scripts/check-xtts-v2-tts.mjs`.)*

## Architecture & Implementation Rules

### 1. Speaker Latent Caching & Reference Audio Quality Gates
- Extract `gpt_cond_latent` and `speaker_embedding` once via `model.get_conditioning_latents(audio_path=...)` and cache them per speaker profile hash instead of re-encoding reference WAV files on every utterance.
- Gate reference speaker audio strictly to `6-12 seconds` of clean, dry, mono speech (no reverb, background music, or overlapping voices) so XTTS-v2 voice cloning stays natural and artifact-free.
- Validate the target ISO-639-1 language code against XTTS-v2's supported 17-language set (`en`, `es`, `fr`, `de`, `it`, `pt`, `pl`, `tr`, `ru`, `nl`, `cs`, `ar`, `zh-cn`, `hu`, `ko`, `ja`, `hi`) before running autoregressive decoding.

### 2. Punctuation-Aware <=250-Char Chunking & Artifact-Free 24 kHz Stitching
- Split narration strictly below XTTS-v2's `MAX_CHUNK_CHARS = 230` safe ceiling (well under the 250-char English / 400-step autoregressive cliff) along sentence or clause boundaries so endings never cut off or loop.
- Apply short linear edge micro-fades (`10ms`) and natural inter-sentence silence padding (`180ms` at `24000 Hz`) when concatenating chunks so sentence transitions breathe cleanly without clicks.
- Peak-normalize stitched 24 kHz waveforms to `-1.0 dBFS` before int16 WAV/PCM serialization and write atomically via `os.replace()`.

### 3. Reference Pattern (`src/speech/xtts_v2_synthesizer.py`)

```python3
from __future__ import annotations

from dataclasses import dataclass
import hashlib
from pathlib import Path
import re
from typing import Any

SAMPLE_RATE_HZ = 24000
MAX_CHUNK_CHARS = 230
SUPPORTED_LANGUAGES = frozenset(
    {"en", "es", "fr", "de", "it", "pt", "pl", "tr", "ru", "nl", "cs", "ar", "zh-cn", "hu", "ko", "ja", "hi"}
)
SENTENCE_SPLIT_RE = re.compile(r"(?<=[.!?])\s+")


@dataclass(frozen=True)
class SpeakerLatents:
    speaker_hash: str
    gpt_cond_latent: Any
    speaker_embedding: Any


def chunk_tts_text(text: str, max_chars: int = MAX_CHUNK_CHARS) -> list[str]:
    normalized = re.sub(r"\s+", " ", text).strip()
    if not normalized:
        return []
    chunks: list[str] = []
    for sentence in SENTENCE_SPLIT_RE.split(normalized):
        if len(sentence) <= max_chars:
            chunks.append(sentence)
            continue
        current: list[str] = []
        for word in sentence.split(" "):
            if current and len(" ".join((*current, word))) > max_chars:
                chunks.append(" ".join(current))
                current = [word]
            else:
                current.append(word)
        if current:
            chunks.append(" ".join(current))
    return chunks


class XttsV2Synthesizer:
    def __init__(self, model: Any) -> None:
        self._model = model
        self._latent_cache: dict[str, SpeakerLatents] = {}

    def get_or_cache_latents(self, reference_wav: Path) -> SpeakerLatents:
        digest = hashlib.sha256(reference_wav.read_bytes()).hexdigest()[:16]
        if digest not in self._latent_cache:
            gpt_cond_latent, speaker_embedding = self._model.get_conditioning_latents(audio_path=[str(reference_wav)])
            self._latent_cache[digest] = SpeakerLatents(digest, gpt_cond_latent, speaker_embedding)
        return self._latent_cache[digest]

    def synthesize_script(self, text: str, language: str, reference_wav: Path) -> list[float]:
        if language not in SUPPORTED_LANGUAGES:
            raise ValueError(f"Unsupported XTTS-v2 language: {language!r}")
        latents = self.get_or_cache_latents(reference_wav)
        pause, pcm = [0.0] * int(SAMPLE_RATE_HZ * 0.18), []
        for idx, chunk in enumerate(chunk_tts_text(text)):
            out = self._model.inference(
                text=chunk, language=language, gpt_cond_latent=latents.gpt_cond_latent,
                speaker_embedding=latents.speaker_embedding, temperature=0.65, repetition_penalty=5.0,
            )
            if idx > 0:
                pcm.extend(pause)
            pcm.extend(float(s) for s in out["wav"])
        return pcm
```

## XTTS-v2 TTS Workspace & Architecture Baseline Check (Baseline CLI)

When implementing, refactoring, or auditing XTTS-v2 TTS modules, use the bundled read-only workspace inspector to inspect `pyproject.toml`, `requirements.txt`, target `*.py` files, and XTTS-v2 TTS architectural gates (`sha256SpeakerLatentCache`, `punctuationAware230CharChunker`, `native24kHzPauseStitchingAndPenalties`, `noOversizedXttsChunkCharsHygiene`) before modifying files:

```console
node .agents/skills/xtts-v2-tts/scripts/check-xtts-v2-tts.mjs --json
```

*(If loaded from `.cursor/skills/xtts-v2-tts` or `.claude/skills/xtts-v2-tts`, run the corresponding `scripts/check-xtts-v2-tts.mjs` path from the workspace root.)*

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON workspace diagnostics (`xttsV2PyprojectReady`, `targetFilesFound`, `sha256SpeakerLatentCache`, `punctuationAware230CharChunker`, `native24kHzPauseStitchingAndPenalties`, `noOversizedXttsChunkCharsHygiene`, `strictPassed`, `recommendations`) |
| `--strict` | Exit with code 1 if `xttsV2PyprojectReady`, `targetFilesFound`, `sha256SpeakerLatentCache`, `punctuationAware230CharChunker`, `native24kHzPauseStitchingAndPenalties`, or `noOversizedXttsChunkCharsHygiene` fail (supported alone or combined with `--json` / `--schema`) |
| `--schema` | Print resolved XTTS-v2 TTS manifest inventory, matched files per gate, and anti-pattern diagnostics |
| `--cwd <dir>` | Inspect a target workspace directory instead of the current working directory |

## Implementation Workflow

1. Validate clean 6-12s reference WAV recordings, target ISO language code, and text-normalization rules before deploying XTTS-v2 workers. Run `node .agents/skills/xtts-v2-tts/scripts/check-xtts-v2-tts.mjs --json` from the workspace root to inspect active workspace baseline settings in one read-only pass.
2. Implement composable changes following `references/architecture-rules.md`.
3. Add or update deterministic tests covering nominal paths, boundary conditions, and failure states.
4. Verify workspace baseline invariants with `node .agents/skills/xtts-v2-tts/scripts/check-xtts-v2-tts.mjs --strict` and walk through `references/verification-checklist.md` before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
