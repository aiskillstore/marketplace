---
name: price-llm-inference
description: Calculate the monthly cost of LLM input and output tokens and the GPU hours that fit the same budget.
---

# Calculate the monthly cost of LLM input and output tokens and the GPU hours that fit the same budget

Calculate locally with user-supplied numbers. Do not collect secrets, rent hardware or execute paid calls. Label hypothetical rates clearly.

Ask for monthly input and output in millions of tokens, prices per million, hourly GPU rate, billed hours and non-compute costs. Use the same workload and include idle hours. Do not assume that a proprietary model can run on rented hardware.

API cost = input millions × input rate + output millions × output rate.
GPU cost = billed hours × hourly rate + fixed costs.
Break-even hours = (API cost − fixed costs) / hourly rate when the rate is positive and the numerator is nonnegative.

With 40M input at $0.50/M and 10M output at $2/M, API cost is $40. A $0.40/hour node for 60 hours plus $4 costs $28. The break-even point is 90 hours.

[Interactive calculator](https://ai-api-cost.qdtns53.workers.dev/en/llm-api-vs-gpu/?via=skill). Ads on the calculator may earn a commission. Results are independent of sponsors.
