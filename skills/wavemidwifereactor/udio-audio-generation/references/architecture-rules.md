# Udio Audio Generation — Detailed Architecture Guide (Python / Udio Extension Equal-Power Crossfading & 48 kHz EBU R128 Mastering)

## 1. Equal-Power Raised-Cosine Crossfading & Phase-Safe Splicing

- Splice Udio extension boundaries using equal-power cosine/sine gain curves (`cos(t * pi/2)` fade-out paired with `sin(t * pi/2)` fade-in) rather than linear ramps, preventing audible `-3 dB` center-of-fade volume dips.
- Remove DC offset (`mean` subtraction or `highpass=f=20`) before crossfading and limiting so low-frequency bias never wastes headroom or causes splice clicks.
- Align extension splice windows strictly to matching sample rates (`48000 Hz`) and channel counts (stereo float32 internal headroom) before quantizing final delivery files.
- Keep crossfade windows tight (`25ms`-`80ms`) on transient-heavy drum tracks to avoid flamming double-hits, and widen to `150ms`-`300ms` on ambient pads or sustained strings.
- When remixing separated Udio stems, verify sum-of-stems peak headroom (`<= -3.0 dBFS`) prior to master bus limiting so vocal clarity survives mastering.

## 2. Streaming Loudness Normalization & 24-Bit Archival Export

- Master final full-length tracks with FFmpeg `loudnorm=I=-14.0:TP=-1.0:LRA=7.0` at `48000 Hz` (`pcm_s24le` archival WAV plus optional 256k AAC web derivative) to meet streaming loudness norms without squashing dynamic transients.
- Measure integrated loudness and true peak with an initial `print_format=json` analysis pass on production releases, feeding measured parameters into a linear second pass for minimal pumping.
- Enforce bounded finite sample values (`[-1.0, 1.0]` clamped) and atomic `.tmp.wav` promotion so interrupted mastering runs never leave truncated audio assets.
- Preserve 48 kHz master files for video pipelines (YouTube, Shorts, Reels) to avoid double-resampling artifacts between 44.1 kHz music and 48 kHz video timelines.
- Store prompt seed, extension context length, and measured LUFS/LRA metrics alongside each mastered asset for repeatable release QA.
