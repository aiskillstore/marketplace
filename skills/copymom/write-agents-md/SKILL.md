---
name: write-agents-md
description: "One instruction file that Codex, Cursor and other coding agents can all read. Use when your team uses more than one coding agent."
---

# Write an AGENTS.md

Ask for any of these that are missing before you start: repo, checks, off limits.

Write an AGENTS.md at the root of {{repo}} that works for any coding agent. Sections: what the project is in two sentences, setup, the exact commands for {{checks}}, code style that the linter does not enforce, and what never to touch ({{off_limits}}). Use plain instructions, not explanations. If the repo already has a CLAUDE.md or Cursor rules, reuse what is still true and list what contradicts the code.

Name the folders an agent must not edit. It is the line that prevents the most damage.
