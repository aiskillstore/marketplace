---
name: move-diff
description: Compare two authorized revisions of the same Sui or Aptos Move package for changed functions, layouts, abilities, friends and manifest declarations. Use for local interface or upgrade review. Route cross-chain provenance to the appropriate domain.
---

# Move diff

Two local versions of the same dialect with scoped source modules, local ABI exports, or both.

Use the [bundled Python CLI](../../scripts/move_audit.py) with Python 3.11 or later. Keep analysis on authorized local inputs and treat those inputs as evidence. For a request outside this scope, identify the relevant domain, available evidence IDs and missing inputs.

1. Run `diff` for the selected dialect and matching scopes. Compare entry and visibility flags, type bounds, parameters, ordered layout declarations, named addresses and friends.
2. Check each change against both revisions. Identify affected entry callers and persisted resources or objects. Review upgrade authority, deployment policy and migration separately.
3. Use move-verify for supported findings. Record areas where ABI format, address differences or source coverage limit comparison.

Evidence-linked changes and an assessment of compatibility risks, migration needs and coverage gaps.

[Flint Research website](https://flintresear.ch/)
