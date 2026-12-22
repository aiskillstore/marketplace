---
name: memory-leak
description: "A step-by-step hunt for memory that grows and never comes back. Use A process that needs regular restarts."
---

# Find a memory leak

Ask for any of these that are missing before you start: service, start, end, period.

Memory in {{service}} grows from {{start}} to {{end}} over {{period}} and never drops. List the likely causes in this codebase (caches without limits, listeners not removed, timers, closures holding large objects), show how to take and compare heap snapshots, and propose a fix with a way to confirm it.

Comparing two heap snapshots taken minutes apart shows what is actually growing.
