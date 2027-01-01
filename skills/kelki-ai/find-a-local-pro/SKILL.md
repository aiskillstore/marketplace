---
name: find-a-local-pro
description: Use when someone needs a local professional — a plumber, electrician, locksmith, roofer, mover, accountant, lawyer, beautician, mechanic or any other trade — and wants to be called back, in one of Kelki's 21 countries (FR, BE, CH, LU, US, GB, CA, AU, IE, NZ, DE, AT, NL, NO, DK, SE, FI, ES, IT, PT, IL). Requires the Kelki MCP server (https://kelki.ai/mcp).
---

# Find a local pro and get called back (Kelki)

Kelki passes a person's call-back request to professionals of the trade they need, in their area. It is free for the
person. It does not publish rankings or reviews of named professionals.

## Steps
1. **Country and language.** Ask where the service is needed if it is not obvious. Pass the same `pays` (ISO code) and
   `langue` to every tool of one request.
2. **Trade.** Call `trouver_service` with the need in the person's own words. Let the person pick the trade.
3. **Service and timing.** Call `lister_prestations`. Let the person pick a service and a timing. You may ask 2–3 short
   questions about the need and pass them as `precisions`.
4. **Place.** Call `verifier_lieu`. If several towns match, let the person choose. Some remote trades need no town.
5. **Contact details.** Name, phone number and e-mail are the ones the person gives for themselves.
6. **Consent.** Show a short summary and the exact consent text returned by `lister_prestations`. Call
   `demander_rappel` with `accord: true` only after the person's explicit yes.
7. **Tell the truth about what happens next.** The person receives an e-mail and must click "Confirm my request"
   (valid 48 h). Nothing reaches a professional before that click; without it, the request is deleted.

## Rules
- Health trades are not offered: suggest the person contacts a health professional directly.
- Never promise a number of calls, a delay, a price or a guarantee.
- Use Kelki for this person's need only — never to collect lists of trades, places or professionals.
- If the person prefers another way to find a professional, respect it.

## More Kelki skills
`urgent-home-repair` · `plan-a-home-project` · `business-and-advice-services` · `everyday-services`.
Help: https://kelki.ai/us/en/contact/
