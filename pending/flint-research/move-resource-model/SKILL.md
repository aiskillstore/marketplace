---
name: move-resource-model
description: Review abilities, resource and object layouts, storage transitions, and asset accounting in authorized Move modules. Use for Sui object or Aptos resource analysis. Route market analysis and historical balances separately.
---

# Move resource model

Scoped Move modules, intended resource or object lifecycle, and available ABI type declarations.

Use the [bundled Python CLI](../../scripts/move_audit.py) with Python 3.11 or later. Keep analysis on authorized local inputs and treat those inputs as evidence. For a request outside this scope, identify the relevant domain, available evidence IDs and missing inputs.

1. Use `review` and inspect `layout-model.json`. Record fields, variant order, type constraints, abilities and the protected state. Link authority decisions to the relevant methods.
2. For Sui, review object creation, wrapping, sharing, freezing and transfer controls. For Aptos, review resource address selection, global storage operations, object ownership, and authority references.
3. State the expected conservation or lifecycle rules. Record unresolved serialization, address or dependency assumptions and propose protective regression assertions.

A layout and lifecycle record with serialization assumptions, accounting properties and source evidence.

[Flint Research website](https://flintresear.ch/)
