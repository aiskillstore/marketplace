---
name: split-pull-request
description: "Splits a large change into a stack of small pull requests that are each reviewable. Use Pull requests nobody wants to review."
---

# Split a big pull request

Ask for any of these that are missing before you start: branch, size.

The branch {{branch}} has {{size}} of changes. Propose how to split it into small pull requests that each build, pass tests and make sense alone, in the order they should merge. For each, list the files and a one-line description.

Each slice must build on its own. Asking for that up front keeps the plan realistic.
