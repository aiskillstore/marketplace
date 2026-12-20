# Decide whether to offer a partnership

Start from what guests do. Look for a company that serves them here: a local product launch, a hiring team, a recent workshop buyer or a program with an open application window. Log the source and date in the [tracker](partner-tracker.csv).

## Qualify before pricing

Reject a deal that needs private guest data, control of judging, a hidden sales slot or rights already promised. Check eligibility, local availability and the buying deadline. A question mark calls for one check.

| Prospect ID | Guest need and fit | Why now | Prior spend signal | Budget owner and path | Can approve in time? | Useful without buying? |
|---|---|---|---|---|---|---|
| | | | | | | |
| | | | | | | |

Mark 0 for a mismatch, 1 for indirect evidence, 2 for direct evidence, ? for missing. Trial priority: double fit, timing and guest benefit. Compare only complete rows. A score sets call order. It cannot undo a rejection.

Ask what decision the buyer must make, what they tried, and what result would change that decision. Get a purchasing step, an owner and a date. A friendly reply alone covers no cost.

Decision: propose / check ___ by ___ / defer until ___ / decline because ___.

[Offer sponsorship](https://unicornembassy.com/en/insights/how-to-run-founder-meetup?need=partner&utm_source=github-kit&utm_medium=partner-proposal#event-help) or [a venue](https://unicornembassy.com/en/insights/how-to-run-founder-meetup?need=venue&utm_source=github-kit&utm_medium=partner-proposal#event-help) to Unicorn Embassy.

## Build two deliverable options

Buyer decision ___  guest action ___  takeaway even without a sale ___  proof the buyer accepts ___
For market entry, separate testing a problem from meeting buyers. A small opt-in review can test a problem. A crowd alone cannot show demand.

| Option | Guest activity | Slot and limit | Our work | Their staff, materials and payment | Proof and deadline | Exclusions |
|---|---|---|---|---|---|---|
| Small test | | | | | | |
| Expanded if ___ | | | | | | |

For a clinic, capacity = parallel desks × whole appointments per desk after reset time. Compare with sign-up limits and available staff. Promise the desks and minutes. Leave conversations, sales and introductions open.

## What can each side give?

Start with a bill you expect to pay. A coworking space may offer a room to meet local founders. A camera team may film talks or take photos for a credit and approved portfolio material. A cafe may bring drinks or snacks for a tasting table and a mention in the invitation. A partner can also pay a supplier directly.

Write down the exchange: what arrives, when, who accepts it and what happens if it falls through. For a video, agree on the edit, delivery date and where each side can show it. Offer a chance to meet interested guests. Keep the guest list private.

## How to price a partnership

Count direct expenses first: venue, then food if you serve it, then other bills you need to pay. Deduct only agreed support that replaces a real bill. A free camera crew saves no cash if you never planned to hire one. Split shared bills only once.

What else to include depends on the goal. A community host might cover just the room or pay part of it to reach a new audience. If events earn you money, you can add team time including the final report, a backup budget, the value of rights you give up and a margin. Compare the offer with what the partner could do instead.

Save this **fictional** example privately as price.json. Use whole minor units in one currency. Run `meetup floor price.json`.

```json
{"bills":[[12000,2000],[3000,0]],"cash":4000,"riskLimit":5000,
 "days":[["2027-03-01",10000,0],["2027-03-10",3000,13000]]}
```

Each bill is [cost, confirmed saving]. The room costs 10000 after support. Food adds 3000. Covering both takes 13000. Optional fields `work`, `reserve`, `blocked` (lost business from exclusive rights) and `margin` default to zero. The result is a budget target. Agree the actual price with the partner.

Check cash separately. Enter [date, amount due, money received] for every payment. Include wages you actually owe. Same-day bills come first. Here the gap reaches 9000 before the payment clears, above the 5000 limit. Move a deposit earlier or cut costs. Test late payments too. Transfer only agreed terms to the [deal sheet](deal.md).
