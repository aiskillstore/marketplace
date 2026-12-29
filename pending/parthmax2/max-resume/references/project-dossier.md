# Work dossier template

One file per key piece of work: `projects/<slug>.md`. "Project" means anything the person did that could earn a resume line: a codebase, a product launch, a design case study, a campaign, a paper, a deal, a process they changed, a course they built. Write it so that someone who has never seen the work understands what it is, what the person did, and which claims are safe to put on a resume. Depth beats length (1–3 pages).

```markdown
# <Work title>

**One line:** what it is and who it was for.
**Type:** code | product | design | research | writing | campaign | sales/deal | operations | teaching | other
**Context:** employer/client (hidden?) | open source | freelance | academic | personal | team of N
**Links:** repo · live product · case study · paper · article · demo   (mark dead links)
**Period:** start → end
**Person's role:** sole owner | lead | contributor, and exactly what they owned

## What it was
The problem, who it served, what happened end to end, in plain language.

## How it was done
The approach, tools and methods, notable decisions and trade-offs. For code: architecture and stack with where each is actually used. For design: research, iterations, constraints. For business work: the plan, stakeholders, what they changed.

## Evidence (countable, with source)
| Metric | Value | Source | Checked |
|---|---|---|---|
| e.g. Tests | 180 test functions | scan_repo.py | 2025-04-02 |
| e.g. Conversion | +12% sign-ups over 6 weeks (A/B test) | person; analytics screenshot | 2025-04-02 |
| e.g. Citations | 41 | Google Scholar | 2025-04-02 |
| e.g. Revenue | ₹1.2 Cr pipeline closed | person (stated) | 2025-04-02 |

## Claim check
What existing resumes, READMEs, portfolios or case studies claim versus what the evidence shows.
| Claim | Where claimed | Evidence | Verdict |
|---|---|---|---|
| "Uses Redis caching" | README | never imported in code | not supported |
| "Led the redesign" | portfolio | person: led research, not visual design | soften to "led research for" |

## Resume material
- 2–4 candidate bullets (verb + what + how + result), each tagged with the evidence rows it relies on.
- Keywords this work legitimately supports.
- Which target roles it helps (and which it doesn't).

## Questions for the person
Specific questions that would strengthen or correct the above.
```

## How to investigate, by kind of work

**Code.** Run `scripts/scan_repo.py <path>` (languages, tests, CI, releases, commit span, authors, README claims and declared dependencies that never appear in code). Read the README, then confirm each claim in the entry point and core modules. Check CI results, release history, open issues on featured work, and authorship (`git log`, AUTHORS, `__author__`, licence headers); if code was derived from another project, note it and suggest attribution. For team repos, write the person's part, not the team's.

**Products and launches.** Use the live product, launch pages, changelogs, public metrics, press. Separate what shipped from what was announced.

**Design.** Read the case study, compare with the shipped product, identify the person's role in research, interaction and visual design, and any measured outcome (usability results, conversion, adoption).

**Research and writing.** Read the work; collect venue, date, co-authors and the person's contribution, citations or reach.

**Business, sales, operations, marketing.** Usually private: build the dossier from the person's account and any documents they share, mark facts `stated`, and ask how each number was measured and over what period.
