---
name: performance-review
description: "Finds the slow parts of a change, such as N+1 queries and work on hot paths, with a measurement plan. Use A page or endpoint got slower after a change."
---

# Performance review

Ask for any of these that are missing before you start: target, scale.

Review {{target}} for performance problems: N+1 queries, repeated work inside loops, unbounded memory, blocking I/O on a hot path, and missing indexes. Rank findings by expected impact at {{scale}}. For the top one, propose a change and how to measure before and after.

Give a realistic scale, like "10k rows per user". Otherwise every micro-optimisation looks important.
