---
name: customer-discovery-synthesis
description: "Clusters 10 to 20 interview transcripts into ranked pain points, exact buyer quotes, and willingness-to-pay signals."
---

# Customer Discovery Synthesis

Cluster 10 to 20 interview transcripts into ranked pain points, exact buyer quotes, and willingness-to-pay signals. The output should tell the team what to build, what to ignore, and what buyers already pay to solve.

## Inputs
- 10 to 20 transcripts or detailed notes from one buyer segment.
- Interview guide used, including any leading questions to discount.
- Segment definition: role, company size, and workflow.
- Any existing product hypothesis to test, not to confirm.

## Protocol
1. Tag each interview with role, segment, and date.
2. Extract pain statements as the buyer described them. Keep the quote.
3. Cluster pains that describe the same job and the same failure. Do not cluster on a vendor feature name.
4. Rank clusters by frequency, severity, and whether the buyer already spends time or money on a workaround.
5. For each top cluster, keep two to four exact quotes.
6. Mark willingness-to-pay signals separately from interest signals.
7. List contradictions: buyers who do not feel the pain, or who would not pay.
8. End with three implications: build, test, and ignore. Each implication cites the cluster evidence.

## Quality Gates
- Every ranked pain has a count and at least one quote.
- Quotes stay attributed to a role, not a named person, unless the founder cleared the name.
- Willingness-to-pay is not inferred from enthusiasm.
- Contradictions stay in the memo.
- Leading-question answers are labeled and down-weighted.

## Before vs. After
Before: "Everyone wants a dashboard. Pricing came up a few times."
After: ranked pains with counts, exact quotes, workaround spend, and a split between interest and willingness to pay.

## Failure Modes
- Mixing two segments in one ranking.
- Rewriting quotes into slogans.
- Treating a feature request as a pain.
- Dropping the interviews that contradict the preferred roadmap.
