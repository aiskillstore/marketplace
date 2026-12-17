---
name: query-n-plus-one
description: "Finds and removes N+1 query patterns with measured before and after counts. Use List pages that get slower as data grows."
---

# Fix N+1 queries

Ask for any of these that are missing before you start: area, n.

Find N+1 query patterns in {{area}}. For each, show the code path, how many queries it runs for {{n}} items, and rewrite it to use a join, batch load or preload. Measure the query count before and after in a test.

A test that asserts the query count keeps the fix from regressing.
