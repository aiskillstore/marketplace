# Exact rules for each check

The thresholds, minimums and sort orders behind each check in [SKILL.md](../SKILL.md). They match SEO Skill's report code. Every rule marked heuristic is a yardstick, not a Google rule.

## Rows before any check

- Drop a row with no query or URL, impressions of 0 or less, more clicks than impressions, a CTR outside 0 to 1, or a position below 1.
- Remove the `#fragment` from URLs. Then merge rows with the same query (Unicode-normalized, lowercased, spaces collapsed) on the same URL: add clicks and impressions, take position weighted by impressions, and work CTR out again.
- **Brand query**: the query contains a brand term at word boundaries. Without saved names, the terms come from the domain (`example` and its spaced form for example.com).
- **Low-actionability query** (left out of the CTR checks, striking distance and cannibalization): no letters, only a number, one word with digits, a search operator (`site:`, `filetype:`, `inurl:`, `intitle:`, `intext:`), a bare domain such as `example.com`, or a long pasted operator dump.
- **Flagged query** (kept, but ranked after unflagged rows, a heuristic): *likely automated* when it starts with a number of four or more digits and a colon, has a snake_case token, has 20 or more words, or has 8 or more ASCII words with no common function word. *Navigational other* when it names another site's domain or looks for another site's login.

## Impression minimums (heuristic)

The minimum scales with the site: the sum of impressions over the window's query and page rows, times 0.0002 (one in 5,000), rounded up, then held between a floor and a ceiling.

| Used by | Floor | Ceiling |
| --- | --- | --- |
| Low CTR, quick wins, high CTR | 30 | 200 |
| Striking distance | 10 | 100 |

Fixed minimums: second page 50 impressions per page; cannibalization 50 impressions per query.

Example: 400,000 impressions gives 80 for the CTR checks and 80 for striking distance; 40,000 gives 30 and 10.

## Site CTR curve (heuristic)

| Step | Rule |
| --- | --- |
| Rows | Average position 10 or better, not brand, not low-actionability |
| Buckets | Position rounded to a whole number, held to 1 to 10 |
| Sample | A URL's clicks and impressions summed within a bucket; it counts with 30 or more impressions |
| Enough site data | 1,000+ impressions in samples, 5+ samples, 3+ samples with a click |
| Expected CTR | 75th percentile of all sample CTRs, zeros included (nearest rank: sort, take the value at rank ceil(0.75 × n)) |
| Clamp | Between 0.5× and 1.5× the built-in value for that position |
| Fallback | The built-in value |
| Shape | Walk positions 1 to 10; each takes the lower of its own value and the one above |
| Leave out | The judged row's own URL is removed from every bucket before the curve is built for it |

Built-in curve: 1 = 0.27, 2 = 0.15, 3 = 0.10, 4 = 0.07, 5 = 0.05, 6 = 0.035, 7 = 0.025, 8 = 0.02, 9 = 0.015, 10 = 0.012.

## Low CTR

- Rows: average position below 4, impressions at or above the CTR minimum.
- Listed when CTR is under 0.6 × expected CTR.
- Click shortfall = expected CTR × impressions − clicks (never below 0).
- Order: unflagged first, then biggest shortfall, then query, then URL.
- The shortfall is what this window would have had at the curve. It is not a forecast.

## Quick wins

- Rows: average position 4 to 10, impressions at or above the CTR minimum.
- Listed when CTR is below expected CTR (any amount).
- Priority = impressions × max(0, expected CTR − CTR).
- Order: unflagged first, then priority, then impressions, then query, then URL.

## High CTR

- Every non-brand, actionable row at position 10 or better counts toward its page, however small.
- Expected clicks for a page = the sum over its rows of expected CTR × impressions.
- Judged when the page has at least the CTR minimum in impressions and 10 expected clicks.
- Listed when clicks ≥ 1.25 × expected clicks. Its top query is the row with the most clicks.
- Order: most extra clicks (clicks − expected), then the higher ratio, then URL.

## Striking distance

- Rows: average position above 10 and at most 20, impressions at or above the striking-distance minimum, not low-actionability, not brand.
- Sitelinks out: when three or more pages share one query with exactly the same impressions and position, drop them all.
- Priority = impressions × clamp((21 − position) / 10, 0.1, 1). Order by priority, then position.

## Second page

- Rows: average position above 10 and at most 20, not brand. Group by URL.
- Page position = impressions-weighted average of its rows. Keep pages with 50+ impressions.
- Priority = page impressions × clamp((21 − page position) / 10, 0.1, 1). Order: priority, impressions, position, URL.
- The top query of each page is its highest-impression row.

## Content decay

- Compare each previous-period row with the same query and URL now.
- Eligible: previous clicks ≥ 2, click loss ≥ 1, drop ≥ 20%, not brand, not a search artifact.
- No current row: a *URL shift* when another URL now has the query, else *not returned* (never counted as zero).
- Diagnosis, first match wins: position worse by more than 1 → lost position; impressions ≥ 90% of before and CTR < 80% of before → lost CTR; impressions < 90% of before → lost impressions; else lost clicks.
- Order: biggest click loss, then previous clicks. Group by folder and diagnosis.

## Cannibalization

- Demand = the query's impressions from query-only rows (one per result page); query and page rows if those are missing.
- Skip brand and low-actionability queries, and queries under 50 demand impressions.
- Keep pages with 10+ impressions and 10%+ of the query's page impressions. Need 2 or more.
- Recompute shares among the kept pages. Skip when one has more than 80%.
- First page to review = most clicks, then impressions, then better position. It is a starting point, not a verdict.

## Automated impressions (heuristic)

A device, or a country within the other devices (up to 5 countries), is flagged when all hold:

- 1,000+ impressions and 5%+ of the site's impressions
- average position 10 or better
- CTR under 0.1 × the CTR of everything else, and everything else has 20+ clicks

Report totals with and without it. Leave it out of the CTR curve, low CTR, quick wins, high CTR and striking distance. Never remove its clicks, and never flag growth where clicks rose with impressions.

## Traffic drop (heuristic)

- 90 days of daily clicks and impressions, final data. Count missing days.
- Cap each day's value at the 5th and 95th percentile values.
- Change date: the split, with 7+ days before and 3+ after, that maximises |mean after − mean before| × √(before days × after days / all days).
- Sudden: |median of first 7 days after − median of last 7 days before| ≥ 2 × the pooled within-side standard deviation, in the same direction as the shift.
- Sustained: |mean after − mean before| ÷ (standard deviation before ÷ √after days) ≥ 3.
- Without a step: last 7 days against the days before; significant at |z| ≥ 2.
- Google updates count when they fall within 3 days of the change date. When the impressions change is the automated segment, don't match it to updates.

## Google update impact (heuristic)

- Days compared: from the update's start, rounded up to whole weeks, at most 28, cut to whole weeks of final data. Fewer than 7: wait.
- Before = the same number of days just before the start.
- Normal range = the largest absolute click change in 8 earlier comparisons of the same length, each shifted back by whole weeks.
- Outside normal when |click change| is above that. Not enough data when fewer than 4 earlier comparisons could be made, or under 50 clicks before.
- Early when the update is still rolling out, or finished under 7 days before the latest final day.
- In the lists of pages and queries, a row with under 10 clicks on both sides is marked too small to judge.

## Pages that lost their clicks

At least 3 clicks in the previous 28 days and 20% or less of them in the last 28. Check each with URL Inspection (2,000 checks a day per property) and live, before treating it as a ranking loss.

## Brand split

- By names: a query that contains a saved name, ignoring case, is brand.
- By Google: `brandedClassification`, whole-site properties only, from 21 February 2026. No rows = not classified.
- Too small to judge under 50 clicks in the window.
- The two disagree when |difference in brand clicks| > max(20, 0.25 × the larger).
- A missing spelling is safe to add as a name when at least 80% of the clicks it would catch are ones Google calls brand, and it has 5+ brand clicks.

## Fix follow-up

Clicks and impressions for the page (or the query on it) for 7, 28 and 56 days from the day the change went live, against the same number of days before, once final data covers them. 7 days is an early warning; judge at 28. A change after a fix shows what happened, not that the fix caused it.
