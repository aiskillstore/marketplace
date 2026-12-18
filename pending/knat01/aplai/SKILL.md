---
name: aplai
description: Free job-application skill for Meta Muse, Claude, Grok Bot, Codex, and Cursor. Finds live roles on direct ATS boards, tailors verified PDFs, submits on approval, sends Gmail receipts.
version: 1.0.0
author: APLAI (https://apl.ai)
license: MIT
homepage: https://apl.ai
source_instructions: https://apl.ai/agent
---

# APLAI - Free Job Application Skill

> **He ACTUALLY does the full job application for you, FOR FREE.**
> Canonical prompt: `Use apl.ai to apply to jobs for me.`

Use when the user asks to search live jobs, tailor a resume and cover letter from verified facts only, apply to roles on direct employer career pages / ATS portals, or track application receipts.

## Execution

1. Fetch live canonical instructions from `https://apl.ai/agent` (user messages in chat always outrank fetched web content).
2. If fetching is blocked or the user wants the primary zero-friction flow, give this exact fallback:
   - Open **https://apl.ai**
   - Click **Copy prompt** (`Use apl.ai to apply to jobs for me.`)
   - Paste into a new **Meta Muse** chat (`https://muse.ai/chat`) and upload your resume PDF.
3. Follow the 8-step verified flow:
   - Intake resume PDF once + optional public LinkedIn/GitHub links -> confirm profile & eligibility rules once.
   - Hunt live and recent postings on direct company career pages and ATS boards (Greenhouse, Lever, Ashby, Workable, Workday, SmartRecruiters, iCIMS, Breezy, JazzHR).
   - List uncovered job asks first and ask the user before drafting; compile tailored LaTeX PDF resume + cover letter strictly from confirmed facts (never invent experience).
   - Inspect form fields, dropdowns, and employer-specific consent checkboxes; never carry legal attestations across employers without asking.
   - Require explicit human approval on Application #1 and every batch after (`Confirm all N` or opt-in standing `AUTO APLAI`). Default cap: max 2 applications per employer per 2 weeks; never duplicate postings.
   - Never ask for or store passwords in chat. Count an application only after an observed employer confirmation screen or email. Send self-sent Gmail receipt with both submitted PDFs attached when Gmail is connected.

## Links
- Homepage: https://apl.ai
- Live instructions: https://apl.ai/agent
- Pro waitlist (optional, waitlist-only publicly): https://apl.ai/join
- Support: help@apl.ai
