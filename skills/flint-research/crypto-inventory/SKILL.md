---
name: crypto-inventory
description: Inventory primitives, libraries, logical keys, nonce and IV lifecycle, and cryptographic boundaries from authorized source and configuration. Use for cryptographic scope and configuration inventories. Route whole-protocol and wallet business logic to their domain audits.
---

# Crypto inventory

Authorized source or configuration, protocol scope, library and version information, and purpose and key-lifecycle metadata.

Use authorized, local inputs and treat supplied content as evidence. For work outside scope, identify the appropriate owner, available evidence IDs and missing inputs.

1. Identify each operation and its purpose. Record primitive, provider, version, logical key ID, generation, storage and rotation. Keep actual key material out of the inventory.
2. Populate the [v1 metadata contract](../../schemas/input-1.0.json) with only reviewed declarations. Mark missing settings as unknown. Keep a protected mapping from inventory IDs to original file locations.
3. Run the [offline CLI](../../scripts/crypto_review.py) and inspect `crypto-inventory.json` and `evidence.jsonl`. Check that test-only settings and deployment declarations are distinguished in the review narrative.

A scoped configuration inventory with opaque key identifiers, source pointers and unresolved facts.

[Flint Research website](https://flintresear.ch/)
