---
name: ats-jobs-api
description: "Returns live job postings from company career sites (Greenhouse, Lever, Ashby, Workable) as structured records: title, company, department, locations, remote flag, employment type, salary range when published, posting date, job and apply links, Markdown description, with keyword, location and salary filters and an only-new monitoring mode. Use when an agent needs current job openings of named companies. Paid on Apify, pay per event; does not require a Base USDC wallet."
license: MIT
compatibility: Needs the Apify MCP server (https://mcp.apify.com) or the Apify API, and an Apify account (runs are paid per event on Apify).
metadata:
  publisher: xsi
  actor: xsi/ats-jobs-api
  store-url: https://apify.com/xsi/ats-jobs-api
  pricing-checked: "2026-12-25 10:27 Europe/Brussels"
---

# Career Site Jobs API: Company Job Postings Feed

Apify Actor `xsi/ats-jobs-api` by xsi. Store page: https://apify.com/xsi/ats-jobs-api

This Actor is paid on Apify, pay per event. It does not require a Base USDC wallet: the run is billed to the Apify account that runs it.

Live jobs from company career sites (Greenhouse, Lever, Ashby, Workable): salary, remote, Markdown description, only-new alerts.

## When to use it

- An agent needs the current job postings of one or more named companies, as structured records.
- A scheduled check should return only jobs not delivered by a previous run (`onlyNew`).

## When not to use it

- You need jobs from boards other than the public career sites the Actor reads (Greenhouse, Lever, Ashby, Workable).

## How to call it through the Apify MCP server

Connect the Apify MCP server with this Actor pinned as its own tool: `https://mcp.apify.com?tools=xsi/ats-jobs-api` (it then appears as the tool `xsi--ats-jobs-api`), or use the default tools and run it with `call-actor`.

1. Optional: `fetch-actor-details` with `{"actor": "xsi/ats-jobs-api"}` to read the current input schema, README and pricing.
2. Run it with `call-actor`. Run limits go in `callOptions`, not in the Actor input; `maxTotalChargeUsd` caps what the run can charge.

```json
{
  "actor": "xsi/ats-jobs-api",
  "input": {
    "companies": [
      "greenhouse:anthropic"
    ],
    "maxJobsPerCompany": 10
  },
  "waitSecs": 30,
  "callOptions": {
    "maxTotalChargeUsd": 0.5
  }
}
```

3. `call-actor` returns the run status and storage IDs, not the results. Read them with `get-dataset-items` and the run's `datasetId` (supports `limit`, `offset`, `fields`). If the run is not finished within `waitSecs` (0-45 s), poll it with `get-actor-run`; for long jobs start with `waitSecs: 0`.

The input schema (default build 1.3.5, read 2026-12-25) lists no required field. The `companies` prefill includes `greenhouse:anthropic`. `maxJobsPerCompany` caps the job rows returned per company (its prefill is 10); the schema default is 1000. The example uses only fields from that schema. Other schema fields include `companyPresets`, `keywords`, `excludeKeywords`, `locations`, `remoteOnly`, `postedWithinDays`, `minSalary`, `onlyNew` and `maxJobs`.

Plain HTTP alternative: `POST https://api.apify.com/v2/acts/xsi~ats-jobs-api/run-sync-get-dataset-items` with the same input as JSON and `Authorization: Bearer <APIFY_TOKEN>`.

## Price (pay per event, paid on Apify)

Read from the public Apify API (`https://api.apify.com/v2/acts/xsi~ats-jobs-api`, `pricingInfos`) on 2026-12-25 10:27 Europe/Brussels. Current pricing model `PAY_PER_EVENT`, in effect since 2026-12-05. Prices are per event, in USD, by Apify plan (FREE, BRONZE, SILVER, GOLD). Minimum value for `maxTotalChargeUsd`: $0.01. Payment is on Apify; no Base USDC wallet is required.

| Event | Title | Price per event | What is charged / free |
|---|---|---|---|
| `job` | Job posting returned | FREE $0.0025 / BRONZE $0.00225 / SILVER $0.001875 / GOLD $0.0015625 | One live job posting returned in one schema: title, company, department, locations, remote flag, employment type, salary range (when published), posting date, job and apply links, Markdown description. Jobs removed by your filters, already-seen jobs (only-new mode), unknown companies, boards with no matching job, invalid inputs and failed requests are free. |

On the FREE plan, 1,000 `job` events cost $2.50. One free company status row per company is added on top of the job rows; only job rows are charged (input schema). Pay per result. No xsi subscription; volume discount tiers require a paid Apify plan. Prices can change with Apify's notice period: check the Store page or `fetch-actor-details` before a large run.

## Limits

- `maxJobsPerCompany` accepts 1 to 100,000; `maxJobs` is a hard stop for the run.
- Salary is returned only when the employer publishes it.
- `onlyNew` needs a named key-value state store (default `ats-jobs-state`).

## Facts about this tool

- Public on the Apify Store (`isPublic` true); users in the last 30 days: 0 (API, 2026-12-25). It is a new tool without reviews yet.
- Public example task: https://apify.com/xsi/ats-jobs-api/examples/anthropic-engineer-jobs
- Source of every fact in this file: the public Apify API (Actor record and default build input schema). Report errors at https://github.com/xsi-hq/xsi-agent-tools/issues
- Publisher site: https://xsi-ai.com
