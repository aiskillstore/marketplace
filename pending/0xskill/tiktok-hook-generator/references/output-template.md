# Output template

Copy this structure. Keep each hook table's header row with `#` as the first cell and the four columns in this order (number, spoken line, on-screen text, opening shot); `scripts/check-hooks.mjs` reads those tables. Translate the other header cells and all content into the user's language. Use a numbered list, not a table, for the top 3, so the checker does not count them twice.

```markdown
# Hooks: [topic in a few words]

**Video payoff:** [what the viewer gets by the end, one sentence]
**Audience:** [who should stop scrolling]
**Setup:** [on camera / faceless hands / screen recording / voiceover + b-roll]
**Tension:** The viewer believes or wants [...], but actually [...].
**Assumptions:** [anything you assumed because the user did not say; "none" if nothing]

## 1. Contrarian / myth-bust

| # | Spoken first line | On-screen text | Opening shot (0–1 s) |
| --- | --- | --- | --- |
| 1 | ... | ... | ... |
| 2 | ... | ... | ... |
| 3 | ... | ... | ... |
| 4 | ... | ... | ... |

## 2. Result-first

| # | Spoken first line | On-screen text | Opening shot (0–1 s) |
| --- | --- | --- | --- |
| 5 | ... | ... | ... |

(continue numbering across groups: Question, List / number, Story, then any optional groups)

## Top 3

1. **#[n] ([type])**: "[spoken line]"
   - Scores: Clarity [1–5] · Curiosity [1–5] · Specificity [1–5] · Payoff match [1–5] · Visual pull [1–5] = **[total]/25**
   - Why it should work: [one sentence about this audience]
   - Risk: [one sentence]
2. ...
3. ...

## How to test them

- [Film the top 3 as alternative openings on the same body; which to post first and why]
- [What to look for in analytics, and what to try next if all three underperform]

## Notes

- [Placeholders the creator must fill with real numbers, any claims to double-check, anything sensitive]

## Next steps

- ...
```

A row with no spoken line (a text-only POV hook) is allowed: write `(no voice: music/sound only)` in the spoken cell rather than leaving it empty, so the checker knows it was intentional.
