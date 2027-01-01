# XTTS-v2 TTS — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] Speaker conditioning latents (`gpt_cond_latent`, `speaker_embedding`) cache by reference WAV SHA-256 hash rather than recomputing per sentence.
- [ ] Text chunker splits narration strictly under `MAX_CHUNK_CHARS` (`230`) on sentence/word boundaries with ISO language validation.
- [ ] Chunk stitching runs at native `24000 Hz` with deterministic inter-sentence pause padding and bounded decoding parameters (`temperature=0.65`, `repetition_penalty=5.0`).

## 2. Runtime & Reliability Verification

- [ ] 500-word narration renders with zero truncated endings, repeated words, or boundary clicks across chunk seams.
- [ ] Second synthesis call for the same speaker hits the latent cache and skips `get_conditioning_latents` overhead.
- [ ] Unsupported language codes raise `ValueError` immediately before invoking autoregressive decoding.
