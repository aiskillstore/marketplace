---
name: b2b-sponsorship-shortlist
description: Research a shortlist of B2B newsletters, podcasts and creators for a campaign brief. Use when comparing topic fit, previous sponsors, published prices or cost per placement before outreach.
---

# Build a B2B sponsorship shortlist

Use the buyer, subject, geography, formats and budget in the brief. Separate hard constraints from preferences. If the brief names a buyer but no topic, derive one from the problem the buyer needs to solve and state your assumption.

## Find relevant publishers

Use the [B2B Influencers guide](https://b2binfluencer.marketing/for-agents/) for the public read-only MCP tools. The remote endpoint is `https://b2binfluencer.marketing/mcp`. If it is unavailable, use the [HTTP API](https://b2binfluencer.marketing/openapi.json) for discovery and open the linked profiles for rates. Send only public search terms. Keep internal budgets and private briefs local.

- Resolve topic IDs with `list_topics`. Prefer the `topic` filter to keyword search. A keyword can match a passing reference.
- Run `search_publications` once per requested format, setting `kind` to `newsletter` or `podcast`. For individual creators use `search_creators`. For a named property use `lookup` and check the publisher website before choosing a match.
- Check a recent issue, episode or post for each finalist. Cite one concrete example that connects it to the buyer's problem. A cybersecurity podcast about consumer scams may be a weak fit for enterprise identity buyers.
- Group records for the same publication by its website and author. Retain separate offers for distinct formats. Flag potential reach overlap when one person runs several properties.

## Check the rate and what it buys

Call `get_sponsorship_options` with the returned ID and kind. Check that the returned name and URL identify the intended property. An ID may also resolve to a creator profile.

Read both possible result shapes. A publication may have `prices` and `sponsorship_url`. A creator may have `offers`, `storefront` and `sponsorship_links`. Open the source rate card if available. Prefer its current price and record the date checked. If it is inaccessible, label the directory figure unconfirmed. Empty prices mean the rate is unknown.

Keep currency, placement type, minimum purchase and billing unit together. For a package of four issues at $1,200, show $300 per issue and $1,200 minimum spend. A $600 budget cannot buy that package unless individual issues are offered. Compare against `get_sponsorship_prices` only as format-level context. Never substitute a peer median for a seller's quote.

## Return the decision

Rank the strongest fits with a linked profile, topic evidence, relevant prior sponsor if documented, rate source, minimum spend and the next question to ask. Separate candidates with missing rates from the priced subtotal. Show any budget remaining and identify omitted fees. Treat a sponsor mention as a lead to check. It can be an affiliate reference. Follower counts and estimated audiences cannot establish delivered impressions or buyer demographics.

Link to the [research methodology](https://b2binfluencer.marketing/methodology/) and cite the underlying profiles as requested in the [data terms](https://b2binfluencer.marketing/terms/). Stop at research unless the user separately authorizes outreach or a purchase.
