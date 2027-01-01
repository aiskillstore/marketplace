# AI Music Suno Prompts — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] Compiled `style` string stays strictly within `MAX_STYLE_CHARS` (`200` chars) with zero raw bracket characters or artist names.
- [ ] Every song section emits canonical bracketed metatags (`[Intro]`, `[Verse 1]`, `[Chorus]`, `[Outro]`, `[End]`) separated by blank lines.
- [ ] Meter linter flags lines exceeding the BPM-calibrated `syllablesPerBar` threshold before generation.

## 2. Runtime & Reliability Verification

- [ ] Unit tests confirm oversized style specs (> 200 chars) and out-of-range BPM values fail fast with explicit errors.
- [ ] Generated Suno tracks follow the requested section arc cleanly without singing bracketed direction cues aloud.
- [ ] Extended continuations reuse the exact compiled `style` payload to preserve instrumentation and vocal timbre.
