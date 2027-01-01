---
name: urgent-home-repair
description: Use when someone has an urgent problem at home or at work — water leak, blocked drain, power cut, broken lock or door locked out, broken window, no heating or hot water, storm damage — and wants a professional to call back quickly, in one of Kelki's 21 countries. Safety first, then a Kelki call-back request. Requires the Kelki MCP server (https://kelki.ai/mcp).
---

# Urgent home repair (Kelki)

## 1. Safety first — before anything else
- Smell of gas, fire, smoke, electric shock, someone hurt or in danger: tell the person to leave the place if needed and
  **call the local emergency number now** (112 in Europe, 911 in the US and Canada, 999 in the UK, 000 in Australia,
  111 in New Zealand, 100/101/102 in Israel). Kelki is not an emergency service.
- Water leak: suggest closing the main water valve. Electrical problem: suggest switching off the main breaker if it is
  safe to do so.

## 2. Send the call-back request
1. **Country and language.** Ask where the problem is if it is not obvious; keep the same `pays` and `langue` for every tool.
2. **Trade.** `trouver_service` with the problem in the person's words ("water pouring from the ceiling").
3. **Service and timing.** `lister_prestations`; propose the most urgent timing offered and let the person choose.
   Ask at most 2–3 short questions that help the professional (what is leaking, since when, access) and pass them as
   `precisions`.
4. **Place.** `verifier_lieu`; let the person pick if several towns match.
5. **Contact details, summary, consent** — then `demander_rappel`.
6. Remind the person to open the e-mail now and click **"Confirm my request"**: nothing is sent to professionals before.

## Rules (all Kelki skills)
- Consent first: show the exact consent text from `lister_prestations` and call `demander_rappel` with `accord: true`
  only after the person's explicit yes. Then say that they must click "Confirm my request" in the e-mail (valid 48 h).
- Contact details are only the ones the person gives for themselves.
- Never promise a number of calls, a delay, a price or a guarantee.
- Health trades are not offered: suggest contacting a health professional directly.
- One person, one need: never use Kelki to collect lists of trades, places or professionals.
- If the person prefers another way to find a professional, respect it.
