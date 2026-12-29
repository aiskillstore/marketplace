# Writing rules

## Fact ledger

The ledger is `profile.json` itself (see `profile-schema.md`): every fact has a source and status. When you need a quick view during a resume round, this table shape is a useful summary of the facts a draft uses:

| id | fact (exact wording or number) | source | status | notes |
|----|-------------------------------|--------|--------|-------|
| F1 | Checkout service handled 40,000+ orders/day | profile.json experience[0].highlights[0] | verified | team-level result |
| F2 | 94% task completion rate | profile.json; candidate 2025-04-02 | stated | team-level figure; don't credit to one feature |
| F3 | First-audio latency | profile.json | pending | do not use |
| F4 | Client name "Acme" | candidate | forbidden | say "a real estate developer" |

Rules:
- Quote numbers exactly as the source gives them. If two sources differ, that's a `conflict` row with both values.
- Record what a number measures when known. A number nobody can define is a liability in interviews.
- Record team size or scope for team results.
- Public evidence (stars, downloads, test counts, release dates) gets the URL and the date checked.

## Bullets

Pattern: **verb + what + how + result.** Lead with the strongest part.

- Good (engineering): "Cut checkout latency from 1.8 s to 600 ms by moving price lookups to a Redis cache."
- Good (design): "Redesigned onboarding from 7 screens to 3 after 12 user interviews, raising week-1 activation from 31% to 44%."
- Good (sales): "Closed 14 mid-market accounts worth ₹1.2 Cr ARR in FY24, 130% of quota."
- Weak: "Worked on various features using different technologies."

Guidance:
- Specific verbs: built, led, designed, shipped, cut, raised, replaced, automated, migrated. Avoid "helped", "worked on", "responsible for", "involved in", "utilized", "leveraged".
- One idea per bullet; split if you need "and also".
- Numbers: scale (users, customers, requests, students, budget), speed (latency, cycle time), quality (accuracy, conversion, satisfaction, error rate), money (revenue, cost saved), time saved, before/after. Use the ledger's exact figure and unit.
- Put tools in context ("A/B-tested pricing pages in Optimizely", "tool-calling agents for CRM actions"), not as a trailing list.
- Past tense for past roles; present or past consistently for the current role.
- No first person, no "I".
- Two lines is the target, three is the ceiling.

## Headline and summary

- Headline: target role title + 2–4 specialties in the posting's language.
- Summary: 2–3 lines, the three strongest proofs (scale, ownership, public work). No adjectives about character ("passionate", "hard-working", "results-driven").

## Skills

- Group into 3–5 labelled lines. Lead each line with what the target asks for.
- Only list what the bullets or verified projects prove. Drop anything the candidate would struggle to discuss for five minutes.

## Projects

- Prefer public, verifiable work: published packages, repos with tests and CI, live demos. Include the link and the strongest verifiable stat (tests, downloads, stars, users).
- Label honestly: "unofficial", "prototype", "hackathon team project (my part: …)".
- Drop early or toy projects for experienced-role targets unless they fill a specific gap.

## Experience shortfalls

When the posting asks for more years than the candidate has, don't stretch dates or relabel roles. Make the relevant experience easy to see (accurate dates, contract and freelance work labelled), and let the strength of shipped work carry it. Mention the gap honestly in a note or cover letter if the person wants to.

## Layout (learned from a strong master resume)

- **Bold results, not tools:** one or two numbers per bullet. It gives a skimming recruiter a path down the page.
- **One win per bullet.** Two achievements in one bullet hide the second.
- **Say what each project is** beside its name ("ghostrun, LLM testing in CI").
- **Group skills under short labels.** One long list is hard to scan.
- **Links:** print full addresses in the header. In projects use short, underlined, clickable labels ("GitHub", "PyPI", "Live demo").
- **Keep the company name out of bold,** so title, company and date stay distinct and never collide.
- **Font:** Charter. It is sturdier on screen than Latin Modern. Avoid fonts that turn plain hyphens into special ones, because keyword scanners can miss the word; check by copying text out of the PDF.
- **Facts carry their own emphasis:** a profile fact may have `"bold": ["exact phrase"]`, and a project a `"tagline"`.

## Things never to do

- Invent or round up metrics, employers, titles, dates, degrees or certifications.
- Use a metric the source marks as pending or unconfirmed.
- Name anything the person asked to keep private.
- Copy the job description's wording for skills the candidate doesn't have.
- Shrink fonts below 10pt or margins below ~0.5in to hit one page; cut content instead.
