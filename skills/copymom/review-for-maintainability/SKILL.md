---
name: review-for-maintainability
description: "Looks past bugs to the cost of living with the code: naming, duplication, coupling and tests. Use Code that works but will be hard to change."
---

# Review for maintainability

Ask for any of these that are missing before you start: diff, area.

Review {{diff}} for maintainability, not correctness. Point out unclear names, duplicated logic, hidden coupling, functions doing too much, and missing tests that would make future changes risky in {{area}}. For each, show the smallest change that helps. Skip style issues a linter would catch.

Excluding linter-level issues keeps the review on things only a human (or agent) can judge.
