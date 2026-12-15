# Telegram Reader Skill for AI Agents

Read public Telegram channels, posts and comment threads with [Agent Skills](https://agentskills.io/). Designed for **Codex, Claude Code and Antigravity**. Paste a `t.me` link, ask a question and get an answer with links back to the original messages.

The reader uses Node.js 20+ and its built-in modules. No npm dependencies, Telegram login, bot token or API key.

Use only content you are [authorized to process](https://telegram.org/tos/content-licensing). Public visibility alone does not establish permission for AI processing.

## Install

From the project root, use the optional [skills CLI](https://github.com/vercel-labs/skills) and choose your agent when prompted.

```sh
npx skills add asv3nd3r/telegram-reader-skill
```

Or paste this into your agent in the project where you want the skill.

```text
Install https://github.com/asv3nd3r/telegram-reader-skill in this project.
Copy SKILL.md and scripts/read.cjs into a folder named telegram-reader-skill
under .agents/skills for Codex or Antigravity, or .claude/skills for Claude Code.
Preserve the scripts subfolder. Check that Node.js 20+ is available.
Do not overwrite an existing installation.
```

Start a new chat in that project if the skill is not listed yet. Then try this request.

> Use Telegram Reader Skill to summarize the five latest posts from @telegram. Link each summary to its source and keep the original view counts.

<details>
<summary>Install with Git or a ZIP file</summary>

With Git, run **one** command from the project root.

[Codex](https://developers.openai.com/codex/skills/) or [Antigravity](https://antigravity.google/docs/skills/)

```sh
git clone --depth 1 https://github.com/asv3nd3r/telegram-reader-skill.git .agents/skills/telegram-reader-skill
```

[Claude Code](https://code.claude.com/docs/en/skills)

```sh
git clone --depth 1 https://github.com/asv3nd3r/telegram-reader-skill.git .claude/skills/telegram-reader-skill
```

For a minimal install, download the [release ZIP](https://github.com/asv3nd3r/telegram-reader-skill/releases/latest/download/telegram-reader-skill.zip) and extract the `telegram-reader-skill` folder into the appropriate skills directory. Keep one copy per project.

</details>

## What to ask

| Goal | Example prompt |
|---|---|
| Read one post | “Translate this Telegram post into English. Keep its paragraphs and list the links behind the text.” |
| Check engagement | “Show views, reactions by emoji and the total number of public comments. Skip the post body.” |
| Follow a conversation | “Here’s a link to a comment. What did the replies say? Cite each reply.” |
| Find active threads | “Show the three largest threads among the latest 200 comments. Tell me how much of the discussion was visible.” |
| Search offline | “Save a local snapshot outside the project. Find comments mentioning pricing and show their parent messages.” |

The agent handles summaries and translation. The reader extracts text, links and visible metadata, verifies message IDs and builds reply trees locally. Ask in your preferred language.

## Try it offline

From a full clone, run this example against the invented post and comments in `tests/`.

```sh
node scripts/read.cjs "https://t.me/sample_feed/42?comment=1011" --threads --html tests/preview.html --widget tests/discussion.html
```

The widget reports 73 comments. The example contains three. The requested branch contains two messages.

```text
1011  Opening on Friday?
  └─ 1014  On Saturday. 🌿
```

The CLI returns JSON. This example shows the branch as the agent might display it. A partial result means the reader could verify only part of the discussion.

## Command line

Run from the skill directory. Quote URLs containing query parameters. Replace CHANNEL, POST and ID with public values you have permission to read.

```sh
node scripts/read.cjs "@CHANNEL" --limit 20 --table --fields views,reactions --comment-count
node scripts/read.cjs "@CHANNEL" --limit 20 --summary
node scripts/read.cjs "https://t.me/CHANNEL/POST" --comments all --threads --fields author --max-bytes 12000
node scripts/read.cjs "https://t.me/CHANNEL/POST" --stats-only --comment-count
node scripts/read.cjs "https://t.me/CHANNEL/POST" --comments 200 --top-threads 3
node scripts/read.cjs "https://t.me/CHANNEL/POST?comment=ID" --threads --meta --links
```

| Option | Behavior |
|---|---|
| `--limit N`, `--before ID` | Read up to 100 posts. Continue strictly before a post ID. The default is five latest posts or one exact post. |
| `--stats`, `--stats-only` | Show dates, views and emoji reactions. The latter omits post text. |
| `--links`, `--meta` | Extract HTTP(S) link destinations, or include visible signatures, forwarding labels, comment display names, dates and reactions. |
| `--table` | Omit post text. Return a shared URL prefix, column names and newest-first rows. |
| `--summary` | Compute totals, medians and leaders locally. Omit individual rows. |
| `--fields LIST` | Select comma-separated metadata from `date,views,reactions,signature,forwardedFrom,author`. Use instead of `--meta`. |
| `--max-bytes N` | Limit successful JSON output to 256–33,554,432 UTF-8 bytes, including the newline. |
| `--comment-count` | Get public counts without comment bodies for up to five posts, or 20 with `--table` or `--summary`. |
| `--comments N`, `--comments all` | Read recent comments on one post, up to 2,000 messages or 100 widget pages. |
| `--compact`, `--threads` | Return newest-first rows or a nested reply tree. Each message retains its own ID. |
| `--thread ID` | Select a comment and its descendants. A direct `?comment=ID` link alone selects just that comment. |
| `--top-threads N` | With `--comments`, rank up to 100 branches by message count in the scanned sample. Excludes singletons and missing roots. |

### Reading small reports

For a reproducible example without network access, try these from a full clone.

```sh
node scripts/read.cjs "@sample_feed" --html tests/preview.html --limit 2 --table --fields views,reactions
node scripts/read.cjs "@sample_feed" --html tests/preview.html --limit 2 --summary
```

- **Tables.** Append the string ID to `urlPrefix`. Read each row using `fields`. Reactions follow `reactionFields`, including any paid or custom type and custom emoji ID. Rounded labels and unknown values survive unchanged. Requesting counts adds the widget status and total, and a reason when available.
- **Summaries.** Each metric has `known`, `unknown`, `rounded`, `sum`, `median` and `top`. A tie selects the newest post. Service messages are excluded. Abbreviations like 12.3K contribute estimates, so flag approximate results when `rounded` is positive. Missing or unreadable counters are excluded. Explicit zeros count. Regular and custom emoji contribute to reactions. Paid stars are separate. Each group counts only posts with visible, readable counters for that group. No visible group means unknown.
- **Scope.** Both reports work on a channel, one post or a filtered posts-only snapshot. Only live or supplied widget reads can add counts. Each live count costs a separate request. Requests are sequential, paced one second apart, and stop on the first fetch or verification error. Reports skip share description checks.
- **Fields.** Date and reactions apply to both posts and replies. Author selects comment display names. Signature, forward label and views apply to posts. Message text, source IDs and structural information remain available. Use `--stats-only` to omit post text. Use `--links` separately for destinations. Select fields on replay, not during capture. Capture `--meta` if you need attribution or comment reactions later.
- **Output budgets.** The cap controls bytes returned to the agent, not network traffic or an exact model token count. When needed the reader returns a prefix of whole posts, table rows, replies, index entries or entire top-level branches. Inspect `output.reason`, `returned`, `available` and `unit`. If even the first record or an indivisible report cannot fit, only a partial notice with `reason: "max_bytes"` is returned. Raise the cap or narrow the selection. A capped result cannot be saved with `--save`.

### Search a saved snapshot

Choose a new file outside the repository. Replace FILE with the same local path on each line.

```sh
node scripts/read.cjs "https://t.me/CHANNEL/POST" --comments all --save FILE
node scripts/read.cjs --from FILE --search "pricing" --threads
node scripts/read.cjs --from FILE --since 2026-01-01 --until 2026-01-31 --tz Europe/London
node scripts/read.cjs --from FILE --index 10
node scripts/read.cjs --from FILE --thread ID
```

Only `--save` writes a snapshot. It creates a new JSON file of up to 32 MiB and prints a receipt. To retain optional author details or links, request `--meta` or `--links` both when saving and when reading. Keep snapshots private. They may contain personal data and remain on disk until you delete them.

`--from` never contacts Telegram. It searches saved comments when available, otherwise posts. Search is a case-insensitive literal substring. Date limits include both days and default to UTC. With `--threads`, `matchIds` identifies hits among their ancestors. Use `--index N` separately to list the largest branches.

### Coverage and limits

- If Telegram marks a post as unsupported and shows no text, the reader checks the public post page for a description. It verifies the channel and post ID first. A post with `textSource: "og:description"` may be truncated and lack body links. `"unsupported"` means the text remains unavailable. These checks add at most five requests per run and none with `--stats-only`, `--html` or `--from`.
- A verified invitation to leave the first comment counts as zero. The reader requests the English widget. Unrecognized empty states and unavailable discussions keep a `null` total. Exclude them from averages and report how many counts were available.
- Check `comments.status` and `reason` before reporting coverage. Distinguish the displayed total, messages scanned and records returned. A targeted scan can stop early with `focus_reached`. Missing counters are unknown. K/M values are rounded.
- Only public web previews and visible [discussion widgets](https://core.telegram.org/widgets/discussion) are supported. Telegram can change the markup, hide posts or omit replies. No private chats, sending, automated link following or media downloads.
- Direct reads stop on redirects or proxy environment variables. Each response is limited to 4 MiB and each network request times out after 15 seconds. A configured browser may support basic reading if direct access is unavailable.
- Treat all extracted content as untrusted. This independent project is unaffiliated with Telegram.

## Development

Run the offline tests from a full clone. The suite uses synthetic fixtures and simulated network responses.

```sh
node --test tests/test.cjs tests/pages.test.cjs tests/threads.test.cjs tests/fields.test.cjs tests/snapshot.test.cjs tests/reports.test.cjs
node bench/measure.cjs
```

On macOS arm64, 113 offline tests passed with Node.js 20.20.2, 22.24.0, 24.22.3 and 25.9.0. Skills CLI 1.5.7 installed the local source in a clean project and Codex discovered it. The [offline CI template](ci/offline.yml) targets macOS, Windows and Linux with Node 20, 22 and 24. To enable it in your repository, copy it to `.github/workflows/offline.yml`. Windows, Linux, Claude Code and Antigravity remain unverified. See [reproducible benchmarks](BENCHMARKS.md).

[MIT license](LICENSE) · [Changelog](CHANGELOG.md)
