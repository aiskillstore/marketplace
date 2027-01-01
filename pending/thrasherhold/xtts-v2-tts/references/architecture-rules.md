# XTTS-v2 TTS — Detailed Architecture Guide (Python / Coqui XTTS-v2 Conditioning Latent Cache, Sentence Chunking & 24 kHz PCM)

## 1. Speaker Latent Caching & Reference Audio Quality Gates

- Extract `gpt_cond_latent` and `speaker_embedding` once via `model.get_conditioning_latents(audio_path=...)` and cache them per speaker profile hash instead of re-encoding reference WAV files on every utterance.
- Gate reference speaker audio strictly to `6-12 seconds` of clean, dry, mono speech (no reverb, background music, or overlapping voices) so XTTS-v2 voice cloning stays natural and artifact-free.
- Validate the target ISO-639-1 language code against XTTS-v2's supported 17-language set (`en`, `es`, `fr`, `de`, `it`, `pt`, `pl`, `tr`, `ru`, `nl`, `cs`, `ar`, `zh-cn`, `hu`, `ko`, `ja`, `hi`) before running autoregressive decoding.
- Use `temperature=0.65`, `top_p=0.85`, `repetition_penalty=5.0`, and `speed=1.0` as production defaults; excessive temperature (`> 0.85`) causes syllable hallucinations on long narration.
- Keep speaker latent tensors on CPU memory when serving dozens of voices and transfer only the active voice pair onto CUDA inside `torch.inference_mode()`.

## 2. Punctuation-Aware <=250-Char Chunking & Artifact-Free 24 kHz Stitching

- Split narration strictly below XTTS-v2's `MAX_CHUNK_CHARS = 230` safe ceiling (well under the 250-char English / 400-step autoregressive cliff) along sentence or clause boundaries so endings never cut off or loop.
- Apply short linear edge micro-fades (`10ms`) and natural inter-sentence silence padding (`180ms` at `24000 Hz`) when concatenating chunks so sentence transitions breathe cleanly without clicks.
- Peak-normalize stitched 24 kHz waveforms to `-1.0 dBFS` before int16 WAV/PCM serialization and write atomically via `os.replace()`.
- Normalize numbers, currencies, and acronyms (`$4.2M` -> `four point two million dollars`) in a deterministic text-normalization pass prior to chunking so XTTS-v2 pronounces technical figures reliably.
- Strip trailing ellipsis or stray unpaired quotes at chunk boundaries, which frequently trigger prolonged trailing breath artifacts in autoregressive TTS decoders.
