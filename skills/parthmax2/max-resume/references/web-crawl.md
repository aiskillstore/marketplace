# Discovery: finding the person's public evidence

Goal: find everything public that a recruiter could find, use what helps, and catch what hurts before a recruiter does. Only research the person who asked (or someone who asked for it on their own behalf), and only public information.

## Sources by field

Start with what the person gave you, then search `"<full name>"` plus their handles and field keywords. Pick the rows that fit their field; skip the rest.

| Field | Where evidence lives | What to collect |
|---|---|---|
| Everyone | LinkedIn, personal site/portfolio, company pages, press, talks, awards, licences, certifications (with credential URLs) | titles, dates, claims and numbers shown publicly, dead links |
| Software / ML / data | GitHub, GitLab, Bitbucket; PyPI, npm, crates.io, Maven, NuGet; Hugging Face; Kaggle; app stores; Stack Overflow; LeetCode/Codeforces | repos (non-fork), stars, releases, downloads, models (do they hold weights?), live demos, notebooks, medals |
| Design / UX | Behance, Dribbble, personal case studies, shipped products, design awards | case studies, the person's role in each, shipped results, appreciations |
| Product / business / ops | product launches (Product Hunt), company blog posts, case studies, press releases, public metrics | what launched, their stated role, public outcomes |
| Marketing / content / sales | published campaigns, articles, newsletters, social accounts with professional content, YouTube | reach, engagement, results stated publicly |
| Research / academia | Google Scholar, ORCID, Semantic Scholar, arXiv, conference pages, patents | publications, citations, venues, co-authors, talks |
| Writing / journalism | bylines, Medium, Substack, publications | pieces, outlets, dates |
| Regulated professions (health, law, finance, teaching) | official licence/registration registries, professional bodies | licence numbers and validity, only if the person wants them shown |

## Useful public APIs (via web fetch)

- GitHub: `api.github.com/users/<u>`, `/users/<u>/repos?per_page=100`, `/repos/<o>/<r>/releases`
- PyPI: `pypi.org/pypi/<pkg>/json`; downloads: `pypistats.org/api/packages/<pkg>/recent`
- npm: `registry.npmjs.org/<pkg>`; downloads: `api.npmjs.org/downloads/point/last-month/<pkg>`
- Hugging Face: `huggingface.co/api/models?author=<u>`, `/api/spaces?author=<u>`
- Semantic Scholar: `api.semanticscholar.org/graph/v1/author/search?query=<name>`
- Many sites (LinkedIn, X, Instagram, some job boards) block automated reading: say so and ask the person to paste what matters.

## Confirming identity

An account counts as theirs only with a link from a confirmed account, the same handle used consistently, or the same name plus matching work. Mark uncertain matches as uncertain; leave out people who merely share the name.

## What to write in footprint.md

1. Accounts found: URL, what it shows, fetched fully or via search snippet only, date.
2. New or better evidence than the profile (with source URL); apply it to `profile.json`.
3. Worse or conflicting evidence (with source URL); mark `conflict` and add to `questions.md`.
4. Inconsistencies across their own profiles: titles, dates, emails, locations, metrics.
5. Fixes for the person: dead links, stale numbers, public files leaking private data, demos or case studies with no author credit, broken builds or unanswered bug reports on featured work.

Download, view and follower counts include bots and mirrors; report them as what they are ("downloads", "views"), never as "users" or "customers".
