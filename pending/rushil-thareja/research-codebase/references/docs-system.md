# The doc system

Few docs, each with one job, and an order of authority so agents never have to guess which wins.

| Doc | Job | Loaded |
|---|---|---|
| `CLAUDE.md` (+ `AGENTS.md` symlink) | Short rules and the finish checklist | Every session, automatically |
| `docs/approach.md` | **Source of truth**: what is being built and how | `@`-imported from CLAUDE.md |
| `docs/coding_guidance.md` | How code is written | `@`-imported |
| `docs/code_organisation.md` | Where files go; guard and maps | `@`-imported |
| `docs/compute_and_experiments.md` | Spending and running experiments safely | `@`-imported |
| `docs/context.md` | Product/research background, the lead's steers | Read on demand; approach wins |
| `docs/decisions/YYYY-MM-DD-topic.md` | Why something changed | On demand |
| `sources/README.md` | Origin of every frozen copy | On demand |
| `README.md` | For humans: the tree, how to navigate, commands | On demand |
| `experiments/RESULTS.pdf` | Every result, newest first | Generated |

## CLAUDE.md

Keep it short (long files are followed less reliably). Sections: `@` imports of the core docs; one
line naming the source of truth and its conflict rule; reply style; repo rules; workspace rules
(read-only `sources/`, style, approvals, data, secrets); "Before finishing" command block. Template in
`templates/CLAUDE.md`. Put the user's reply-style preference here too.

## docs/approach.md

The single place that says what is true now. Header: last updated, status, which doc it overrides.
Sections, in this order:
1. The approach in brief (5 numbered lines).
2. Why (the measured facts that justify the key choice).
3. Units / data model.
4–8. How each stage works; the models and where they run.
9. Estimates (cost, time), labelled as estimates.
10. Comparisons to run while building.
11. Dataset facts measured so far.
12. Open items.
13. **Build order**: numbered steps; each is a small change with its own tests, checked before the next.
14. **Where each step lives in the code**: table step → module → state (exists / to write / later).
15. **How to work to this approach**: the invariants (e.g. "the page is the unit everywhere"),
    "settings live in config", "log every raw score", "closing an open item = decision file + update here".

Mark undecided items "proposed". When results overturn the design, rewrite the doc (don't append
history: that's what decisions and git are for) and update the date.

## Decision files

One per decision, a few bullets, dated. Template `templates/decision.md`. Written when: an open item
closes, a new package or top-level folder is approved, a method is dropped, a default model or
threshold changes. Include the numbers and the run folder that justified it, and who agreed.

## Writing style for all new docs

- Lead with the answer. Short sentences, plain words, tables over prose. No filler.
- Date every price, limit and external API detail ("checked 2026-11-23"), and say "re-check before use".
- Monochrome visuals only. Mermaid: start with `%%{init: {'theme': 'neutral'}}%%`.
- No new markdown outside `docs/decisions/` without agreement; the guard enforces it.
