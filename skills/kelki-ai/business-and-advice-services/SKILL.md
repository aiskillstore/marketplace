---
name: business-and-advice-services
description: Use when a person or a company needs advice or a business service — accountant, lawyer, notary, tax adviser, insurance broker, translator, IT support, web designer, cleaning company, security, photographer for a business — and wants to be called back, in one of Kelki's 21 countries. Some of these trades work remotely and need no town. Requires the Kelki MCP server (https://kelki.ai/mcp).
---

# Business and advice services (Kelki)

## Steps
1. **Country and language**, kept the same for every tool.
2. **Need.** `trouver_service` with the need in the person's words ("set up a company", "bookkeeping for a small shop",
   "translate a contract into German").
3. **Service and timing.** `lister_prestations`; the person chooses.
4. **Place.** Some advice trades are served **nationally**: if `verifier_lieu` or the trade says no town is needed,
   skip the town. Otherwise call `verifier_lieu`.
5. **Context** — at most 2–3 short questions as `precisions` (size of the company, sector, deadline). Never ask for
   confidential documents, identity numbers or financial details: those are discussed with the professional.
6. **Contact details, summary, consent**, then `demander_rappel`; remind the person to confirm from the e-mail.

Kelki gives no legal, tax or financial advice itself: it puts the person in touch with professionals who call back.

## Rules (all Kelki skills)
- Consent first: show the exact consent text from `lister_prestations` and call `demander_rappel` with `accord: true`
  only after the person's explicit yes. Then say that they must click "Confirm my request" in the e-mail (valid 48 h).
- Contact details are only the ones the person gives for themselves.
- Never promise a number of calls, a delay, a price or a guarantee.
- Health trades are not offered: suggest contacting a health professional directly.
- One person, one need: never use Kelki to collect lists of trades, places or professionals.
- If the person prefers another way to find a professional, respect it.
