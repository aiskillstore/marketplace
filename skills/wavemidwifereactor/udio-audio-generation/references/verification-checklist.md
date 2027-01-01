# Udio Audio Generation — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] Extension boundary splicing uses equal-power `cos`/`sin` gain curves with DC-offset removal and sample clamping.
- [ ] Mastering chain enforces subsonic high-pass (`22 Hz`), EBU R128 `loudnorm` (`-14.0 LUFS`, `-1.0 dBTP`), and `48000 Hz` `pcm_s24le` WAV output.
- [ ] Output writes to `.tmp.wav` and promotes atomically via `os.replace()` with cleanup in `finally`.

## 2. Runtime & Reliability Verification

- [ ] Unit test verifies equal-power crossfade of identical unit-amplitude sine buffers maintains flat RMS energy without a -3 dB dip.
- [ ] Loudness meter (`ebur128` filter) confirms mastered WAV measures within +/-0.5 LU of `-14.0 LUFS` and strictly `<= -1.0 dBTP`.
- [ ] Spectrogram inspection across every 32-second extension splice shows zero broadband click impulse.
