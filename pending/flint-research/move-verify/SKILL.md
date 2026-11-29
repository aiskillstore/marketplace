---
name: move-verify
description: Independently review and render findings for authorized Sui or Aptos Move source. Use for exact citations, hashes, verdict, reviewer rationale and remediation. Route an initial full-package review to Move Review.
---

# Move verify

The authorized source revision, scoped finding records and optional supplied protective regression outcomes.

Use the [bundled Python CLI](../../scripts/move_audit.py) with Python 3.11 or later. Keep analysis on authorized local inputs and treat those inputs as evidence. For a request outside this scope, identify the relevant domain, available evidence IDs and missing inputs.

1. Confirm the exact cited source, the recorded file digest and line range, and the chain-specific assumptions. Record counterevidence and how it changes the verdict.
2. Follow [the finding format](../../README.md). Record the person who actually reviewed the claim independently. Keep unresolved claims visible.
3. Run `review --findings` on the original scope. Review generated artifacts and coverage before sharing them.

A validated Move report and portable evidence and claim records.

[Flint Research website](https://flintresear.ch/)
