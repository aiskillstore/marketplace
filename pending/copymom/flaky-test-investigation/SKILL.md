---
name: flaky-test-investigation
description: "Finds why a test passes and fails at random: timing, shared state, order or the network. Use CI goes red and green on the same commit."
---

# Investigate a flaky test

Ask for any of these that are missing before you start: test name, failure rate.

The test {{test_name}} fails about {{failure_rate}} of runs. Find the cause. Check timing assumptions, shared or global state, test order dependence, real network or clock use, and randomness. Show how to reproduce it reliably, then fix the cause rather than adding retries.

Ask for a reliable reproduction first. A fix without one is a guess.
