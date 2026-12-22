---
name: find-hardcoded-config
description: "Lists keys, URLs and limits buried in code, and where each should live. Use before you make a repo public."
---

# Find secrets and hardcoded settings

Ask for any of these that are missing before you start: scope, config system.

Search {{scope}} for secrets and settings that are written into the code: keys, tokens, passwords, internal URLs, account ids, limits and feature switches. Also check the Git history for secrets that were removed later. Show a table with file and line, what it is, how serious it is, and where it should live in {{config_system}}. Show only the first four characters of any secret. Do not change anything yet. For every real secret, tell me to replace it, because deleting the line is not enough.

A secret that was ever committed is not secret any more. Replace it, then clean up.
