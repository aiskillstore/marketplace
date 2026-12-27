---
name: superstorm-subtitle
description: Convert local LRC and SRT tracks to one UTF-8 SRT, with exact-start bilingual grouping, line deduplication and optional timeline clipping. Use for timed text, including Chinese-language subtitle files.
---

Run the bundled `superstorm_subtitle.py` with Python 3.11 or later. Pass absolute input paths in the desired top-to-bottom order and use a new output path. A reproducible example from this directory is

```sh
python superstorm_subtitle.py examples/harbor.zh.lrc examples/harbor.en.srt -o trial.srt --strict
```

Use `--shift-ms` for a global offset (positive delays), `--duration-ms` for a known clip length and `--tail-ms` for the final LRC cue. Confirm the source time origin before shifting. Only exactly matching start times merge. An overlap shortens the earlier cue, so inspect conversational overlaps before recommending the result. Keep conflicting speakers separate if clipping would change their meaning.

Read the output and diagnostics. Report cue counts, any trimmed overlaps, discarded lines and limitations. Do not infer translation, audio sync or successful import into an editor from file generation alone.
