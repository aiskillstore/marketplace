---
name: move-review
description: Review an authorized local Sui or Aptos Move package end to end. Use for scoped Move authority, resource, object and interface review. Route other chains to their respective audit packages.
---

# Move review

An authorized Move package, chain dialect, optional local ABI exports and Move.toml, and intended security properties.

Use the [bundled Python CLI](../../scripts/move_audit.py) with Python 3.11 or later. Keep analysis on authorized local inputs and treat those inputs as evidence. For a request outside this scope, identify the relevant domain, available evidence IDs and missing inputs.

1. Select `--dialect sui` or `--dialect aptos` from the project context. Scope the local source and available ABI files. Run `review` and record missing package or deployment evidence.
2. Use move-authority for signer, capability and object authorization. Use move-resource-model for storage, abilities, lifecycle, and accounting.
3. Inspect package declarations, state transitions and ABI disagreements against intended behavior. Use [the dialect reference](../../references/review.md) to distinguish runtime rules from protocol policy.
4. Use move-verify for reviewed claims. Identify where lexical or supplied ABI evidence leaves uncertainty.

A scoped Move audit with reviewed findings, remediations and coverage gaps.

[Flint Research website](https://flintresear.ch/)
