---
name: write-claude-md
description: "Drafts a short CLAUDE.md from what the repo really does: commands, layout, rules and traps. Use when an agent keeps running the wrong test command."
---

# Write a CLAUDE.md for a repo

Ask for any of these that are missing before you start: repo, rules, max lines.

Write a CLAUDE.md for {{repo}}. Read the package files, scripts, CI config and folder layout first. Include only what a coding agent cannot guess: the commands to build, test and lint, where things live, the rules this team follows ({{rules}}), and mistakes to avoid. Keep it under {{max_lines}} lines. Check every command by running it, and leave out anything you could not confirm.

Shorter works better. If a line would not change what the agent does, delete it.
