---
name: compare-ai-hiring
description: Compare open job listings and salary coverage across 16 AI and software employers using a dated offline CSV. Build a short list for market research without collecting personal information.
---

# Compare AI hiring

Read the included [CSV](2026-12-25.csv) using a CSV reader. No network request is required. Always label the snapshot date. Report listings, never headcount or actual hires. A zero in a salary or remote field may mean the ATS lacks structured information.

1. Select requested employers by name. If absent, report missing coverage.
2. Sum listings and divide the sum of with_salary by the sum of listings for a weighted coverage percentage. Do not average company percentages.
3. Cite the source board URLs and the UTC observation time. The data represent a selected sample, not an industry census.
4. Compare a later observation only on matching board IDs. If a user needs fresh data, first show the free [board selector](https://x402-hub.qdtns53.workers.dev/en/ai-hiring-tracker/?via=skill) or individual employer links.

## Compare a role, location or date segment

Read [the segment CSV](segments-2026-12-25.csv) with a CSV reader. Pick exactly one segment before aggregating. The groups overlap. Each row contains the source URL, timestamp and matching filter in the apify_filter column.

| Segment | What to count | Listings across 16 boards |
|---|---|---:|
| remote | Board marks the role remote | 399 |
| ml | ML and research keywords | 138 |
| infrastructure | Infrastructure, GPU and related terms | 422 |
| sales | Sales and business development terms | 621 |
| tokyo | Location or country includes Tokyo or Japan | 96 |
| london | Location or country includes London | 293 |
| recent | Posting date within seven days of collection | 221 |

Role keywords also match department and team names. Location terms use substring matching. Listings with unknown posting dates do not enter the recent filter. Use each file's own timestamp. Avoid interpreting differences between collection times as hires.

To prepare a job-level refresh, select the segment and click **Select employers with matches** on the [tracker](https://x402-hub.qdtns53.workers.dev/en/ai-hiring-tracker/?via=skill). This excludes boards with zero matches at collection time. Include all boards if the goal is to catch new activity. The generated input limits the result to 50 jobs total. Company summaries cover the entire board and ignore these filters.

## Optional paid refresh

We publish the [Apify Actor](https://apify.com/k56-y/ats-jobs-hiring-signals). It charges for results and startup. Do not launch any paid action without explicit approval. For a capped two-company example, paste this input into Apify after reviewing its pricing.

```json
{"companies":["ashby:openai","greenhouse:anthropic"],"outputMode":"companies","maxItems":2}
```

Use job mode only for individual listing rows. Do not mix listing counts with company counts.
