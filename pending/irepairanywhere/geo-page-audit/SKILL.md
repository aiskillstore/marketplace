---
name: geo-page-audit
description: Audits a web page or site for AI search readiness (ChatGPT search, Google AI Overviews and AI Mode, Perplexity, Claude, Copilot) using only evidence-graded checks, and returns a prioritized fix list. Skips the myths (llms.txt for Google, special AI schema, chunking, word counts). Use whenever someone asks why a page isn't cited by ChatGPT or AI Overviews, wants an AEO/GEO audit, asks "is my site ready for AI search", "how do I get this page cited", or shares a URL and asks what to fix for AI visibility, even if they only say "SEO for AI".
---

# GEO Page Audit

Most GEO checklists online mix real signals with myths and vendor upsells. This audit checks only what has Official or Data evidence behind it, says how sure we are about each item, and ranks fixes by payoff. The full evidence table with sources is `EVIDENCE.md` at the root of https://github.com/irepairanywhere/geo-researcher. Read it if it's available; its date tells you how current these checks are.

## Inputs

- One or more URLs (or page content if the site isn't public)
- Optional: the buyer questions this page should answer (from `geo-config.md` if it exists), the business type (local or not), competitors

If the user gives no buyer questions, infer 3 to 5 from the page and confirm them in one line before scoring.

## How to read the page

- Fetch the page as plain HTML (WebFetch or curl). If key content only appears after JavaScript runs, that's a finding: many AI crawlers don't render JavaScript.
- Fetch `/robots.txt` and `/sitemap.xml` from the same site.
- For a site-wide audit, sample the homepage, the top money pages and two or three posts. Don't audit hundreds of URLs; patterns repeat.

## Checks

Score each one **Pass**, **Fix** or **N/A**, with one line of evidence from the page. The grade in brackets is the strength of the research behind the check.

### Get into the candidate pool (do these first)

1. **AI search bots can crawl it** [Official]. robots.txt and any CDN or firewall must allow `OAI-SearchBot` (ChatGPT search inclusion), `Claude-SearchBot` and `Claude-User` (Claude), `PerplexityBot` and `Perplexity-User`, `Bingbot` (Copilot, and ChatGPT leans on Bing), `Googlebot`. Blocking `GPTBot`, `ClaudeBot` or `Google-Extended` only affects model training, not search answers; that's the owner's choice. Flag any Cloudflare-style "block AI bots" setting.
2. **Google Search Console "Generative AI" setting is Included** [Official]. A site can opt out of AI Overviews and AI Mode in Search Console since June 2026. You can't see this from outside: tell the user to check it.
3. **It ranks, or can rank, in classic search** [Data]. Most AI Overview citations come from top-10 results, and most ChatGPT citations come from pages that rank. A page with no realistic path to page one is a content or authority problem first.
4. **Content renders without JavaScript** [Practitioner, consistent with crawler docs].
5. **Sitemap includes the page with an accurate `lastmod`** [Official, Bing]. Auto-bumped dates on every page are noise.

### Get picked once retrieved

6. **Title matches the buyer's sub-questions** [Data]. In a 1.4M-prompt study, title match to the questions ChatGPT generates was the strongest citation signal. Rewrite vague titles ("Our Services") as the question or comparison a buyer types.
7. **Readable URL** [Data]. Natural-language slugs were cited more. For existing pages, only change a slug with a 301 redirect, and only if the gain is worth it.
8. **Answer first** [Practitioner, matches Bing's official guidance]. The opening lines under each main heading answer that heading directly. There's no ideal length: Google says chunking and word counts don't matter, so write for the reader.
9. **Specific, checkable substance** [Official + Data]. Real prices or ranges, numbers, named examples, original data or experience the page owns. Google's guide favors unique, non-commodity content. Flag generic filler that any competitor could have written.
10. **Fresh, with a visible updated date** [Data, vendor]. Most cited pages were updated within the last year, and Gemini leans on freshness most. Flag money pages untouched for 12+ months.
11. **Clear structure** [Official, Bing]. Descriptive headings, tables for comparisons and pricing, a short FAQ where buyers really ask follow-ups.
12. **Entity consistency** [Official + Practitioner]. Same business name, address, phone, hours and description across the site, Google Business Profile, Bing Places, the ChatGPT business profile and directories.

### Local businesses (skip if not local)

13. **Google Business Profile complete and active** [Official + Data]. Google says local businesses should rely on GBP. In a large legal study, firms in the Maps top 3 were named in AI answers 94% of the time.
14. **Bing Places and Yelp** [Data, vendor]. ChatGPT leans on Bing and Yelp for local answers and barely uses GBP.
15. **Niche directories that each engine cites** [Data, vendor]. For law firms: Super Lawyers and Justia for Google AI; Avvo, Expertise.com and Yelp for ChatGPT; FindLaw, LawInfo and Martindale for Perplexity. Other industries: find which directories show up in AI answers for your buyer prompts.
16. **ChatGPT business profile claimed** [Official, beta since Nov 2026]. It doesn't guarantee placement, but it adds a mentions and clicks dashboard.

### Off-site signals (report, don't score the page on them)

17. **Brand mentions and YouTube presence** [Data, vendor, correlation]. Branded mentions and YouTube mentions correlate with AI visibility far more than backlinks do. Note whether the brand shows up on third-party sites at all.

## Don't recommend these (current evidence says they don't help)

- **llms.txt**: Google says it doesn't use it, and a 300K-domain study found no link to citations. Fine to leave in place; not worth building.
- **Schema "for AI"**: Google says AI features need no special schema, and a controlled study found no citation lift. Keep schema for rich results and entity hygiene only.
- **Chunking content or hitting a word count**: Google says neither is needed.
- **One near-duplicate page per query variation or city**: Google calls this ineffective and against spam policy. City pages need real local substance or shouldn't exist.
- **Self-promotional "best X" lists ranking yourself first**: practitioner reports show these losing visibility.
- **Hidden text or instructions aimed at AI crawlers**: spam risk, no evidence it works.

If the user asks for one of these, say what the evidence shows and let them decide.

## Output

```
# GEO audit: <page or site> (<date>)

Buyer questions checked: ...

## Top fixes (do these first)
| # | Fix | Why (evidence grade) | Effort | Expected payoff |

## All checks
| Check | Result | Evidence from the page |

## Skip list (myths you might hear about)

## Measure after fixing
- Search Console Generative AI report, Bing AI Performance report, ChatGPT business profile dashboard, and a visibility re-check of the buyer prompts in 2 to 4 weeks
```

Rank fixes: crawl and access blockers first, then title and answer-first rewrites on pages that already rank on page one or two, then freshness and substance, then local and off-site.

## Guardrails

- Quote what you saw on the page as evidence; never guess at content you didn't fetch.
- Don't change the site from this skill. Suggest exact new titles or opening lines, and let the user apply them.
- Say "untested" for anything Practitioner-graded. GEO is young.
