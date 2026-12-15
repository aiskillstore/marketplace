# Interactive project setup

Use the helper convention in [SKILL.md](../SKILL.md). Ask only for missing information, one short step at a time. Wait for answers. Carry forward choices already made during installation.

1. **Where are we working?** Offer this folder, another existing folder, or a disposable practice project. For practice use a fresh temporary directory and fictional goals. Verify Python 3.10+ with fcntl, a local filesystem, and helper availability with `view HELP --format markdown`. Do not install system dependencies silently.
2. **What already exists?** Inspect project instructions and relevant plans. If .tasktrail exists, stop before setup. Follow the repository migration guide in docs/agents.md with the user. Check for .backonthread including symlinks. If present, run `list` and preview the requested stack. Never reinitialize, import chat history, transfer ownership or replace existing files during setup. For damaged or linked state stop and explain recovery. If this is an existing BackOnThread project, skip initialization and offer only missing documents or guidance.
3. **What should we accomplish?** Ask for the first outcome and how the user will know it is finished. Propose the next concrete step, known constraints, and one or two milestones. Confirm corrections. Example for practice: prepare a field guide, finish when a reviewer can follow it, start by outlining the first walk.
4. **Show the plan before writing.** Name the exact project folder, initial task, proposed files and any existing documents to preserve. Offer state only or the full project setup. Explain that .backonthread is private local state while ordinary Markdown documents may be shared through Git. Wait for approval.
5. **Initialize once.** For a new project run `init GOAL DONE NEXT`. Verify `list` and `--stack main resume` show mine and revision 1. For the full setup create only approved missing files using the examples below. Reuse existing project documents in place. Never follow symlinks for writes. If interrupted, inspect what succeeded before continuing.
6. **Make the next chat work.** Offer to append just the block in [AGENTS.md](AGENTS.md) for Codex, Google Antigravity or GitHub Copilot, or [CLAUDE.md](CLAUDE.md) for Claude Code to the corresponding project instructions. Preserve other text. Skip an existing block. Discuss conflicting navigation rules first. This is optional for users who prefer to invoke BackOnThread by name.
7. **Offer optional features once.** For new installations ask “Keep Standard mode, or review optional startup hooks and shared SQLite for cross-project lookup?” Standard keeps project JSON and starts no service. Skip this question if already answered. If the user wants details, read [the runtime guide](runtime.md). Explain scope, paths, resource use, approval and rollback before changing anything. Treat migration and hook settings as separate choices.
8. **Demonstrate.** Show STATUS and ROADMAP, report the saved location and ask whether to begin the next action or explore HELP. For another chat, suggest “BackOnThread, preview main and tell me where we stopped.” A successful read requires no transfer.

## Example documents

Adapt these to the user's language and approved answers. Omit unknown details.

**PROJECT.md**

    # Field guide
    Help new walkers follow a neighborhood route.
    Done when a reviewer can follow the guide without assistance.
    Use the approved trail map. Keep location notes private.

**ROADMAP.md**

    # Field guide milestones
    - [-] Draft a route — Start with the first walk
    - [ ] Verify the route with a reviewer

**stacks/main.md**

    # main · First walk
    - [-] Outline the first walk
    - [ ] Check directions against the trail map

Use [x] for completed work, [-] for current work and [ ] for planned work. The first line of a stack file identifies its exact key. Keep the queue and project milestones distinct.

## Multiple projects

For an additional independent effort in the same project, offer a named stack. For a separate project, repeat setup in its own folder. To show nested projects together, offer to add approved relative descendant directories to backonthread-projects.json in the parent, for example `["guide", "guide/maps"]`. Read and preserve existing valid entries, never auto-discover folders, and exclude this file from Git before adding private paths. Check TREE and STACK ALL. Use the child's root for its own status and timeline.

## Stack lifecycle

Use **DONE** to finish the current task. Include the result, decisions, evidence and any remaining issues. A child returns you to its parent and gets a saved name such as `main@2`. Use **REOPEN main@2** to pick it up again. **RELEASE** leaves unfinished work available. **ARCHIVE** keeps inactive work out of normal navigation.

STACK, STACK ALL, TREE and REVIEW show unfinished work first. Use the counted filters to find completed or archived work. Filters change only the preview.
