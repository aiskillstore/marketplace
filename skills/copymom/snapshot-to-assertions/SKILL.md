---
name: snapshot-to-assertions
description: "Turns brittle snapshot tests into assertions that say what actually matters. Use Snapshot diffs nobody reads anymore."
---

# Replace snapshot tests with real assertions

Ask for any of these that are missing before you start: test file.

The snapshot tests in {{test_file}} break on every harmless change. Replace them with focused assertions on the behaviour that matters: visible text, roles, key attributes and states. Keep coverage the same and explain what each new assertion protects.

Querying by role and visible text makes tests survive refactors.
