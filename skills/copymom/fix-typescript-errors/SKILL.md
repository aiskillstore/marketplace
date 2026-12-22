---
name: fix-typescript-errors
description: "Clears type errors by fixing the types, with no any, no casts and no ignored lines. Use after a library upgrade breaks the types."
---

# Fix TypeScript errors without any

Ask for any of these that are missing before you start: scope, type command.

Fix the TypeScript errors in {{scope}}. Run {{type_command}} and group the errors by cause before you edit. Fix the source type, so that several errors go away at once. Do not use any, non-null assertions, casts or ts-ignore. If one is truly needed, stop and explain why. Do not change what the code does at run time. If an error reveals a real bug, report it separately.

Grouping first matters: fifty errors usually come from three or four wrong types.
