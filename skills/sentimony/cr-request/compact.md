# Compact Result

Show verdicts, severity counts, readiness, and what is pending; keep the complete
evidence available on demand. Follow caller-specified output requirements while
preserving the full result.

## Readiness line

The local result shows the line as `Readiness: **<state>** <mark>`, printing the math
form as is (it renders once pasted into GitHub):

1. `Ready`: `Readiness: **Ready** $\color{green}✓$`;
2. `Ready with fixes`: `Readiness: **Ready with fixes** $\color{orange}✓$`;
3. `Not ready`: `Readiness: **Not ready** $\color{red}✗$`.

The mark belongs to this local line only. The draft that a CI workflow reads keeps
`**Readiness:** <state>` with nothing else in the line; the workflow renders the mark
itself. Multi-reviewer rows carry no mark.

## Default presentation

After the trusted host archives the completed review using
[review-actions.md](review-actions.md), or the caller's specified persistence destination,
show the verdicts and severity counts in a one-row table and a `Readiness` line (form in "Readiness line"), then
identify the full review destination and state in words what is pending. Link the saved review
when the destination supports a link; otherwise identify the caller-provided destination
without inventing one. Keep full findings, target identity, evidence, set-aside items,
and gaps in the archived report. A missing or failed archive makes
the handoff `INCOMPLETE`, with the failed operation and recovery path visible.

For multiple reviewers, show one row per reviewer, with reviewer/model, effort, cost or
`unknown`, its own Intent/System/Craft verdicts and Critical/Important/Minor counts,
and a link to its full result. Preserve original IDs and provenance; differing verdicts
never collapse to an unconditional PASS. Follow those rows with readiness and the
pending statement. Each reviewer retains its complete report and identity in the stable
archive; a temporary runner path alone is incomplete.
