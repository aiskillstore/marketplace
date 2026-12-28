---
name: lundproxy-cost
description: "Estimate LundProxy monthly costs and download capacity for per-GB versus fixed Mbps Unlimited Residential plans. Check a transfer window, break-even volume or minimum fitting speed offline. Not for billing, purchases or a custom quote."
---

# Check capacity before comparing price

Use the offline LundProxy MCP tool `cost` or `lundproxy cost --json`. Neither needs credentials. If neither is available, show the matching command with the user's inputs; do not present its output as observed.

## Normalize the workload

Collect monthly transfer in **decimal GB**, metered rate in **USD/GB**, shared speed in **Mbps**, hours per active day, active days per month and average utilization as a percentage. One decimal TB is 1,000 GB; 1 MB/s is 8 Mbps. All workers share the speed. Do not equate requests, threads or ports with Mbps.

Use the actual customer workload. For missing inputs that change a recommendation, ask or label a scenario explicitly. The tool has example defaults, not account values. Use only a speed listed in the tool schema or `lundproxy cost --help`. Never silently round to another tier.

Example MCP arguments for `cost`:

```json
{"gb":5000,"rate":0.5,"mbps":100,"hours":8,"days":30,"utilization":80}
```

Equivalent CLI:

```sh
lundproxy cost --gb 5000 --rate 0.5 --mbps 100 --hours 8 --days 30 --utilization 80 --json
```

## Give the decision

1. Lead with `fitsPlan` and `capacityGB` over the stated window. Do not assume the maximum speed is sustained.
2. If it does **not** fit, do not claim savings. Report the capacity gap and `minimumPlan` if present. If asked to price that alternative, rerun with just its speed changed. If no tier fits, discuss a longer window or a custom quote.
3. If it fits, compare `meteredUSD` and `plan.usd`, then `breakEvenGB`. Positive `savingsUSD` favors fixed speed, negative favors metered by its absolute value, zero is a tie. Avoid division by zero for an empty workload.
4. Describe the result as a monthly estimate using bundled tiers, not a quote. Check [current pricing](https://www.lundproxy.com/pricing.html) before a purchase. Do not use this calculation to price thread, per-port or custom contracts.
