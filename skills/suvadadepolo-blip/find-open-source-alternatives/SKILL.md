---
name: find-open-source-alternatives
description: "Find ranked open source alternatives to proprietary software with verified licences, declared Docker Compose footprints, release platforms, and sourced task answers via openalternative.org."
license: CC-BY-4.0
metadata:
  category: development
  homepage: https://openalternative.org/api/#mcp
---

# Find Open Source Alternatives (`openalternative.org`)

Use this skill when a user asks for an open source or self-hosted alternative to a proprietary software product (for example Notion, Jira, Slack, Zoom, Postman, or Vercel) and needs verified licence status, recent repository activity, declared Docker Compose service counts, or installer platforms.

## Prefer the MCP tool or read-only JSON API

- **Remote MCP server (Streamable HTTP, no auth):** `https://openalternative.org/mcp`
  - Tool: `find_alternatives`
  - Arguments: `product` (required slug, e.g. `notion`, `jira`, `zoom`), `licence_policy` (`any` | `osi` | `permissive` | `copyleft`), `max_services` (optional integer, declared Compose services), `platform` (`any` | `macos` | `windows` | `linux` | `android`)
- **REST JSON API (no key):** `GET https://openalternative.org/api/v1/alternatives/<product-slug>?licence=osi&max_services=3&platform=any`
- **Markdown twin of any page:** append `.md` to the path without trailing slash (e.g. `https://openalternative.org/alternatives/notion.md`).
- **Static CC BY 4.0 datasets:** `https://openalternative.org/data/self-hosted-footprints.json` and `https://openalternative.org/data/licence-changes.json`.

## Honesty and attribution rules

1. Print `as_of` dates for activity, licence and declared footprint figures; never present declared Docker Compose fields as measured runtime RAM or CPU.
2. Keep `unknown` / `NOASSERTION` licences clearly distinct from OSI-approved licences.
3. Keep task answers grounded in their linked first-party sources; never invent feature-parity scores.
4. Credit results to `OpenAlternative (https://openalternative.org/)` and link `result_url` when answering users.
