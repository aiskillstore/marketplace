---
name: questlog
description: "Use the release binary ghostpaw-questlog to manage local tasks, calendar commitments, and recurring work. Use when planning, executing, reviewing, or organizing work."
license: "MIT"
compatibility: "Release binary ghostpaw-questlog (no runtime needed); MCP stdio via ghostpaw-questlog mcp."
---

# questlog

## Install

Linux/macOS:

```sh
curl -fsSL https://raw.githubusercontent.com/GhostPawJS/questlog/main/install.sh | sh
```

Installs `~/.local/bin/ghostpaw-questlog` after checking SHA256SUMS.

Windows x64 (PowerShell):

```powershell
irm https://raw.githubusercontent.com/GhostPawJS/questlog/main/install.ps1 | iex
```

Run tools as `ghostpaw-questlog ...`; use `~/.local/bin/ghostpaw-questlog` if it is not on PATH.

`questlog` and `ghostpaw-questlog` are the same binary.

- `questlog search <words>` before `add` to avoid duplicates.
- `ghostpaw-questlog add "Write the report" --tag work --due tomorrow`; `questlog add "Review report" --due tomorrow --tag work --tag review` creates timing and tags together.
- `questlog list [--view <view>]`: deliveries, questlines, quests.active, quests.available, quests.blocked, quests.deferred, quests.due_soon, quests.in_progress, quests.missed_scheduled, quests.duplicates, quests.open, quests.overdue, quests.resolved, quests.scheduled_for_day, quests.scheduled_now, repeatables.due_anchors, rumors.
- `questlog start 12 [--force]` starts a quest. Backfill with `questlog add "Past work" --created-at 2026-10-01T00:00:00Z`, `start <id> --at 2026-10-02T00:00:00Z`, then `done <id> --at 2026-10-05T00:00:00Z --outcome "Completed"`. Library: createQuest input now or createdAt; tool: shape_work now or quest.createdAt. Explicit timestamps take precedence over now. createdAt requires integer epoch milliseconds >= 1e12; future values are accepted.
- `questlog done 12 --outcome "Report sent"`
- `questlog search "release"`
- `questlog show 12` or `questlog show rumor:1`; kind:id supports quest, rumor, questline, repeatable_quest (alias repeatable), via inspect_questlog_item.
- `questlog list --view quests.available`
- `questlog quest revise <id> --title "New title"`: revise a quest title.
- `questlog list --count-by tag|prefix`: count filtered quests. `questlog list --count [--tag work]` prints a filtered total before pagination; with --json it prints {total}. Rumor views: rumors or its CLI alias rumors.open.
- `questlog list --view quests.duplicates`: review open quests with similar titles.
- Use `--json` on any plain command, or set `GHOSTPAW_OUTPUT=json`. `list --limit N --offset M` paginates both formats; JSON data includes total, offset, limit, hasMore.
- Calendar inputs: dueAt/scheduledStartAt/scheduledEndAt accept epoch ms >= 1e12 (seconds rejected), ISO datetime, YYYY-MM-DD, today, tomorrow, +Nd/+Nh. Optional top-level tz selects relative local days; calendar days use UTC midnight, dueAt UTC end of day. Nest create fields under quest: {title:string, objective:string, dueAt?:number|string, scheduledStartAt?:number|string, scheduledEndAt?:number|string}. CLI: add TITLE --due tomorrow --tz Europe/Berlin.
- Repeatables: `repeatable create --title TITLE --objective OBJECTIVE --rrule FREQ=DAILY --anchor-at ISO --tz Europe/Berlin`; `repeatable revise <id> --tz <zone|none>`. Facade create uses `repeatableQuest.tz`; update/revise uses `tz` (null clears). Zoned recurrence keeps wall-clock time across DST; no tz keeps UTC behavior.
- Exit codes: 0 ok / 1 error / 2 usage (including missing done --outcome and invalid call input) / 3 needs input or item not found.
- Database: `~/.ghostpaw/questlog.db`; override with `--db` or `GHOSTPAW_QUESTLOG_DB`. Default opens print `using default db <path>` to stderr; suppress with `-q` or `--quiet` or `GHOSTPAW_QUIET=1`. Use one database per project. CLI and MCP reads open it read-only. Missing databases stay absent (CLI exit 3). For an outdated schema (exit 1), run `questlog migrate`. Writes and migrations use WAL. `migrate --json` reports both schema versions.
- `questlog --version` prints the installed version; `questlog skill --short` prints this cheat sheet.
- `questlog skill --list` lists guides; `questlog skill webhooks` reads one.
- Webhooks: `questlog hook add <url>`, `questlog tick --dry-run`, `questlog watch`. Read `questlog skill webhooks` for events, signing, verification, and cron setup.
- `questlog due [--within 15m] [--tag x] [--claim worker]`: due/overdue quests and occurrences; `--claim` returns each item once per consumer; `due --release <key> --claim worker` unclaims; `tick --claim worker` sends `quest.due` webhooks.

## Appendix: MCP and tool calls

Questlog manages local tasks, calendar commitments, and recurring work. Search before creating work, inspect before changing it, and keep uncertain work as rumors. Use unlock prerequisites to sequence work. run_quest refuses blocked starts unless force is true. Review commitments and resolve work with an honest outcome.

### Running inside sandboxed agent harnesses

For writes and migrations, keep the database and its parent directory inside a writable root,
including SQLite's `-wal` and
`-shm` side files. A default DB under `~/.ghostpaw` outside those roots can fail
with `SQLITE_CANTOPEN` or `EPERM` (often exit 70; directory creation failures
may exit 2), even when normal shell permissions allow access. Put the DB inside the workspace with `--db ./state/questlog.db`,
or set `GHOSTPAW_QUESTLOG_DB="$PWD/state/questlog.db"` for CLI/MCP use.

To use an external DB directory, add it when starting the OpenAI Codex CLI
(replace `<dir-with-db>` with its absolute path):

```sh
codex exec --sandbox workspace-write --add-dir <dir-with-db> "Run the GhostPaw CLI"
```

Alternatively, set `sandbox_workspace_write.writable_roots` in
`~/.codex/config.toml` before starting the session:

```toml
[sandbox_workspace_write]
writable_roots = ["/absolute/dir-with-db"]
```


### Calling tools

MCP: connect to ghostpaw-questlog, then call a tool by name with its JSON arguments.

CLI: `ghostpaw-questlog call <tool> '<JSON object>'` or `ghostpaw-questlog <tool> --parameter value`.

Inspect schemas with `ghostpaw-questlog describe <tool>`. Use `--db <path>` to select a database.

### manage_hooks

List or remove outbound webhook targets, run a tick, or inspect pending and failed deliveries.

Use when: Use to operate configured outbound webhooks. Add and test targets with the CLI.

Not for: Use quest tools to change work itself.

Writes: writes_state.

| Parameter | Type | Required | Values / description |
| --- | --- | --- | --- |
| action | string | yes | list, remove, tick, deliveries. Operation. |
| id | integer | no | Target id. |
| dry_run | boolean | no | Preview only. |
| claim | string | no | Consumer for due claims. |
| within | string | no | Due duration such as 15m or 1d. |

```sh
ghostpaw-questlog call manage_hooks '{"action":"list"}'
ghostpaw-questlog call manage_hooks '{"action":"remove","id":1}'
ghostpaw-questlog call manage_hooks '{"action":"tick"}'
```

### search_questlog

Search quests and rumors by text when you need to find an existing item before inspecting or changing it.

Use when: Use this first when the exact quest, rumor, or id is not already known.

Not for: Do not use this when you already know the exact item id and want its full detail.

Read-only.

| Parameter | Type | Required | Values / description |
| --- | --- | --- | --- |
| fts | boolean | no | Use raw FTS5 syntax. Defaults to false. |
| query | string | yes | Text to search for in rumor and quest titles and body text. |
| limit | integer | no | Maximum number of matches to return. |
| kinds | array | no | Optional entity kinds to search. |
| mode | string | no | browse, identify_one. Whether to browse results normally or ask for clarification when several matches are found. |

```sh
ghostpaw-questlog call search_questlog '{"query":"release"}'
```

### review_questlog

Review one operational questlog surface such as available quests, open rumors, blocked work, or due repeatable anchors.

Use when: Use this when you want a dashboard-style list view instead of inspecting one specific item.

Not for: Do not use this when you already know the exact item you want to inspect in depth.

Read-only.

| Parameter | Type | Required | Values / description |
| --- | --- | --- | --- |
| countBy | string | no | tag, prefix. Count quests by tag or title prefix. |
| view | string | yes | deliveries, questlines, quests.active, quests.available, quests.blocked, quests.deferred, quests.due_soon, quests.in_progress, quests.missed_scheduled, quests.duplicates, quests.open, quests.overdue, quests.resolved, quests.scheduled_for_day, quests.scheduled_now, repeatables.due_anchors, rumors. Which operational review surface to return. |
| filters | object | no | Optional filters for supported review surfaces. |
| filters.questlineId | integer | no | Optional questline id used by quest views. |
| filters.tagNames | array | no | Optional tag names used by quest views. |
| filters.includeDeleted | boolean | no | Whether deleted quests should be included in quest views. |
| filters.dayAt | integer | no | UTC timestamp within the day to review for scheduled-for-day. Unit: epoch milliseconds. |
| now | integer | no | Optional evaluation timestamp for time-sensitive views. Unit: epoch milliseconds. |

```sh
ghostpaw-questlog call review_questlog '{"view":"deliveries"}'
```

### inspect_questlog_item

Inspect one specific questlog item in depth and return its richer structured detail and important related refs.

Use when: Use this when you already know the target item id and want either compact or full detail for one rumor, quest, questline, or repeatable quest.

Not for: Do not use this to discover items when the exact target is not known yet.

Read-only.

| Parameter | Type | Required | Values / description |
| --- | --- | --- | --- |
| target | object | yes | The specific item to inspect. |
| target.kind | string | yes | quest, questline, repeatable_quest, rumor. The kind of item to inspect. |
| target.id | integer | yes | The numeric id of the item to inspect. |
| detailLevel | string | no | compact, full. How much detail to return. |
| now | integer | no | Optional evaluation timestamp for time-sensitive detail. Unit: epoch milliseconds. |

```sh
ghostpaw-questlog call inspect_questlog_item '{"target":{"kind":"quest","id":1}}'
```

### capture_rumor

Capture uncertain incoming work as a rumor so it can be triaged later without prematurely turning it into committed execution.

Use when: Use this when something matters enough to record but is not yet ready to become a quest or questline.

Not for: Do not use this for already-committed work that should be created directly as a quest or questline.

Writes: writes_state.

| Parameter | Type | Required | Values / description |
| --- | --- | --- | --- |
| title | string | yes | Short rumor title describing the incoming signal or possible work. |
| details | string | no | Optional supporting context that explains why the rumor might matter. |
| now | integer | no | Optional creation timestamp for the rumor. Unit: epoch milliseconds. |

```sh
ghostpaw-questlog call capture_rumor '{"title":"Review release notes"}'
```

### shape_work

Create a quest (with timing, tags, and objective in one call), create a questline, settle a rumor into concrete work, or manage quest-questline membership. Use create_quest for clear commitments — include tags and timing directly to avoid follow-up calls.

Use when: Use this when deciding what real work exists and how it should be grouped before or around execution. Prefer a single create_quest call with all fields over separate create + plan_quest + tag_work calls.

Not for: Do not use this for quest execution steps like starting, finishing, abandoning, or logging effort.

Writes: writes_state.

| Parameter | Type | Required | Values / description |
| --- | --- | --- | --- |
| action | string | yes | attach_quest_to_questline, create_quest, create_questline, detach_quest_from_questline, dismiss_rumor, reopen_rumor, settle_rumor, update_rumor. Action to perform. |
| questId | integer | no | Quest to attach or detach. |
| questlineId | integer | no | Questline that should receive the quest. |
| quest | object | no | Object: title (required), createdAt, now, objective (required), questlineId, tags, rewards, dueAt, notBeforeAt, scheduledStartAt, scheduledEndAt, allDay, estimateSeconds |
| quest.title | string | yes | Title for the new quest. |
| quest.createdAt | integer | no | Optional creation time in epoch milliseconds; takes precedence over now. Unit: epoch milliseconds. |
| quest.now | integer | no | Optional creation timestamp in epoch milliseconds. Unit: epoch milliseconds. |
| quest.objective | string | yes | Objective for the new quest. |
| quest.questlineId | integer | no | Optional questline to place the quest in. |
| quest.tags | array | no | Optional tags to apply at creation. |
| quest.rewards | array | no | Optional rewards to attach at creation. |
| quest.rewards[].kind | string | yes | Reward kind. |
| quest.rewards[].name | string | yes | Reward name. |
| quest.dueAt | oneOf | no | Optional latest acceptable completion timestamp. Accepts epoch ms (>= 1e12), ISO datetime, YYYY-MM-DD, today, tomorrow, +Nd/+Nh. Calendar days use UTC boundaries (dueAt: end of day); tz selects the local day for relative dates. |
| quest.notBeforeAt | integer | no | Optional earliest actionable timestamp. Unit: epoch milliseconds. |
| quest.scheduledStartAt | oneOf | no | Optional planned schedule window start. Accepts epoch ms (>= 1e12), ISO datetime, YYYY-MM-DD, today, tomorrow, +Nd/+Nh. Calendar days use UTC boundaries (dueAt: end of day); tz selects the local day for relative dates. |
| quest.scheduledEndAt | oneOf | no | Optional planned schedule window end. Accepts epoch ms (>= 1e12), ISO datetime, YYYY-MM-DD, today, tomorrow, +Nd/+Nh. Calendar days use UTC boundaries (dueAt: end of day); tz selects the local day for relative dates. |
| quest.allDay | boolean | no | Whether the scheduled window is all-day. |
| quest.estimateSeconds | integer | no | Optional active-effort estimate in seconds. |
| questline | object | no | Object: title (required), now, description |
| questline.title | string | yes | Questline title. |
| questline.now | integer | no | Optional creation timestamp in epoch milliseconds. Unit: epoch milliseconds. |
| questline.description | string | no | Optional questline description. |
| rumorId | integer | no | Rumor to settle, dismiss, or reopen. |
| dismissedAt | integer | no | Optional dismissal timestamp. Unit: epoch milliseconds. |
| settledAt | integer | no | Optional settlement timestamp. Unit: epoch milliseconds. |
| quests | array | no | Quests to create during rumor settlement. Include timing and tags directly. |
| quests[].title | string | yes | Title for a created quest. |
| quests[].createdAt | integer | no | Optional creation time in epoch milliseconds. Unit: epoch milliseconds. |
| quests[].now | integer | no | Optional creation timestamp in epoch milliseconds. Unit: epoch milliseconds. |
| quests[].objective | string | yes | Objective for a created quest. |
| quests[].tags | array | no | Optional tags to apply at creation. |
| quests[].rewards | array | no | Optional rewards to attach at creation. |
| quests[].rewards[].kind | string | yes | Reward kind. |
| quests[].rewards[].name | string | yes | Reward name. |
| quests[].dueAt | oneOf | no | Optional latest acceptable completion timestamp. Accepts epoch ms (>= 1e12), ISO datetime, YYYY-MM-DD, today, tomorrow, +Nd/+Nh. Calendar days use UTC boundaries (dueAt: end of day); tz selects the local day for relative dates. |
| quests[].notBeforeAt | integer | no | Optional earliest actionable timestamp. Unit: epoch milliseconds. |
| quests[].scheduledStartAt | oneOf | no | Optional planned schedule window start. Accepts epoch ms (>= 1e12), ISO datetime, YYYY-MM-DD, today, tomorrow, +Nd/+Nh. Calendar days use UTC boundaries (dueAt: end of day); tz selects the local day for relative dates. |
| quests[].scheduledEndAt | oneOf | no | Optional planned schedule window end. Accepts epoch ms (>= 1e12), ISO datetime, YYYY-MM-DD, today, tomorrow, +Nd/+Nh. Calendar days use UTC boundaries (dueAt: end of day); tz selects the local day for relative dates. |
| quests[].allDay | boolean | no | Whether the scheduled window is all-day. |
| quests[].estimateSeconds | integer | no | Optional active-effort estimate in seconds. |
| now | integer | no | Optional epoch milliseconds for creation, settlement, dismissal, membership, reopen, or rumor update. Unit: epoch milliseconds. |
| title | string | no | New title for the update_rumor action. |
| details | string | no | New or enriched context text for the update_rumor action. |
| tz | string | no | IANA time zone for relative calendar days; defaults to TZ or process local zone. |

```sh
ghostpaw-questlog call shape_work '{"action":"attach_quest_to_questline","questId":1,"questlineId":1}'
ghostpaw-questlog call shape_work '{"action":"create_quest","quest":{"title":"Review release notes","objective":"Check changes against the release"}}'
ghostpaw-questlog call shape_work '{"action":"create_questline","questline":{"title":"Review release notes"}}'
```

### plan_quest

Refine a quest by revising its objective before actual start or by changing its temporal planning fields.

Use when: Use this when you need to sharpen what the quest means or how it is timed without starting or resolving it.

Not for: Do not use this for lifecycle execution such as start, finish, abandon, or effort logging.

Writes: writes_state.

| Parameter | Type | Required | Values / description |
| --- | --- | --- | --- |
| action | string | yes | revise_objective, revise_title, set_time. Action to perform. |
| questId | integer | yes | The quest to refine. |
| title | string | no | New title. Required for revise_title. |
| objective | string | no | The new quest objective text. Required for revise_objective. |
| notBeforeAt | integer | no | Optional earliest actionable timestamp. Unit: epoch milliseconds. |
| dueAt | oneOf | no | Optional latest acceptable completion timestamp. Accepts epoch ms (>= 1e12), ISO datetime, YYYY-MM-DD, today, tomorrow, +Nd/+Nh. Calendar days use UTC boundaries (dueAt: end of day); tz selects the local day for relative dates. |
| scheduledStartAt | oneOf | no | Optional planned schedule window start. Accepts epoch ms (>= 1e12), ISO datetime, YYYY-MM-DD, today, tomorrow, +Nd/+Nh. Calendar days use UTC boundaries (dueAt: end of day); tz selects the local day for relative dates. |
| scheduledEndAt | oneOf | no | Optional planned schedule window end. Accepts epoch ms (>= 1e12), ISO datetime, YYYY-MM-DD, today, tomorrow, +Nd/+Nh. Calendar days use UTC boundaries (dueAt: end of day); tz selects the local day for relative dates. |
| allDay | boolean | no | Whether the planned schedule window is all-day. |
| estimateSeconds | integer | no | Optional active-effort estimate in seconds. |
| now | integer | no | Optional update timestamp. Unit: epoch milliseconds. |
| tz | string | no | IANA time zone for relative calendar days; defaults to TZ or process local zone. |

```sh
ghostpaw-questlog call plan_quest '{"action":"revise_objective","questId":1,"objective":"Check changes against the release"}'
ghostpaw-questlog call plan_quest '{"action":"revise_title","questId":1,"title":"Review release notes"}'
ghostpaw-questlog call plan_quest '{"action":"set_time","questId":1}'
```

### run_quest

Run quest lifecycle actions such as starting, logging effort, finishing, abandoning, or abandoning and spawning follow-up quests atomically.

Use when: Use this for actual execution lifecycle steps after the quest already exists.

Not for: Do not use this for work shaping, planning-only edits, tagging, or rewards.

Writes: writes_state.

| Parameter | Type | Required | Values / description |
| --- | --- | --- | --- |
| action | string | yes | start, log_effort, finish, abandon, abandon_and_spawn_followups. Action to perform. |
| questId | integer | yes | Quest whose execution state should change. |
| startedAt | integer | no | Optional start timestamp for the start action. Unit: epoch milliseconds. |
| force | boolean | no | Start despite unmet unlock prerequisites. Defaults to false. |
| effortSeconds | integer | no | Positive active-effort increment in seconds. Required for log_effort. |
| now | integer | no | Optional epoch milliseconds for any lifecycle action. Unit: epoch milliseconds. |
| outcome | string | no | Terminal outcome text. Required for finish, abandon, and abandon_and_spawn_followups. |
| resolvedAt | integer | no | Optional resolved timestamp for finish or abandon actions. Unit: epoch milliseconds. |
| followups | array | no | Follow-up quests to create atomically. Required for abandon_and_spawn_followups. |
| followups[].title | string | yes | Title for a follow-up quest. |
| followups[].objective | string | yes | Objective for a follow-up quest. |

```sh
ghostpaw-questlog call run_quest '{"action":"start","questId":1}'
ghostpaw-questlog call run_quest '{"action":"log_effort","questId":1,"effortSeconds":1}'
ghostpaw-questlog call run_quest '{"action":"finish","questId":1,"outcome":"release"}'
```

### organize_work

Organize grouping and dependency structure by updating questlines or changing hard unlock prerequisites between concrete quests.

Use when: Use this when work structure or gating logic should change without changing quest execution state.

Not for: Do not use this for quest execution, planning-only edits, intake capture, or tag-like classification.

Writes: writes_state.

| Parameter | Type | Required | Values / description |
| --- | --- | --- | --- |
| action | string | yes | add_unlock, archive_questline, remove_unlock, replace_unlocks, set_questline_fields. Action to perform. |
| questlineId | integer | no | Questline to update or archive. |
| title | string | no | Optional new questline title. |
| description | string | no | Optional new questline description. |
| startsAt | integer | no | Optional questline start timestamp. Unit: epoch milliseconds. |
| dueAt | oneOf | no | Optional questline due timestamp. Accepts epoch ms (>= 1e12), ISO datetime, YYYY-MM-DD, today, tomorrow, +Nd/+Nh. Calendar days use UTC boundaries (dueAt: end of day); tz selects the local day for relative dates. |
| archivedAt | integer | no | Optional archive timestamp. Unit: epoch milliseconds. |
| toQuestId | integer | no | Quest whose blockers should change. |
| fromQuestId | integer | no | Prerequisite quest id. |
| fromQuestIds | array | no | Full prerequisite quest id set. |
| now | integer | no | Optional timestamp. Unit: epoch milliseconds. |
| tz | string | no | IANA time zone for relative calendar days; defaults to TZ or process local zone. |

```sh
ghostpaw-questlog call organize_work '{"action":"add_unlock","fromQuestId":1,"toQuestId":2}'
ghostpaw-questlog call organize_work '{"action":"archive_questline","questlineId":1}'
ghostpaw-questlog call organize_work '{"action":"remove_unlock","fromQuestId":1,"toQuestId":2}'
```

### manage_repeatable

Manage recurring work definitions by creating, updating, previewing, spawning, or archiving repeatable quests.

Use when: Use this when the work is a repeatable template or when due recurring anchors need to be previewed or materialized.

Not for: Do not use this for one-off concrete quest execution, for inspecting an existing concrete quest, or for hiding a repeatable quest. Use `retire_work` for hiding.

Writes: writes_state.

| Parameter | Type | Required | Values / description |
| --- | --- | --- | --- |
| action | string | yes | archive, create, preview_due, spawn_due, update, revise. Action to perform. |
| repeatableQuestId | integer | no | Repeatable quest to archive or update. |
| repeatableQuest | object | no | Object: title (required), objective (required), tz, rrule (required), anchorAt (required) |
| repeatableQuest.title | string | yes | Title for the new repeatable quest. |
| repeatableQuest.objective | string | yes | Objective for the new repeatable quest. |
| repeatableQuest.tz | oneOf | no | IANA time zone for wall-clock recurrence; null uses UTC. |
| repeatableQuest.rrule | string | yes | RRULE describing recurrence. |
| repeatableQuest.anchorAt | integer | yes | Recurrence anchor timestamp. Unit: epoch milliseconds. |
| title | string | no | Optional new title for the update action. |
| objective | string | no | Optional new objective for the update action. |
| questlineId | integer | no | Optional new questline id. |
| tz | oneOf | no | IANA time zone; null clears it (update or revise). |
| rrule | string | no | Optional new RRULE. |
| anchorAt | integer | no | Optional new recurrence anchor timestamp. Unit: epoch milliseconds. |
| notBeforeOffsetSeconds | integer | no | Optional new not-before offset in seconds. |
| dueOffsetSeconds | integer | no | Optional new due offset in seconds. |
| scheduledStartOffsetSeconds | integer | no | Optional new scheduled-start offset in seconds. |
| scheduledEndOffsetSeconds | integer | no | Optional new scheduled-end offset in seconds. |
| allDay | boolean | no | Whether future schedules are all-day. |
| estimateSeconds | integer | no | Optional new effort estimate. |
| archivedAt | integer | no | Optional archive timestamp. Unit: epoch milliseconds. |
| now | integer | no | Evaluation or update timestamp. Unit: epoch milliseconds. |

```sh
ghostpaw-questlog call manage_repeatable '{"action":"archive","repeatableQuestId":1}'
ghostpaw-questlog call manage_repeatable '{"action":"create","repeatableQuest":{"title":"Review release notes","objective":"Check changes against the release","rrule":"FREQ=WEEKLY","anchorAt":1800000000000}}'
ghostpaw-questlog call manage_repeatable '{"action":"preview_due"}'
```

### tag_work

Classify work by adding, removing, or replacing tags on quests and by replacing the future tag template set on repeatable quests.

Use when: Use this when you want classification, reporting, or saved-filter semantics rather than lifecycle or dependency semantics.

Not for: Do not use tags to model status, time planning, or hard prerequisites.

Writes: writes_state.

| Parameter | Type | Required | Values / description |
| --- | --- | --- | --- |
| action | string | yes | add, remove, replace. Action to perform. |
| target | object | yes | Object: id (required), kind (required) |
| target.id | integer | yes | Target entity id. |
| target.kind | string | yes | quest, repeatable_quest. Target kind. |
| tagNames | array | yes | Tag names to add, remove, or replace. |
| now | integer | no | Optional timestamp for the tag mutation. Unit: epoch milliseconds. |

```sh
ghostpaw-questlog call tag_work '{"action":"add","target":{"id":1,"kind":"quest"},"tagNames":["release"]}'
ghostpaw-questlog call tag_work '{"action":"remove","target":{"id":1,"kind":"quest"},"tagNames":["release"]}'
ghostpaw-questlog call tag_work '{"action":"replace","target":{"id":1,"kind":"quest"},"tagNames":["release"]}'
```

### reward_work

Manage rewards by adding, updating, removing, or claiming quest rewards, or by replacing future reward templates on repeatable quests.

Use when: Use this when a completed or recurring piece of work should grant or update reward information.

Not for: Do not use this to finish quests themselves or to model dependencies, classification, or scheduling.

Writes: writes_state.

| Parameter | Type | Required | Values / description |
| --- | --- | --- | --- |
| action | string | yes | add, claim, remove, replace_repeatable_template, update. Action to perform. |
| target | object | yes | Object: id (required), kind (required) |
| target.id | integer | yes | Target entity id. |
| target.kind | string | yes | quest, reward, repeatable_quest. Target kind. |
| reward | object | no | Object: kind (required), name (required), now |
| reward.kind | string | yes | Reward kind. |
| reward.name | string | yes | Reward name. |
| reward.now | integer | no | Optional update timestamp for the update action. Unit: epoch milliseconds. |
| rewards | array | no | Full future reward template set. Required for replace_repeatable_template. |
| rewards[].kind | string | yes | Reward kind. |
| rewards[].name | string | yes | Reward name. |
| claimedAt | integer | no | Optional claim timestamp. Unit: epoch milliseconds. |
| now | integer | no | Optional timestamp for removal or template replacement. Unit: epoch milliseconds. |

```sh
ghostpaw-questlog call reward_work '{"action":"add","target":{"id":1,"kind":"quest"},"reward":{"kind":"release","name":"release"}}'
ghostpaw-questlog call reward_work '{"action":"claim","target":{"id":1,"kind":"quest"}}'
ghostpaw-questlog call reward_work '{"action":"remove","target":{"id":1,"kind":"quest"}}'
```

### retire_work

Hide an item from normal active operation without rewriting history by soft-deleting a rumor, quest, questline, or repeatable quest.

Use when: Use this when work should disappear from active reads while preserving historical truth.

Not for: Do not use this when you mean to archive a questline or repeatable quest while keeping it visible as retired structure.

Writes: writes_state.

| Parameter | Type | Required | Values / description |
| --- | --- | --- | --- |
| action | string | yes | hide. The retirement action to perform. |
| target | object | yes | The target to hide. |
| target.kind | string | yes | quest, questline, repeatable_quest, rumor. The kind of item to hide. |
| target.id | integer | yes | The numeric id of the item to hide. |
| deletedAt | integer | no | Optional timestamp to record when the item became hidden. Unit: epoch milliseconds. |

```sh
ghostpaw-questlog call retire_work '{"action":"hide","target":{"kind":"quest","id":1}}'
```

### due

Select open due quests and recurring occurrences, optionally claiming them per consumer.

Use when: Read due work or claim a batch for an automation consumer.

Not for: Use inspection tools for full entity details.

Writes: writes_state.

| Parameter | Type | Required | Values / description |
| --- | --- | --- | --- |
| within | string | no | Duration: 15m, 2h, 1d, 7d; default 0m. |
| tags | array | no | Require every tag. |
| limit | integer | no | Default 100, maximum 1000. |
| claim | string | no | Consumer name; records claims. |
| release | string | no | Quest id or occurrence:<repeatableId>:<timestamp>. |

```sh
ghostpaw-questlog call due '{}'
```

### Workflow guides

- `ghostpaw-questlog skill webhooks`: Configure signed outbound event webhooks and verify deliveries.
- `ghostpaw-questlog skill archive-delete-and-prune`: Choose the right retirement action for each kind of work so history stays honest and hiding does not get confused with archival or terminal execution truth.
- `ghostpaw-questlog skill choose-work-shape`: Choose the right structure for new work by separating uncertainty, one-shot execution, multi-step arcs, and recurring patterns.
- `ghostpaw-questlog skill clarify-ambiguous-requests`: Treat ambiguity as a real state, capture uncertainty honestly, and only commit work structure once the next executable shape is clear.
- `ghostpaw-questlog skill close-work-and-claim-outcomes`: Close work with the correct terminal lifecycle action, then handle any concrete reward claim as a separate explicit step.
- `ghostpaw-questlog skill create-concrete-quest`: Create real, bounded executable quests only when the objective is concrete enough to execute without interpretive guesswork.
- `ghostpaw-questlog skill detect-slips-and-staleness`: Detect work that is slipping or going stale by reading overdue, deferred, in-progress, and related operational views before choosing one recovery move.
- `ghostpaw-questlog skill escalate-and-unblock`: Diagnose blockers honestly, then remove or realign hard gates when the model is wrong instead of treating every delay as generic escalation theater.
- `ghostpaw-questlog skill frame-initiative-questline`: Use questlines for shared initiative context, then attach concrete quests and maintain the structure without confusing one quest with one arc.
- `ghostpaw-questlog skill handle-exceptions-and-weird-cases`: Handle weird cases by diagnosing the actual tool outcome, routing into clarification or recovery when needed, and refusing to fake a clean normal-state story.
- `ghostpaw-questlog skill intake-triage`: Triage new asks, ideas, and vague incoming work into the right next step without prematurely committing execution structure.
- `ghostpaw-questlog skill maintain-clear-ownership`: Keep ownership explicit through quest content and classification because Questlog does not provide a separate assignee field or ownership tool.
- `ghostpaw-questlog skill manage-approvals-and-promises`: Treat approvals and commitments as modeled work with timing and dependencies instead of burying them as vague narrative promises.
- `ghostpaw-questlog skill plan-successor-work`: Create explicit successor work after closure by spawning follow-ups or shaping new work, while keeping uncertain next steps in intake instead of faking certainty.
- `ghostpaw-questlog skill plan-time-correctly`: Use quest planning fields honestly so availability, due pressure, and schedule intent stay meaningful instead of getting collapsed into one generic date.
- `ghostpaw-questlog skill prioritize-across-streams`: Prioritize across competing work streams by reading real candidate sets, distinguishing available from blocked work, and then reflecting the choice in planning.
- `ghostpaw-questlog skill protect-capacity-and-focus`: Protect capacity and focus by reading the real in-progress and scheduled-now load, then using planning to rebalance instead of silently overcommitting.
- `ghostpaw-questlog skill recover-from-modeling-mistakes`: Recover from modeling mistakes by diagnosing the exact current state first, then applying the smallest honest corrective tool instead of rewriting history blindly.
- `ghostpaw-questlog skill report-status-and-manage-expectations`: Build status reporting from the real questlog state, separating available, blocked, in-progress, slipping, and resolved work without relying on memory.
- `ghostpaw-questlog skill revise-or-reshape-commitment`: Revise a quest objective before execution starts, but reshape commitments honestly with lifecycle tools once real execution history exists.
- `ghostpaw-questlog skill run-operational-review`: Drive daily or weekly operational review from structured list views, then move from diagnosis into actual planning or execution changes.
- `ghostpaw-questlog skill run-recurring-rhythms`: Model recurring work as repeatable definitions that spawn fresh concrete quests over time instead of living forever as one immortal task.
- `ghostpaw-questlog skill search-and-retrieve-context`: Find relevant questlog context quickly, then switch from discovery to exact inspection without confusing free-text search with structured review surfaces.
- `ghostpaw-questlog skill sequence-with-unlocks`: Model hard sequencing with unlocks between concrete quests so blocked and available work stay truthful and reviewable.
- `ghostpaw-questlog skill settle-rumor-into-structure`: Turn a ready rumor into committed quest or questline structure without losing provenance or pretending vague intake is settled.
- `ghostpaw-questlog skill tag-and-filter-portfolios`: Use tags for cross-cutting classification and portfolio filtering without confusing tags for status, timing, or dependency modeling.

### Principles

- Store the least committed truth first.
- Read before you prescribe.
- Protect history when reality changes.
- Close the last mile, not just the main work.

## Without the binary

Use `npx -y @ghostpaw/questlog ...` in npm-based environments (Node 24+). Harnesses that embed it in code can import `@ghostpaw/questlog` as a library.
