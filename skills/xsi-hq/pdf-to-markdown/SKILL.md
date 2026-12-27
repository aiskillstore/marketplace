---
name: pdf-to-markdown
description: "Converts PDF files to clean Markdown for LLMs and RAG: title, headings, lists, tables, 2-column reading order, headers and footers removed, page-cited chunks, metadata and links, with OCR for scanned pages. Use when an agent needs the text of a PDF (paper, report, manual) as Markdown. Paid on Apify, pay per event; does not require a Base USDC wallet."
license: MIT
compatibility: Needs the Apify MCP server (https://mcp.apify.com) or the Apify API, and an Apify account (runs are paid per event on Apify).
metadata:
  publisher: xsi
  actor: xsi/pdf-to-markdown
  store-url: https://apify.com/xsi/pdf-to-markdown
  pricing-checked: "2026-12-25 10:27 Europe/Brussels"
---

# PDF to Markdown for AI & RAG: Tables, OCR, Chunks

Apify Actor `xsi/pdf-to-markdown` by xsi. Store page: https://apify.com/xsi/pdf-to-markdown

This Actor is paid on Apify, pay per event. It does not require a Base USDC wallet: the run is billed to the Apify account that runs it.

PDF to Markdown for LLMs and RAG: give PDF URLs, get clean Markdown with headings, lists, tables, 2-column papers in reading order, headers/footers removed, page-cited chunks, metadata and links. OCR for scans.

## When to use it

- An agent needs the content of a PDF (paper, report, documentation) as Markdown, with tables kept and page-cited chunks for RAG.
- A scanned PDF must be read with OCR.

## When not to use it

- The source is already HTML or Markdown: converting it through a PDF adds nothing.
- The PDF is not publicly reachable and cannot be shared by a public link.

## How to call it through the Apify MCP server

Connect the Apify MCP server with this Actor pinned as its own tool: `https://mcp.apify.com?tools=xsi/pdf-to-markdown` (it then appears as the tool `xsi--pdf-to-markdown`), or use the default tools and run it with `call-actor`.

1. Optional: `fetch-actor-details` with `{"actor": "xsi/pdf-to-markdown"}` to read the current input schema, README and pricing.
2. Run it with `call-actor`. Run limits go in `callOptions`, not in the Actor input; `maxTotalChargeUsd` caps what the run can charge.

```json
{
  "actor": "xsi/pdf-to-markdown",
  "input": {
    "urls": [
      "https://arxiv.org/pdf/1706.03762"
    ]
  },
  "waitSecs": 30,
  "callOptions": {
    "maxTotalChargeUsd": 0.5
  }
}
```

3. `call-actor` returns the run status and storage IDs, not the results. Read them with `get-dataset-items` and the run's `datasetId` (supports `limit`, `offset`, `fields`). If the run is not finished within `waitSecs` (0-45 s), poll it with `get-actor-run`; for long jobs start with `waitSecs: 0`.

The input schema (default build 1.0.22, read 2026-12-25) lists no required field. `urls` is the list of PDF links; its prefill is `https://arxiv.org/pdf/1706.03762`. The example uses only fields from that schema. Other schema fields include `pages`, `ocr` (`auto`, `off`, `always`), `ocrLanguages`, `chunkSizeTokens`, `chunkOverlapTokens`, `includePages`, `includeText`, `includeLinks`, `maxPagesPerPdf`, `maxOcrPagesPerPdf` and `maxFileSizeMb`.

Plain HTTP alternative: `POST https://api.apify.com/v2/acts/xsi~pdf-to-markdown/run-sync-get-dataset-items` with the same input as JSON and `Authorization: Bearer <APIFY_TOKEN>`.

## Price (pay per event, paid on Apify)

Read from the public Apify API (`https://api.apify.com/v2/acts/xsi~pdf-to-markdown`, `pricingInfos`) on 2026-12-25 10:27 Europe/Brussels. Current pricing model `PAY_PER_EVENT`, in effect since 2026-12-07. Prices are per event, in USD, by Apify plan (FREE, BRONZE, SILVER, GOLD). Minimum value for `maxTotalChargeUsd`: $0.01. Payment is on Apify; no Base USDC wallet is required.

| Event | Title | Price per event | What is charged / free |
|---|---|---|---|
| `pdf-converted` | PDF converted | FREE $0.002 / BRONZE $0.0018 / SILVER $0.0016 / GOLD $0.0015 | One PDF converted to Markdown + page-cited chunks + metadata, first 100 pages included. Failed downloads, non-PDF links, password-protected, corrupt and empty PDFs are free. |
| `pages-100` | Extra 100 pages | FREE $0.002 / BRONZE $0.002 / SILVER $0.002 / GOLD $0.002 | Only for long documents: each started block of 100 pages beyond the first 100 (a 250-page PDF = 2 blocks). Pages excluded with `pages` or `maxPagesPerPdf` are not counted. |
| `ocr-page` | Scanned page read (OCR) | FREE $0.005 / BRONZE $0.0045 / SILVER $0.004 / GOLD $0.0035 | One image-only (scanned) page read with OCR and returned as text. Pages with a normal text layer are never OCRed nor charged; pages where OCR finds no text are free. |

On the FREE plan, 1,000 converted PDFs of up to 100 pages each, without OCR, cost $2. Pay per result. No xsi subscription; volume discount tiers require a paid Apify plan. Prices can change with Apify's notice period: check the Store page or `fetch-actor-details` before a large run.

## Limits

- Up to 1,000 PDF URLs per run (input schema).
- `maxPagesPerPdf` defaults to 500 and `maxOcrPagesPerPdf` to 50: longer documents are cut there.
- Files larger than `maxFileSizeMb` (default 50) are skipped for free.
- OCR languages listed by the schema: eng, fra, deu, spa, ita, nld, por (up to 3).

## Facts about this tool

- Public on the Apify Store (`isPublic` true); users in the last 30 days: 0 (API, 2026-12-25). It is a new tool without reviews yet.
- Source of every fact in this file: the public Apify API (Actor record and default build input schema). Report errors at https://github.com/xsi-hq/xsi-agent-tools/issues
- Publisher site: https://xsi-ai.com
