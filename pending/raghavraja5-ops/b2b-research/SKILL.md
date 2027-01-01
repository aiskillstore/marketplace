---
name: b2b-research
description: "A zero-waste tool-routing and verification workflow for researching B2B accounts, decision-makers, funding signals, and verified contacts before outreach."
---

# B2B Account & Decision-Maker Research

Follow this tool-routing order and verification checklist before any B2B outreach, partnership pitch, or market teardown.

## Tool-Routing Order
1. **Internal overlap first:** Check existing email, CRM/outreach logs, and prior notes before spending external search credits. Flag any prior email, LinkedIn thread, or active conversation.
2. **Structured records first:** Query structured company and contact databases before broad web search to pull verified roles, headcount, company domains, work emails, and LinkedIn URLs.
3. **Live web and page extraction:** Use fast web search for funding rounds, new product launches, and hiring signals, then scrape the company's actual product, pricing, and careers pages for ground truth.
4. **Live social check (X / LinkedIn):** Pull the executive's live profile and recent posts alongside press articles to catch recent role changes, pivots, or new initiatives that older press misses.
5. **Multi-source email verification:** Cross-check work emails across at least two independent sources or an email verifier. Never label a pattern-guessed address `VERIFIED`; keep unverified addresses marked `UNVERIFIED - HOLD`.

## Verification and Fit Gates
- **Zero fabrication:** Cite every number, date, title, and URL from a live tool result. Never infer a person's full name from an email handle.
- **ICP & exclusion filter:** Verify company stage, team size, funding runway, target geography/time zone, and explicit exclusion criteria before investing research time.
- **Governance & risk check:** Run a quick news check for legal, regulatory, or leadership controversies before recommending outreach.
- **Explicit overlap status:** Always state whether prior email or social contact already exists.

## Standard Output Format
Return a crisp verdict (`GO`, `CONDITIONAL`, or `DROP`) with:
- Sourced company and trigger evidence (with exact URLs and dates)
- Overlap status (prior email/LinkedIn history)
- Decision-maker contact verification status (`VERIFIED` vs. `UNVERIFIED - HOLD`)
- Exact next action

## Common Failure Modes
- Relying on outdated Crunchbase/press bios when the founder or VP has already moved roles.
- Confusing a namesake company in another geography with the target account.
- Spending credits researching an account that already has an active thread in the inbox.
