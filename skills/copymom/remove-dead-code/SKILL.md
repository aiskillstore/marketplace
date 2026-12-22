---
name: remove-dead-code
description: "Finds unused functions, files and flags, proves they are unused, and removes them safely. Use Old features were removed but code stayed."
---

# Find and remove dead code

Ask for any of these that are missing before you start: path.

Find dead code in {{path}}: unused exports, files nothing imports, feature flags that are always on or off, and unreachable branches. For each, show the evidence it is unused (searches you ran). Remove only what is proven unused, and list anything that might be used dynamically.

Ask for the evidence. Dynamic imports and reflection make "unused" easy to get wrong.
