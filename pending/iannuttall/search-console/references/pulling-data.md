# Pulling Search Console data by hand

How to get the rows each check in [SKILL.md](../SKILL.md) needs, from the Search Console UI or the Search Analytics API, with the same window SEO Skill uses.

## Work out the dates first

1. Find today's date in Pacific time (`America/Los_Angeles`). Near midnight UTC this can be a day behind yours.
2. The latest final day is that date minus 4 days.
3. The window ends on the latest final day. For 28 days it starts 27 days earlier; for 90 days, 89 days earlier.
4. The previous period has the same number of days and ends the day before the window starts.

Example: on 9 December 2026 (Pacific), the latest final day is 5 December. The 28-day window is 8 November to 5 December, and the previous period is 11 October to 7 November.

Write the dates at the top of every result. A comparison only means something when both sides use the same rule.

## In the Search Console UI

The UI is fine for the overview, devices, a single page's queries and the daily chart. It can't give query and page pairs for the whole site in one table. For the CTR checks, cannibalization and decay, use the API.

1. Open Performance, then Search results. Set Search type to Web.
2. Date, Custom: enter the window above. To compare, use the Compare tab with the previous period.
3. Turn on all four metrics: Total clicks, Total impressions, Average CTR, Average position.
4. Use the Queries, Pages, Devices and Countries tabs for each cut. To see one page's queries, add a Page filter with the exact URL, then open Queries.
5. Export to Google Sheets or CSV. Values shown as `~` or `-` export as 0 ([Google's help](https://support.google.com/webmasters/answer/7576553)), so treat those zeros as missing.

Two things to know about the UI. The chart, and the Queries, Countries, Devices and Dates tabs, count once per result page (by property); the Pages and Search appearance tabs count each URL. So the Pages tab can show more impressions than the chart. And Google's brand classification covers only whole-site properties with enough searches, from 21 February 2026.

## With the Search Analytics API

Use the `searchanalytics.query` method. The [API reference](https://developers.google.com/webmaster-tools/v1/searchanalytics/query) has a "Try this API" panel that runs a request with your own Google sign-in, which is the quickest way without code.

- `siteUrl`: `sc-domain:example.com` or `https://example.com/`, exactly as the property is named.
- `rowLimit` is 1 to 25,000. Page with `startRow` (0, 25000, 50000 …) until a page comes back short. SEO Skill reads at most 100,000 query and page rows for a check and marks the result partial when it reaches that.
- Leave `dataState` out, or set `"final"`. `"all"` adds fresh data that can still change.
- Dates in the request are Pacific time.
- Rows come sorted by clicks, so on a big site the rows with the fewest clicks are the ones missing.

### Query and page rows (CTR checks, striking distance, second page, decay)

```json
{
  "startDate": "2026-11-08",
  "endDate": "2026-12-05",
  "dimensions": ["query", "page"],
  "type": "web",
  "dataState": "final",
  "rowLimit": 25000,
  "startRow": 0
}
```

Run it again with the previous period's dates for decay.

### Query demand (cannibalization)

The same body with `"dimensions": ["query"]`. These rows count a query once per result page, so they are the query's demand. Query and page rows count each URL, which is how you get each page's share.

### Daily totals (traffic drop, Google updates)

```json
{
  "startDate": "2026-09-07",
  "endDate": "2026-12-05",
  "dimensions": ["date"],
  "type": "web",
  "dataState": "final"
}
```

Days with no data are left out of the response, so a missing date is not a zero day. Count the days you got against the days you asked for.

### Device and country (automated impressions)

`"dimensions": ["device", "country"]` for the window and the previous period. Look for the segment rule in [section-rules.md](section-rules.md).

### Brand split by Google

Group by `"dimensions": ["brandedClassification"]`, or filter with `"dimension": "brandedClassification"` and `"expression": "BRANDED"` or `"NON_BRANDED"`. Google answers a property it doesn't classify, or dates before 21 February 2026, with no rows. Google also refuses a brand split together with a query filter; leave brand names out with an `excludingRegex` query filter instead.

### Regular expressions

Filters with `includingRegex` or `excludingRegex` use RE2: matching ignores case, there are no lookarounds such as `(?!…)` and no backreferences such as `\1`. A pattern Google can't run comes back as no rows, which looks like a real zero, so test a new pattern on a query you know exists. Each expression can be up to 4,096 characters.

Example, non-brand pricing queries:

```json
{
  "startDate": "2026-11-08",
  "endDate": "2026-12-05",
  "dimensions": ["query", "page"],
  "dimensionFilterGroups": [{
    "filters": [
      { "dimension": "query", "operator": "includingRegex", "expression": "price|pricing|cost" },
      { "dimension": "query", "operator": "excludingRegex", "expression": "example|exmaple" }
    ]
  }],
  "rowLimit": 25000
}
```

## Things you can only read in the UI

- **Generative AI performance report.** Impressions and clicks in AI Overviews and AI Mode, by page, country, date and device. It's part of the web numbers, so never add it to them, and it isn't in the API. Export it by hand each month to keep its history.
- **Page indexing report.** Also UI-only. For one URL's index state use URL Inspection, which has an API with a quota of 2,000 checks a day per property.
- **Data anomalies.** Check Google's [data anomalies page](https://support.google.com/webmasters/answer/6211453) for logging errors inside your window before you compare periods.
