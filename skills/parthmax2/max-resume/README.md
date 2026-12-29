# max-resume

A [Claude Code](https://claude.com/claude-code) skill that turns your scattered work into fact-checked, tailored resumes and ready-to-send applications.

It works for any field: engineering, design, product, data, research, marketing, sales and more. It reads your resume and your actual work (code, case studies, papers, launches), interviews you for the numbers and stories that matter, builds a sourced career profile, writes LaTeX resumes for each role family, then tailors one per job, checks every claim, scores it and keeps improving it until it passes. It also prepares the application text and tracks every application.

**Its rule: every line on the resume must trace to evidence you can defend in an interview.**

## What it does

```
PHASE A  Build evidence (once)     Intake → Discover → Triage ✋ → Project dossiers → Interview → profile.json ✋
PHASE B  Masters (once)            Role-family master resumes + job-site profile text ✋
PHASE C  Per job (5–10 min)        Posting → Tailor → Audit/score loop → Application kit → Tracker
PHASE D  Maintain                  Refresh stats & links, add new work, log interview questions
```

✋ = it stops for your approval. A wrong fact approved here would spread into every resume.

- **Discover:** finds your public work in the right places for your field, with current stats and dead links. For engineers that means repos, packages and models; for designers, Behance, Dribbble and case studies; for researchers, Scholar and ORCID; for everyone, launches, articles, talks and awards.
- **Work dossiers:** one Markdown file per key piece of work, separating what was delivered from what was claimed. For code it reads the code, not just the README. For example, it flags a README that mentions Redis when the code never imports it.
- **Interview:** asks you short, specific questions about ownership, metrics and what broke, and turns the answers into facts and STAR stories.
- **profile.json:** your single source of truth. Every fact has a source and a status (`verified`, `stated`, `pending`, `forbidden`, `conflict`).
- **Resumes:** one-page LaTeX resumes, compiled to PDF. They're checked for claims you can't back up, keyword coverage, filler phrases and dead links, and must score at least 85/100 on a rubric.
- **Application kit:** a note naming the company's product, form answers, salary guidance, a referral message, a follow-up and interview prep.
- **Tracker:** a CSV of every application, with follow-up reminders.

It never submits applications or messages anyone for you.

## Install

Copy this folder into your skills folder and restart Claude Code:

- macOS and Linux: `~/.claude/skills/max-resume`
- Windows: `%USERPROFILE%\.claude\skills\max-resume`

To use it with the job search, Telegram approvals and form filling, get the whole [JobHunt](https://github.com/parthmax2/JobHunt) project.

Then, in Claude Code, type `/max-resume`, or just ask:

- "Build my career profile from my resume and my GitHub `<handle>`"
- "Make the best resume for this job: `<link>`"
- "Tailor my resume to these three postings and write the application notes"
- "Refresh my profile and tell me what changed"

## Settings

At the start it asks for (or defaults) the page limit, pass score, paper size (A4 or Letter), language, date format, currency, template and which links go in the header. These are stored in your profile, so nothing is hardcoded.

## Tools it uses

`SKILL.md` includes a table matching each task to the best tool, with a fallback for each: web search for finding profiles, web fetch or a browser for postings, `gh` or the GitHub API for repos, registry APIs for packages, parallel subagents for dossiers, a question tool for approvals, and the bundled scripts for builds and checks. When a site blocks automated reading, it asks you to paste the text instead of guessing.

## Requirements

- Python 3.9+. The `pypdf` package is optional but improves PDF checks.
- A LaTeX engine to compile PDFs. [tectonic](https://tectonic-typesetting.github.io) is recommended because it's a single binary that downloads only what it needs. MiKTeX and TeX Live also work.
- Optional: the `gh` CLI for faster GitHub lookups.

## Scripts

| Script | What it does |
|---|---|
| `scripts/scan_repo.py <repo>` | Collects countable facts: languages, tests, CI, releases, commit span and authors. It also flags README claims and declared dependencies that never appear in the code. |
| `scripts/validate_profile.py profile.json` | Checks structure and statuses, and lists pending facts, conflicts and open questions. |
| `scripts/check_resume.py resume.tex --keywords kw.txt --forbid "A,B"` | Reports keyword coverage, bullets without numbers, filler, absolute claims and forbidden names. |
| `scripts/check_links.py <file or urls>` | Reports dead or unresolvable links. Sites that block bots are marked "check by hand". |
| `scripts/build_pdf.py resume.tex` | Compiles with tectonic, xelatex, pdflatex or lualatex, and enforces the page limit. |
| `scripts/tracker.py add/update/list/due` | Tracks applications in a CSV with follow-up dates. |

## Your data

All your data lives in a workspace folder (default `./career/`) on your machine. It includes your private profile, so **don't commit it to a public repo**. The included `.gitignore` already excludes it. If you want a public profile, ask the skill for a redacted export.

## Layout

```
max-resume/
├── SKILL.md                 workflow Claude follows
├── assets/resume_template.tex
├── references/              detailed guides, loaded when needed
│   ├── web-crawl.md  project-dossier.md  interview.md  profile-schema.md
│   ├── writing-rules.md  rubric.md  application-kit.md
└── scripts/                 build and check tools (standard library only, pypdf optional)
```

## Licence

MIT
