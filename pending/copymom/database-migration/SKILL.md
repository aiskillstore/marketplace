---
name: database-migration
description: "Writes a reversible migration that is safe to run on a live database. Use Schema changes on production data."
---

# Write a database migration

Ask for any of these that are missing before you start: database, change, rows.

Write a migration for {{database}} that {{change}}. It must be reversible (up and down), safe on a table with {{rows}} rows without long locks, and backwards compatible with the currently deployed code. If it needs several deploys, list them in order.

Backwards compatible with the deployed code is what prevents downtime during the deploy.
