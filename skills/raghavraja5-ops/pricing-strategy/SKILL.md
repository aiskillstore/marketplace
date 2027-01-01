---
name: pricing-strategy
description: "Set or change SaaS and B2B pricing by separating packaging, value metric, and price point, then placing the price between the next best alternative and perceived value. Treat a first price as a learning bet, and roll out any increase in stages."
---

# Pricing Strategy

*Adapted from `coreyhaines31/marketingskills/skills/pricing` (MIT, v2.1.8), with operator notes for 0-to-1 GTM and Founder's Office pricing decisions.*

## 1. Gather context before recommending a number
- **Business:** product type, current pricing, target market (SMB, mid-market, enterprise), and motion (self-serve, sales-led, hybrid).
- **Value and competition:** the primary value delivered, the alternatives customers consider, and how competitors price.
- **Current performance:** conversion rate, ARPU, churn, and any pricing feedback from customers or prospects.
- **Goal:** growth, revenue, or profitability, and whether the plan moves upmarket or downmarket.

## 2. Separate the three pricing axes
1. **Packaging:** what each tier includes (features, limits, support level).
2. **Pricing metric:** what you charge for (per user, per usage, flat fee) and how price scales with value.
3. **Price point:** the actual amounts.

Fix them in that order. A wrong metric or package can't be rescued by adjusting the number.

## 3. Price on value, not cost or competitors
- The customer's perceived value is the ceiling. The next best alternative is the floor for differentiation. Your price sits between them.
- Cost to serve is only a baseline, never the basis.
- Competitor prices are a data point, not a target. Matching them copies a competitor's strategy, not its economics.

## 4. First price: pick a price you can learn from
On day one there is no price to optimize, only a bet to place. The goal of the first price is learning, not precision.

| Order of magnitude | Who it fits |
|---|---|
| ~$10/mo | Prosumer or individual, high volume, low touch |
| ~$100/mo | SMB or team tool, the SaaS default |
| ~$1,000/mo | Mid-market, business-critical, sales-assisted |

Pick the bucket by who the customer is and how much value you deliver, start near the round number, and move within the bucket as signal arrives. The upstream skill cites Jason Fried's advice to early Intercom: charge $50 and see what happens. If buyers pay without flinching, raise it.

## 5. Choose the value metric
A good value metric aligns price with value delivered, is easy to understand, scales as the customer grows, and is hard to game. Test: "As a customer uses more of this metric, do they get more value?" If not, the price doesn't track value. Common metrics: per seat, per usage, per feature, per contact or record, per transaction, flat fee. The metric then decides the model (flat, usage, tiered, per user, feature, credit, outcome, or hybrid).

## 6. Build good-better-best tiers
- **Good:** core features, limited usage, low price.
- **Better (recommended):** full features, reasonable limits, the anchor price.
- **Best:** everything plus advanced features, typically 2–3x the Better price.

Differentiate tiers by feature gating, usage limits, support level (email, priority, dedicated), or access (API, SSO, custom branding).

## 7. Research willingness to pay, and read it honestly
- **Van Westendorp:** four questions (too expensive, too cheap to trust quality, expensive but might consider, a bargain). The intersections give an acceptable range and candidate prices to test. The named "optimal price point" is a survey intersection, not proof of revenue or profit maximization, and the four questions alone don't estimate conversion, churn, or demand at a new price.
- **MaxDiff:** show sets of features and ask which is most and least important. Use the result to decide tier packaging.

## 8. Decide whether to raise prices
Signs it may be time:
- **Market:** competitors raised prices, prospects don't flinch, or buyers say "it's so cheap."
- **Business:** very high conversion (above 40%), very low churn (below 3% monthly), strong unit economics.
- **Product:** significant value added since the last pricing, or a more mature product.

Strategies: grandfather existing customers, announce 3–6 months ahead, tie the increase to added value, or restructure plans.

## 9. Roll out a price change in stages
1. **Test on new customers first.** They have no anchor and no relationship at stake, so they give a clean read before any existing account is touched.
2. **Don't grandfather forever.** Treat it as a transition with a grace period. The upstream example: a customer at $50/mo who should be at $250/mo is a $2,400/yr gap subsidized indefinitely.
3. **Move 5–10% of existing customers first.** Watch churn and support volume for a cycle, then expand in staggered waves so there is an off-ramp.
4. **Explain why, months ahead, with a generous option.** For example, lock the old price by moving to annual now, an extended grace window, or a one-time credit. Honor contract and billing dates.

Expect some churn. The accounts most likely to leave over a justified increase are usually the least profitable, highest support, most price-sensitive ones.

## 10. Audit the pricing page
- **Human buyer:** clear tier comparison above the fold, recommended tier highlighted, monthly/annual toggle, a CTA per tier, who each tier is for, FAQ, annual discount callout (17–20%), trust signals.
- **AI-agent readiness:** prices in machine-readable text, not an image or behind "Contact us"; extractable FAQ and objection coverage; per-tier depth stated in text; Product/Offer structured data.
- **Paste test:** give the URL or rendered text to a browsing-capable AI and ask "what are the plans and prices?" A clean miss is a heuristic that agents fetching the page will struggle too.

## Common Failure Modes
- **The $9 trap.** Ultra-low pricing creates false traction from people who would never pay a real price, and it is far harder to raise a price 5–10x later than to start higher. The cheapest customers also churn most.
- **Anchoring on cost or competitors** instead of value and the next best alternative.
- **Treating survey intersections as proof.** Van Westendorp narrows the range to test; it doesn't pick the revenue-maximizing price.
- **Flipping a price for the whole base at once,** with no new-customer test and no staged rollout.
- **Permanent grandfathering** that quietly subsidizes underpriced accounts.
- **A price change with no advance notice or option,** which turns a pricing decision into a resentment moment.
- **Pricing hidden in images or "Contact us"** so buyers and AI agents comparing tools can't quote it.

## Operator Takeaway
In a 0-to-1 line of business, the expensive mistake is usually the first price, not the tenth. Starting too low buys signups that look like validation and makes the later correction painful. Treating the first price as a learning bet, and running increases as a staged rollout with a new-customer test first, turns pricing from a one-time guess into a sequence of cheap, reversible reads.
