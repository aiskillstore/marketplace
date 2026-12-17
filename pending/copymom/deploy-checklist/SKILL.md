---
name: deploy-checklist
description: "A checklist of what to verify before shipping a risky change, and how to roll back. Use Releases with database changes."
---

# Pre-deploy checklist

Ask for any of these that are missing before you start: change.

Write a pre-deploy checklist for {{change}}. Include migrations and their order, feature flags, config and secrets, monitoring to watch, a smoke test, and a rollback plan with the exact steps. Note anything that cannot be rolled back.

Naming what cannot be rolled back is the most useful line in any deploy plan.
