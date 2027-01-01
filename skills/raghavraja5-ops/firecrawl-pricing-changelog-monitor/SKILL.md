---
name: firecrawl-pricing-changelog-monitor
description: "A repeatable Founder's Office and EIR workflow using Firecrawl map and Markdown scrape on JavaScript-heavy pricing and changelog pages to detect tier shifts, seat minimums, AI add-ons, and enterprise gates."
---

# Live Pricing & Changelog Diff Monitor (Firecrawl)

## 1. Target Discovery & Snapshot Workflow
1. **Resolve canonical URLs once:** Use Firecrawl `map` (filtered for `pricing`, `plans`, `changelog`, `releases`, `whats-new`) on each tracked domain and save the verified URLs in a small JSON watchlist so recurring runs skip `map`.
2. **Scrape clean Markdown (`onlyMainContent: true`):** On each scheduled run, scrape only the watchlist URLs with Firecrawl `scrape` so JS-rendered pricing toggles (monthly/annual, currency, tier tables) render cleanly into Markdown.
3. **Persist dated snapshots:** Save each run to `snapshots/<company>/<YYYY-MM-DD>/pricing.md` and `changelog.md` before diffing. Never overwrite the prior baseline.

## 2. Deterministic Diff & Signal Classification
Compare the newest Markdown snapshot against the previous dated snapshot and classify only verified changes:
- **Packaging / Gate Shift:** Feature moved between tiers (e.g., SSO, API access, or audit logs moved to Enterprise), new seat minimums, or free tier removed.
- **Monetization / AI Add-On:** New usage-based credit pack, per-resolution fee, or paid AI copilot add-on added.
- **Velocity / New Line Launch:** New product module or vertical announced on `/changelog` or `/releases`.
- **Noise (Ignore):** Footer copyright dates, cookie banners, rotating customer logos, or minor CSS/whitespace changes.

## 3. Credit & Epistemic Guardrails
- **Hard credit cap:** Set a fixed max URLs per company (default: 2 URLs — `/pricing` + `/changelog`) so a 10-company watchlist costs a predictable ~20 scrape credits per cycle.
- **Observed vs. inferred:** Report the exact before/after text and snapshot dates (`2026-12-01` vs. `2026-12-31`). Never claim "unchanged" without a prior dated snapshot, and never invent a motive for a price change unless the company stated it publicly.
- **Alert only on real diffs:** If zero material pricing or changelog diffs occurred, log the snapshot silently and send no alert.

## Common Failure Modes
- Scraping raw full-page HTML without `onlyMainContent: true`, causing noisy nav/footer diffs every week.
- Missing annual-vs-monthly pricing toggles or hidden Enterprise minimums on JS-heavy pricing tables.
- Re-running `map` on every scheduled check instead of caching the verified `/pricing` and `/changelog` URLs.

## Operator Takeaway
Most competitive intelligence goes stale the week after the deck is made. Caching verified `/pricing` and `/changelog` URLs and diffing dated Firecrawl Markdown snapshots turns competitor tracking into a 2-minute, low-credit Founder's Office system.
