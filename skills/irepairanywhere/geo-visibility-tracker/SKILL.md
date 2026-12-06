---
name: geo-visibility-tracker
description: Tracks whether a brand actually gets cited or mentioned when buyers ask ChatGPT, Perplexity, Gemini, Claude and Google AI Overviews, which competitors and domains win instead, and how that changes week to week, per engine. Use whenever someone asks "does ChatGPT recommend us", "are we showing up in AI answers", "AI share of voice", "who does Perplexity cite for X", wants to track AI visibility or citations over time, or wants to compare their brand to competitors in AI search.
---

# GEO Visibility Tracker

Blog posts about AI search are about everyone. This check is about you: when a buyer asks an AI engine the question that leads to a purchase, are you in the answer, and who is?

## Setup

Use `geo-config.md` if it exists (template in the `geo-researcher` skill's `templates/`; starter prompts in the repo's `prompt-packs/`). Otherwise ask once for:

1. Brand names and domains to look for
2. 5 to 15 buyer prompts, written the way a buyer would type them
3. 2 to 5 competitors
4. Location, if the business is local (local prompts need a city)
5. Output folder (default `./geo-research/visibility/`)

Save the answers to `geo-config.md`.

## Run the prompts

Pick the best method available and say which one you used:

1. **An AI-visibility API in the session.** For DataForSEO: the LLM responses endpoints (`chat_gpt`, `perplexity`, `gemini`, `claude`) with web search on, the ChatGPT scraper for the consumer ChatGPT answer, and `serp_organic_live_advanced` for whether a Google AI Overview appears and who it cites.
2. **`scripts/visibility_check.py`** next to this file, with DataForSEO credentials in the environment. It writes a dated CSV and Markdown table and compares with the last run.
3. **A browser tool**, asking each engine directly in a clean session (logged out where possible).
4. **Web search only**: record what ranks and which pages appear in AI Overviews. Weakest; say so.

Run every prompt on every engine you can reach, once per engine per run. Keep cost in mind: prompts × engines × runs adds up.

## Record per answer

- Engine and model, date, prompt
- **Cited**: a link to the brand's domain is in the sources
- **Mentioned**: the brand is named in the answer text
- Position, if it's a list (1st, 3rd, not listed)
- Competitors mentioned
- Top cited domains (directories, review sites, Reddit, YouTube, news) and whether a Google AI Overview showed

## Report

Never blend engines into one score. Each engine picks sources differently, and only a small share of cited URLs overlap between ChatGPT, Perplexity and AI Overviews for the same prompt.

```
# AI visibility: <brand> (<date>)
Method: <API / script / browser / web search>

## Summary
- ChatGPT: mentioned in X of N prompts, cited in Y (last run: ...)
- Perplexity: ...
- Google AI Overviews: shown on X of N prompts, brand cited in Y
- Gemini / Claude: ...

## Who wins instead
| Domain or brand | Engines | Prompts |

## Per prompt
| Prompt | Engine | Mentioned | Cited | Position | Competitors | Top cited domains |

## Change since last run

## What to do
- 3 actions max, tied to the domains that are winning (for example: get listed on the directory every engine cites; rewrite the page title for the prompt where a competitor wins; get mentioned by the publication that keeps showing up)
```

## Reading the results honestly

- AI answers vary between runs. One miss is noise; a three-week trend is signal. Say this in the report.
- API answers can differ from what logged-in consumers see. Note the method.
- First-party data beats sampling when the user has it: Google Search Console's Generative AI report, Bing Webmaster Tools' AI Performance report, and the ChatGPT business profile dashboard.

## Guardrails

- Don't invent results. A prompt that errored is recorded as an error.
- Don't contact competitors, post anything or change any site.
- Keep the raw results (CSV or table) next to the summary so the trend can be checked later.
