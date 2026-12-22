---
name: sql-query-review
description: "Checks a query for correctness, injection and performance, and suggests indexes. Use Slow queries in production."
---

# Review a SQL query

Ask for any of these that are missing before you start: database, query, rows.

Review this SQL for {{database}}: {{query}}. Check correctness (joins, NULLs, duplicates), injection risk in how it is built, and performance at {{rows}} rows. Suggest indexes with the exact CREATE INDEX statement and explain the query plan you expect.

NULL handling in joins and NOT IN is where correct-looking queries go wrong. The prompt asks for it.
