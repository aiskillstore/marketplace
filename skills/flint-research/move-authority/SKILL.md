---
name: move-authority
description: Map entry visibility, signer parameters, capability custody, object authority and upgrade authorization for scoped Sui or Aptos Move. Use for authorization review of local source. Route historical transaction tracing to Blockchain Forensics.
---

# Move authority

Local Move source and the expected roles, trusted package identities, object ownership modes or signer relationships.

Use the [bundled Python CLI](../../scripts/move_audit.py) with Python 3.11 or later. Keep analysis on authorized local inputs and treat those inputs as evidence. For a request outside this scope, identify the relevant domain, available evidence IDs and missing inputs.

1. Use `review` and inspect `authority-map.json`. Record transaction entries, public and package or friend calls, signer parameters and capability type hints.
2. For Sui, confirm ownership mode, object identity, shared-object checks and the custody of upgrade or administrative capabilities. For Aptos, confirm signer and account-address binding, delegated authorities, object references and package upgrade controls.
3. Document where authorization is enforced and where it depends on external state or policy. Treat lexical markers and parameter names as evidence to verify.

A source-linked authority map with entry points, required authorities, upgrade controls and unresolved custody evidence.

[Flint Research website](https://flintresear.ch/)
