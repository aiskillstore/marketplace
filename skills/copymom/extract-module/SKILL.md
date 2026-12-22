---
name: extract-module
description: "Pulls a piece of logic out into its own module with a clear interface and tests. Use A file does too many things."
---

# Extract a module

Ask for any of these that are missing before you start: concern, file, new path.

Extract the {{concern}} logic from {{file}} into a new module at {{new_path}} with a small, clear interface. Move the related tests or write new ones, update all callers, and keep behaviour identical. Show the new interface before moving the code.

Reviewing the interface first is cheaper than reviewing the whole move.
