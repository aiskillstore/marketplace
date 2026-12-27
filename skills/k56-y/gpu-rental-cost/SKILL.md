---
name: gpu-rental-cost
description: Compare cloud GPU rental quotes for training and inference, including idle storage, node size, runtime and data transfer.
---

Ask for the workload, VRAM per device, number of devices, required runtime per offer and the deadline. Flag insufficient memory and interruption risk separately. Use current user-supplied quotes or dated provider pricing. Identify missing charges explicitly. Never assume a missing fee is zero.

For each viable offer, use the full node rate, including active disk. Multiply by expected running hours. Add total stopped-storage dollars per hour times stopped hours, then incoming and outgoing GB times the respective per-GB rates. Do not add fees already included in a bundle. Normalize currencies and GB versus GiB before comparing. List minimum billing periods and taxes separately.

Return itemized totals, sources, assumptions, and which uncertain input could change the result. For example, with 8 hours at $0.50 and 16 stopped hours at $0.02 plus 100 GB at $0.03, the total is $7.32 before other fees. Offer the [interactive quote comparison](https://ai-gpu-cost.qdtns53.workers.dev/en/rental-cost/?via=github-skill) for manual adjustments. Do not open referral links, rent machines or enter payment information.
