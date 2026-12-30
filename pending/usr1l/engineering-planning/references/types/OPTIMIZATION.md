# Optimization

## Investigation

- Identify the slow or costly operation, affected users, representative workload and primary metric. Check existing measurements for workload, environment, configuration and measurement boundaries.
- Use traces or profiles to locate the bottleneck when available. Label suspected causes as hypotheses.

## Decision rules and safeguards

- If measurements are missing or incomparable, plan a reproducible baseline first. Let the evidence determine which change to pursue. Reserve improvement claims for comparable before and after results.
- Protect correctness and identify costs the change could shift elsewhere, such as memory use, tail latency or throughput under contention.

## Planning adaptations

- In sections 2 and 6, distinguish the observed baseline from the target. State what improvement matters and which regressions would disqualify it.
- In section 9, sequence measurement, diagnosis and one isolated change at a time. Specify when to revert a change that misses the target or causes regressions.
- In section 10, compare the same inputs under matched conditions, controlling warmup, cache state and concurrency where relevant. Repeat measurements to assess variability, check equivalent outputs and report the uncertainty in the measured effect.
