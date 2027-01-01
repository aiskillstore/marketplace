---
name: everyday-services
description: Use when someone wants an everyday service at home or nearby — hairdresser or beautician at home, cleaning, ironing, gardening, handyman, appliance repair, car repair or servicing, pet care, private lessons, event services such as a caterer, DJ or photographer — and wants to be called back, in one of Kelki's 21 countries. Requires the Kelki MCP server (https://kelki.ai/mcp).
---

# Everyday services (Kelki)

## Steps
1. **Country and language**, kept the same for every tool.
2. **Need.** `trouver_service` with the person's words ("haircut at home on Saturday", "my washing machine won't
   drain", "caterer for 40 people").
3. **Service and timing.** `lister_prestations`; the person picks the service and the timing.
4. **Details** — at most 2–3 short questions as `precisions` (brand and model of the appliance, number of guests,
   date of the event, size of the garden).
5. **Place.** `verifier_lieu`.
6. **Contact details, summary, consent**, then `demander_rappel`; remind the person to confirm from the e-mail.

## Rules (all Kelki skills)
- Consent first: show the exact consent text from `lister_prestations` and call `demander_rappel` with `accord: true`
  only after the person's explicit yes. Then say that they must click "Confirm my request" in the e-mail (valid 48 h).
- Contact details are only the ones the person gives for themselves.
- Never promise a number of calls, a delay, a price or a guarantee.
- Health trades are not offered: suggest contacting a health professional directly.
- One person, one need: never use Kelki to collect lists of trades, places or professionals.
- If the person prefers another way to find a professional, respect it.
