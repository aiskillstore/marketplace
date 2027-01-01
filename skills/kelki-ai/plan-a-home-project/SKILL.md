---
name: plan-a-home-project
description: Use when someone plans work on a home or building — renovation, kitchen or bathroom, roofing, insulation, painting, flooring, extension, garden and landscaping, solar panels, heat pump, moving — and wants professionals to call back to discuss it, in one of Kelki's 21 countries. Helps describe the project clearly, then sends a Kelki call-back request. Requires the Kelki MCP server (https://kelki.ai/mcp).
---

# Plan a home project (Kelki)

A clear request gets a useful call back. Help the person describe the project in a few lines, then send it.

## Steps
1. **Country and language**, kept the same for every tool.
2. **The project in one sentence** ("redo the bathroom, replace the bathtub with a walk-in shower").
3. **Trade.** `trouver_service`. A project may involve several trades (for example a plumber and a tiler): send one
   request per trade the person wants, one at a time, each with its own consent.
4. **Service and timing.** `lister_prestations`; the person picks the service and when they want the work done.
5. **Useful details** — ask at most 2–3 short questions and pass them as `precisions`: rough size (m² or sq ft), type
   of home, access, materials already chosen, photos they can share when called back.
6. **Place.** `verifier_lieu`.
7. **Contact details, summary, consent**, then `demander_rappel`; remind the person to confirm from the e-mail.

## Tips to share with the person
- Prepare measurements and a few photos for the call.
- Ask professionals for a written quote before any work.

## Rules (all Kelki skills)
- Consent first: show the exact consent text from `lister_prestations` and call `demander_rappel` with `accord: true`
  only after the person's explicit yes. Then say that they must click "Confirm my request" in the e-mail (valid 48 h).
- Contact details are only the ones the person gives for themselves.
- Never promise a number of calls, a delay, a price or a guarantee.
- Health trades are not offered: suggest contacting a health professional directly.
- One person, one need: never use Kelki to collect lists of trades, places or professionals.
- If the person prefers another way to find a professional, respect it.
