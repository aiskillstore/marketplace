---
name: convert-to-typescript
description: "Migrates a JavaScript file to TypeScript with real types, not a wall of any. Use Gradual TypeScript migrations."
---

# Convert a file to TypeScript

Ask for any of these that are missing before you start: file.

Convert {{file}} to TypeScript. Infer real types from how the code is used and from its callers, avoid any (use unknown and narrow where needed), keep behaviour identical, and fix type errors in callers without changing their logic. List any place where the types revealed a real bug.

Type errors in callers often point at real bugs. Asking for them separately surfaces them.
