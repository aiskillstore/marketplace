# Script template

Copy this structure. Keep the beat table's header row with `#` first and with `Time` and `Voiceover` columns: `scripts/time-script.mjs` uses them. Other headers and all content follow the user's language (if you translate `Time` and `Voiceover` too, pass `--time-col 2 --vo-col 6` to the timer).

Mark silent beats with `[hold Ns]` in the Voiceover cell, for example `[hold 2s] (no voice, reveal)`. A beat with words and a hold uses whichever is longer.

```markdown
# TikTok script: [title]

| Format | Target length | Estimated length | Pace | Goal |
| --- | --- | --- | --- | --- |
| [Story time / Tutorial / ...] | [e.g. 40–50 s] | [from the timer] | [e.g. 165 wpm] | [follows / comments / saves / link in bio] |

**Payoff:** By the end, the viewer [...].
**Assumptions:** [what you assumed; "none" if nothing]

## Hook

- **Spoken:** "..."
- **On-screen text:** "..."
- **Opening shot (0–1 s):** ...

Alternates to test:
1. [type] Spoken: "..." / Text: "..." / Shot: ...
2. [type] Spoken: "..." / Text: "..." / Shot: ...

## Beat sheet

| # | Time | Beat | Visual / shot | On-screen text | Voiceover | Sound |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 0:00–0:03 | Hook | ... | ... | ... | ... |
| 2 | | Context | ... | ... | ... | ... |
| 3 | | Re-hook | ... | ... | ... | ... |
| ... | | Payoff | ... | ... | ... | ... |
| ... | | CTA / loop | ... | ... | ... | ... |

## Caption

[First line: the promise or the missing context, with searchable words]
[One or two more lines]

**Hashtags:** #... #... #... (3 to 5, specific)
**CTA:** [the one ask, as said in the video]
**Sound:** [original voice; background music type and level; business accounts: pick from the Commercial Music Library]

## Shot checklist

Grouped by setup so the creator films in one pass:
- [ ] Setup A (e.g. kitchen counter, phone on tripod at eye level): beats 1, 4, 7 ...
- [ ] B-roll: ...
- [ ] Props: ...
- [ ] Screen recordings / photos to prepare: ...

## Notes

- Placeholders to fill: [...]
- Claims to double-check: [...]
- Platform notes: [disclosure toggle, AI label, music, Creator Rewards length, if relevant]

## Next steps

- ...
```
