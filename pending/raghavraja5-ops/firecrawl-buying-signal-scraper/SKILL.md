---
name: firecrawl-buying-signal-scraper
description: "A credit-disciplined Firecrawl workflow for extracting live hiring, expansion, and product buying signals from target company sites, with built-in fallbacks for external ATS boards and cross-domain redirects."
---

# Live Buying-Signal & Careers Scraper (Firecrawl)

## 1. Strict Tool Routing: `map -> scrape -> search`
Never start with a full-site `crawl` on a target company. Run this three-step sequence under a per-company credit cap:
1. **`map` first (URL discovery):** Map the target domain with a focused search filter (e.g., `careers`, `jobs`, `newsroom`, `press`, `customers`) to list relevant URLs cheaply before scraping anything.
2. **`scrape` second (clean Markdown + links):** Scrape only the 1–3 highest-signal pages using `markdown` and `links` formats, then parse titles, dates, and URLs locally in Python/JS instead of paying extra LLM-JSON extraction credits per page.
3. **`search` last (gap filler):** Use `firecrawl_search` only when the company's own site lacks a live newsroom or hosts postings off-domain.

## 2. Three Production Failure Modes & Guards
1. **External ATS Fallback:** Many growth-stage companies return very few internal URLs (`<= 6` relevant links) on `map` because their job board lives on `boards.greenhouse.io`, `jobs.ashbyhq.com`, `jobs.lever.co`, or `*.kula.ai`. Guard: when `map` finds no internal postings, run a single 1-credit `scrape` on `/careers` with `formats: ["markdown", "links"]`, extract the outbound ATS URL, and inspect that board directly.
2. **Cross-Domain / M&A Redirect Guard:** Acquired or rebranded companies often redirect their legacy domain to a parent company's massive site, causing `map` or `crawl` to explode across unrelated parent pages. Guard: compare the resolved final hostname against the requested domain — if the registrable domain shifted unexpectedly, abort `map` and log `REDIRECT_HOST_SHIFT` for manual review.
3. **Markdown + Local Parsing vs. Structured JSON Credits:** Default to plain Markdown scraping plus local regex/parser checks for deterministic fields (location, department, posting date, live-status string) and reserve structured LLM extraction only for messy unstructured pages.

## 3. Verification & Output Schema
For every company, record:
- `company`, `requested_domain`, `resolved_domain`, `credits_used`
- `signal_type` (`hiring` | `new_line` | `expansion` | `none`)
- `source_url` (exact live posting or press URL — never a stale aggregator)
- `verified_live` (`true` only after opening the final posting URL and confirming applications are open)

## Common Failure Modes
- Running unbounded `crawl` on a target site and burning an entire credit budget on blog archives and help-center pages.
- Treating a job aggregator snippet as live when the employer's own ATS already closed or paused the role.
- Scraping a redirected parent domain after an acquisition and attributing the acquirer's headcount or roles to the target startup.

## Operator Takeaway
Production web-scraping pipelines break on redirects, external ATS boards, and runaway credit spend — not on happy-path homepages. Encoding `map -> scrape -> search` with an ATS fallback and host-shift guard turns Firecrawl into a predictable, low-cost buying-signal engine.
