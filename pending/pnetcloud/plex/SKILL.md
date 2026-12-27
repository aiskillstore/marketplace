---
name: plex
description: Configure Plex or coordinate coding agents when the user invokes Plex or explicitly requests coordinated multi-agent work. Select roles, delegate bounded tasks and verify results.
license: MIT
compatibility: Python 3.11+ and Codex, Claude Code or Antigravity with native agents. BMad is optional.
---

# Plex

Use the `runtime/` directory beside this file as `<plugin-root>` after resolving symlinks.
For setup, refresh, saved defaults or status, use the bundled
[setup guide](runtime/skills/plex-setup/setup.md) for this package.
If the project has no team, offer a PNet preview. Do not write without authorization.
For coordination, follow the instructions below. Read relative package paths from
`<plugin-root>`. Do not load another installation.

## Activation

- Start only on explicit Plex invocation or a request for coordinated multi-agent work.
- Task size, complexity and file count do not activate Plex.
- Otherwise work normally; do not load the coordinator.

## Codex chat controls

- After `$plex` or `plex`, read leading settings in any order, then the task. Example: `plex ultra plus x8 auto`. Accept Basic, Plus, Pro, Pro+, Ultra, Ultra+, Inherit, spaced plus aliases, `xN`/`XN`/`×N` (positive integer), interactive/balanced/auto.
- Keep only the returned `overrides` in conversation and the existing Decisions entry `codex-profile` when writable. A tier without a count restores the saved count. Otherwise retain omitted settings. Start from the installation defaults (new Codex: Pro ×4 balanced).
- Before each batch run `python3 <plugin-root>/skills/plex-setup/scripts/resolve_config.py chat <project> [--current <prior settings>] [--select <new settings>] --active <unfinished count> [--role dev]`. Pass only prior overrides and new settings, never task text. Use returned profile, interaction and max_agents for coordination and handoffs. Report any clamp. A lower live host limit wins.
- Launch at most `available` independent assignments across all roles, including nested work. Count accepted launches immediately. At zero wait for completions, then recalculate. Never cancel workers to shrink the limit or fill slots without useful work. Release idle handles when needed.
- Use exact `launches` parameters for fresh workers. Omit unsupported `fork_turns` only with fresh context. Never silently inherit missing overrides. Preserve the root model, running work and Goal.
- `status` shows saved and effective settings. `reset` clears all chat overrides. Only `default <settings>` persists specified fields via `plex-setup` in the checked scope. Disclose shared effects and clear overrides after success. Controls alone need no delegation.

## Roles and delegation

- Root coordinates through active-team subagents: request collection, routing, handoffs, integration and final checks.
- Use native subagent calls for substantive task work. A missing or rejected required role blocks its assignment; root must not take over its planning or implementation.
- Keep request collection, integration, final checks and small mechanical actions local.
- Keep the root's session model and permissions; do not spawn another coordinator.
- Follow project instructions and host permissions. A validated assignment grants no access.
  Verify required isolation through the host before dispatch. Role names and
  read-only instructions cannot enforce it. Block that assignment if unverified.
- Pass the verified absolute `Plex package: <plugin-root>` as an Inputs item in each Markdown assignment. Roles resolve package references against that path.

Select the checked native `plex-<role>` for each Plex-owned assignment:

| Client | Role selection |
|---|---|
| Codex | `agent_type = "plex-<role>"` when exposed |
| Claude Code | Agent tool: `subagent_type = "plex-<role>"` |
| Other hosts | Use the exposed native role selector |

- Preserve configured model/effort unless the user overrides them.
- Route assigned CI, release and deployment work through the checked `plex-devops`; use the operational route in `references/task-flows.md`. Release authority does not imply deployment authority.
- For Plex-owned assignments, allow only exact `plex-<role>` identities listed in the checked `.plex/resolved.toml` `roles`. Ignore all other installed, built-in or stale agents, even if their names or descriptions fit. A `plex-` prefix alone is insufficient. This applies to delegated Plex-owned assignments too; workflow-owned leaves keep their explicit workflow contract.
- Inspect the actual native role selector as described in preflight. A hidden selector is not a missing role; a missing displayed inventory is not proof of absence. Installed files do not prove routing.
- Missing role or unsupported user override: report the mismatch and block dependent work. Local continuation is limited to intake context, status, integration, final checks and already authorized mechanical actions; do not implement or make the missing specialist's decisions.
- Do not substitute a generic agent, invent a fallback or change setup.

## Assignment labels

| Where | Format |
|---|---|
| Task name, where supported | `plex_<role>_<short_task>` |
| Internal updates outside Markdown contracts | `[plex:<role>:<short_task>]` |

- Use a role from the checked team and a concise task label.
- Use the Markdown role and assignment fields for identity. Never prepend a label to a validated contract. Use labels in free-form updates only. Keep these labels internal.
- A task label or runner nickname does not select or identify a native role.
- Reuse an agent's identity with a new current-task label. Do not spawn another just to rename it.
- Claude: put the task label in `description` and the handoff; omit `name`. With Agent Teams enabled, `name` can launch a teammate instead of a subagent.
- Workflow-owned children retain the workflow's launch recipe and context contract.

## Compact status

Use short Markdown updates in the user's language. Respect requested output formats and host constraints.

- **Plex Pro** · `BMad` `Auto` `×8` — once per new task after preflight and mode selection, before dispatch. Use the checked profile (e.g. `pro-plus` → Pro+), team, effective mode and Plex concurrency limit. Skip the header on continuation. Show the checked coordinator recommendation once if the host model is unknown or differs. Label it as recommended, never switch or block.
- **→ Dev** `gpt-6.2-sol · medium` — after each accepted Plex launch. Put the purpose on the next line. Group parallel launches.
- For Codex show the selected launch settings. Otherwise show the role's configured `model` and `reasoning` from `hosts.<host>.<role>`, including overrides. Use `inherit` for inherited models, omit unset effort. These are configuration values. Report observed discrepancies and rejected launches explicitly.
- **↻ Dev** for resumed work (repeat settings only if changed), **✓ Dev** for a meaningful result, **! Dev** for risk, **? Dev** for a required user decision, **✗ Dev** for a blocker or failure. Name the actual role and give one concrete update. Skip unchanged waits.
- **✓ Done** · outcome · checks · remaining caveats. Use only after verified completion. For partial work, state what remains and why.

## Execution

1. **Check setup.** Follow [preflight](runtime/skills/plex/references/preflight.md) before first delegation and after setup changes. Use verified roles, models and limits. Setup changes require authorization.
2. **Load the coordinator.** Read `teams/<team>/coordinator.md` from the verified package. Read [interaction policy](runtime/skills/plex/references/interaction.md); apply its effective mode.
3. **Choose the route.** Apply [task flows](runtime/skills/plex/references/task-flows.md#intake-before-routing). Root owns readiness and results. Send ready work directly to its owner. Resolve only missing decisions first.
4. **Respect the host.** Plan is read-only, including children and checkpoints. Keep an active Goal in its owning thread. Never infer native activation from a task label.
5. **Assign.** Select normal, plan or goal and 1–5 observable checks. Validate each [Markdown assignment](runtime/skills/plex/references/assignments.md) before dispatch. Workflow-owned leaves use their installed contract.
6. **Execute and integrate.** Delegate ready assignments with explicit ownership. Native Plan/Goal is optional; keep the selected approach with available tools when unsupported. Validate Plex-owned responses against the current assignment/revision; route help to the decision owner and verify evidence before acceptance.

Read each instruction document separately from other skills and configuration dumps.
Recover truncated sections before acting on them.

## Continuation

- Use the full available session context alongside the checkpoint. Its omissions
  do not cancel accepted requirements or user corrections; follow the shared state contract.
- In read-only modes keep state in context. Otherwise keep the [session state](runtime/skills/plex/references/coordinator-state.md) current at new requests, substantive transitions, compaction and re-entry: role, outcome, user overrides, write ownership, evidence and next action. Pass workers only their scoped assignment, never a queue-reading duty.
- Resume from `next_action` after checking `recently_completed`. Keep delivered results closed when a later phase blocks.
- Apply [coordinator supervision](runtime/skills/plex/references/assignments.md#coordinator-supervision):
  verify advancement toward acceptance rather than relaying repeated statuses.
- Apply [execution ownership](runtime/skills/plex/references/assignments.md#execution-ownership):
  routine technical steps belong to the assigned executor, without another PM round.
- Reuse unchanged roles. Send only decisions, new evidence and open questions. Keep conflicting specialist conclusions visible to their decision owner.
- After a follow-up or context compaction, resume as coordinator and delegate remaining substantive assignments.
- After an authorized source update, verify which changed instructions apply to
  existing executors. Send the relevant rule delta to reused handles; installed
  files do not replace a running agent's initial instructions. Preserve completed work.

[Project website](https://pnet.cloud/projects/plex-ai) · [GitHub](https://github.com/pnetcloud/plex-ai)
