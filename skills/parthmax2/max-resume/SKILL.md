---
name: max-resume
description: End-to-end job-application engine for any profession. Gathers a person's evidence (resume, code, designs, writing, research, product and business results, public profiles), writes a dossier per key piece of work, interviews them for ownership, numbers and stories, builds a sourced profile.json, writes role-family master resumes in LaTeX, then for each job link produces a tailored, fact-checked, scored resume plus an application kit, and tracks every application. Use it whenever someone wants to build or update a career profile, document their work for job hunting, rewrite/tailor/improve/fact-check/rate a resume or CV, make "the best resume" for a job link or description, prepare applications for several roles, write application answers, cover notes or referral messages, or track job applications, even if they don't name max-resume.
license: MIT
metadata:
  author: Saksham Pathak (https://github.com/parthmax2)
---

# max-resume

Build the person's evidence once, write role-family masters once, then apply to each job quickly and consistently. Truth comes before polish everywhere: a resume that reads well but holds one claim the person can't defend in an interview is worse than a plainer one, so every claim traces to evidence, and the person approves the evidence before it spreads into resumes.

It works for any field (engineering, design, product, data, research, marketing, sales, operations, finance, healthcare, education, and so on): the stages are the same, only the kinds of evidence differ. Never assume the person is a software engineer; find out at intake.

```
PHASE A  Build evidence (once)     1 Intake → 2 Discover → 3 Triage ✋ → 4 Dossiers → 5 Interview → 6 profile.json ✋
PHASE B  Masters (once)            7 Role-family master resumes + job-site profile text ✋
PHASE C  Per job (5–10 min each)   8 Posting → 9 Tailor from closest master → 10 Audit/score loop → 11 Application kit → 12 Tracker
PHASE D  Maintain                  13 Refresh evidence, add new work, log interview questions
```

✋ = stop and get the person's approval before continuing; a wrong fact approved here spreads into every resume.

The skill is self-contained: `assets/` (LaTeX template), `scripts/` (build and check tools), `references/` (guides, read when a step points to them). Scripts need Python 3.9+ (`pypdf` optional); PDFs need a LaTeX engine (tectonic recommended; `scripts/build_pdf.py` explains if none is found).

## Tools: what to use for what

Use the best tool available in the session, and fall back gracefully. If a source is blocked or needs a login, say so and ask the person to paste the text: never guess at content you couldn't read.

| Task | Best tool | Fallback |
|---|---|---|
| Questions, approvals at ✋ | a structured question tool if available (e.g. AskUserQuestion) | a short numbered list in chat |
| Read resumes, PDFs, DOCX, images of work | the file-reading tool (reads PDFs and images directly) | `pypdf` / `python-docx` via shell |
| Find public profiles and mentions | web search (name + handle + field keywords) | ask the person for links |
| Read pages: job postings, portfolios, profiles | web fetch | browser automation for JavaScript-heavy pages (Ashby, Workday, LinkedIn); else ask for pasted text |
| Code hosts | `gh api` / `glab` CLI | public REST APIs via web fetch (`api.github.com/users/<u>/repos`) |
| Package, model, app stats | registry APIs via web fetch (PyPI JSON + pypistats, npm registry + downloads API, crates.io, Hugging Face API, app stores) | the public web page |
| Countable facts about local code | `scripts/scan_repo.py` | reading the repo by hand |
| Several independent dossiers or crawls | parallel subagents, one per project or source, each writing its own file | one at a time |
| Profile edits | precise edit tool for a few fields; a short script for many; back up first | — |
| Build, check, track | shell running the bundled `scripts/` | — |
| Look at the compiled resume | the file-reading tool on the PDF | extract text with `pypdf` |

## Settings (ask at intake, store in profile.json → settings)

| Setting | Default | Notes |
|---|---|---|
| workspace | `./career/` | all private output lives here |
| page limit | 1 (2 for 10+ years or academic CVs) | |
| pass score | 85 | see `references/rubric.md` |
| paper | A4 (Letter in US/Canada) | |
| language | the posting's language | write the resume in it; keep proper nouns |
| date format | `Mon YYYY` | |
| currency and pay format | from the posting's country | e.g. LPA in India, annual USD in the US |
| template | `assets/resume_template.tex` | the person's own LaTeX is fine; keep their layout |
| header links | chosen from what they have | GitHub for engineers, portfolio for designers, Scholar for researchers, LinkedIn for most |
| output formats | LaTeX + PDF | add DOCX or plain text on request |

## Workspace

```
career/
├── profile.json          source of truth; every fact has source + status
├── projects/<slug>.md    dossier per key piece of work (code, design, campaign, paper, deal…)
├── footprint.md          public-presence findings, conflicts, fixes for the person
├── questions.md          open questions, kept current
├── stories.md            interview stories built in step 5
├── masters/<family>/resume.tex|.pdf
├── jobs/<company>-<role>/  jd.md target.md keywords.txt resume.tex resume.pdf scorecard.md kit.md prep.md
└── tracker.csv
```

If the workspace exists, read `profile.json` and `tracker.csv` first and continue from where things stand. Back up `profile.json` (`profile.backup-<date>.json`) before any change. Never commit or publish the workspace; it holds private data. For a public profile, make a redacted export.

## Working with job-hunt

If `data/<person>/profile.json` exists beside this folder, that folder is the workspace: use it instead of `./career/`, and don't create a second profile. Keep its `jobSearch` section.
- **Tracking:** use `python job-hunt/scripts/jh.py job <person> <job> <status>` instead of `tracker.py`, so the dashboard and Telegram bot stay correct. Only the person's word makes a job `applied`.
- **Start from the queue:** jobs marked `wanted` are the ones the person asked to prepare.
- **Outreach:** job-hunt writes messages to people; `kit.md` here covers the form, the note and salary.

## Phase A: Build evidence

**1. Intake.** In one message, ask for what you can't find yourself: field and target role families; current resume(s) and LinkedIn text; links and handles where their work is visible; work that isn't public, described in plain words; privacy rules (employer/client names to hide, internal code names, unconfirmed numbers, links not to show); and the settings above. Record privacy rules in `profile.json → rules` and settings in `profile.json → settings` immediately.

**2. Discover.** Follow `references/web-crawl.md`, choosing sources by field (code hosts for engineers, Behance/Dribbble for designers, Scholar/ORCID for researchers, Kaggle for data people, app stores, publications, talks, press, awards, licences). Collect current, checkable stats and run `scripts/check_links.py` on everything found. Discover before writing dossiers so you know the whole body of work before choosing what to study.

**3. Triage ✋.** Rank all work by value for the target roles: real users or business results, depth, public proof, recency, the person's ownership. Propose 5–8 for full dossiers, a short note for the next tier, and skip the rest (forks, coursework, unfinished or joke items). Get the person's OK.

**4. Dossiers.** Write `projects/<slug>.md` per `references/project-dossier.md`. Investigate according to the kind of work: for code run `scripts/scan_repo.py` and read the code; for designs read the case study and the shipped product; for writing and research read the piece and its citations or reach; for business work rely on documents and the person's account. Every dossier separates what was delivered from what was planned or claimed, with a claim-check table. Independent dossiers can run in parallel.

**5. Interview.** The best material usually comes from the person. Follow `references/interview.md`: batch 5–8 questions per round, most valuable first, on ownership, what numbers measure, what went wrong and how they fixed it, and privacy limits. Answers become facts (`stated`) and STAR stories in `stories.md`.

**6. profile.json ✋.** Build or update it per `references/profile-schema.md`: every fact has `source` and `status` (`verified`, `stated`, `pending`, `forbidden`, `conflict`). Better new evidence updates the profile with source and date; worse or contradicting evidence becomes `conflict` and goes into `questions.md`; nothing is silently overwritten. Run `scripts/validate_profile.py`. Show a short summary (key facts, conflicts, pending items) and get approval.

## Phase B: Masters

**7.** Write one master resume per role family (typically 2–3) from the template and `references/writing-rules.md`, each run through the audit/score loop (step 10) against that family's common requirements; if the person can share 2–3 representative postings, use them. Also draft job-site profile text (headline, short bio, about, skills) consistent with the masters. Get approval ✋.

## Phase C: Per job

**8. Posting.** Fetch the link (or take pasted text) into `jobs/<company>-<role>/jd.md`: title, location/mode, years, pay, must-haves, nice-to-haves, how to apply, form fields. In `target.md`, list what they value in their own words and map each requirement to profile facts: strong / partial / gap. Save `keywords.txt` (one per line; `a|b` = either form counts). Gaps are reported, never invented over.

**9. Tailor.** Copy the closest master and change emphasis: headline in the posting's language, reorder and reselect bullets, swap in the most relevant work, mirror terms the profile backs. Tailoring changes emphasis, never facts.

Choose the evidence before writing. In `target.md`:
1. Name the company's main problem in one sentence, from the posting.
2. Pick the **lead proof**: the one piece of work closest to that problem. It goes in the top third of the page.
3. Pick two supporting proofs that cover different must-haves. Cut or shorten what supports none.
4. For each lead bullet, state the result and what it's compared with. If the profile has no comparison, ask; don't imply one.
5. Name the likeliest reason for rejection (level, location, a missing skill) and answer it honestly on the page or in the note.
6. Put experience above projects when it's relevant to the role, including long internships.

**10. Audit and score loop.** On every draft:
- claim audit: each sentence traces to a profile fact; numbers match exactly (watch drift such as "16"→"16+", "co-built"→"built", "pilot"→"launched"); nothing `pending`, `forbidden` or `conflict`;
- `python scripts/check_resume.py resume.tex --keywords keywords.txt --forbid "<rules.forbiddenTerms>"`;
- `python scripts/build_pdf.py resume.tex --max-pages <setting>`, then look at the PDF;
- interview test: the profile must answer the obvious follow-up to the 3 strongest claims;
- score with `references/rubric.md` into `scorecard.md`.
Pass = score ≥ the pass setting, no blocking issue, page limit met, links live. Fix the biggest deductions and repeat (keep `-v1`, `-v2`). Stop at pass, after 4 rounds, or when only missing information would help; then ask.

**11. Application kit.** Write `kit.md` per `references/application-kit.md` (note naming the company's product, form answers, salary guidance in the posting's currency, referral message, follow-up) and `prep.md` (likely questions with answers from `stories.md`).

**12. Tracker.** `python scripts/tracker.py add …` records the application; the person updates status (`update`); `due` lists follow-ups. You prepare everything; submitting, posting and messaging are the person's actions, never yours.

## Phase D: Maintain

**13.** On request, or when a session starts and the last check is old: re-run discovery for new work, stats and dead links; update `profile.json` (better → update, worse → conflict); flag resumes whose numbers are now stale; take new work through steps 4–6. After interviews, add the questions asked to `stories.md`.

## Reporting to the person

After each step, say briefly what was produced (paths), what's new, and the 1–3 questions that most affect quality. List fixes they should make themselves (dead links, outdated portfolio numbers, public files leaking private data, broken demos).
