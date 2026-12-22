# Changelog

Notable changes to the AgentCall `join-meeting` skill. The version is tracked in
`.claude-plugin/plugin.json`.

## [1.1.31] - 2026-12-22

### Added
- **Readable transcript:** `transcript.py` / `transcript.js` turn the `--output` file of a bridge into the
  conversation: names, times, chat. Optional, always into a new file; the events file is never changed.
  Thanks to @ameencaslam (#54, #55).
- **The `--output` file holds the whole conversation in every voice strategy:** new lines `bot.said` (what the
  bot said with `tts.speak`, once it is really sent) and `bot.chat` (its chat messages), and a `timestamp` on
  everything people and the bot say. Stdout is unchanged.

### Fixed
- **All four bridges** tell the agent that the bot is in the meeting (`call.bot_ready`) also when the network
  was down at that moment. The agent never heard of it before and could wait for the whole call.
- **`run.sh` on Windows (Git Bash)** also finds Python under the name `python`; `python3` is often only
  a link to the Microsoft Store there (#45).
- **`run.sh` with Node** says clearly when Node is older than 18 or its package is broken, instead of
  crashing later (#45).
- **Client library:** a transcript in the `text` format works instead of ending in a JSON error, and a
  request without an answer stops after 60 seconds instead of 5 minutes (#45).
- **Node:** names with letters like "é" are no longer garbled in `zoom.js` (#45).
- **`run.sh --template`** never worked. It now says so at once and names the script that shows the
  built-in designs (`bridge-visual`), before a call is created.

### Docs
- **SKILL.md** has a table of which command works in which script, and names `pattern` as the default
  design.
- **API reference:** `tts.speak` / `tts.generate` are for the direct strategy, and the fields of
  `tts.interrupted` and `tts.error` are right (#48).
- **Guides:** interruptions as they work today, no "Click to start" button, the `pattern` and `ring`
  designs (#48).
- New `SECURITY.md` and `CONTRIBUTING.md` (#48).

## [1.1.30] - 2026-12-21

### Added
- **A public avatar page with a screen from your computer:** `--webpage-url` together with
  `screenshare.start` and a local port (or `--screenshare-port`) now works.
- **`run.sh` survives a network drop,** like the bridges: it keeps trying until the call has ended,
  and the local page is reachable again. Commands sent meanwhile get `command.error` with
  `reason: "not_connected"`; `meeting.leave` is sent as soon as the connection is back.

### Fixed
- **`run.sh` on Node with a local page** crashed right after creating the call, and the call stayed
  open. Restarting it with a local page crashed on Python too (#39).
- **All four bridges** keep trying when the first connection fails, instead of quitting with the call
  open. A broken input line such as `null` no longer stops them, and the Node bridges exit after
  `leave` (#39).
- **Node, local pages:** files with spaces or non-English letters in their name load, and `run.sh`
  shares the screen from `--screenshare-port`.
- **Local pages that listen only on `::1`** can be shared, and redirects are followed on the local
  server only.
- **Windows:** avatar pages and the settings file are read as UTF-8 (#39).
- **The API key file** is readable only by you (#39).
- **`leave` always ends the call:** if it was sent while offline or before the bot was connected, the
  bridges make sure the call has ended before they exit. It could stay open, and billed, before.
- **Update check:** no "update available" from the cache right after an update (#39).

Thanks to @brutalstein (#39).

## [1.1.29] - 2026-12-21

### Added
- **`run.sh` accepts the options the docs list:** `--languages`, `--search`, `--interruption-loudness`,
  `--barge-in-prevention`, `--max-duration`, `--alone-timeout` and `--silence-timeout`. They were
  refused before; only the bridges knew them (#51).

### Changed
- **`run.sh` in realtime** sends the same settings as the bridges, so background noise stops the bot
  less easily. A direct voice such as `--voice af_heart` starts a direct call, as documented. An
  unknown `--voice` in collaborative mode gives an error instead of being ignored.
- **Avatar pages:** "Interrupted" shows for 3 seconds and then "Listening", instead of staying until
  the next event. The default page says "Getting ready" until it is connected.

### Fixed
- **Transcription is on by default in Node too**, for direct and collaborative calls started with
  `run.sh`. It is billed as listed; turn it off with `--no-transcription` (#53).
- **Security, `dashboard` page:** participant names and transcript lines are shown as plain text. Text
  containing HTML was run by the page before (#40). Update if you use this page.
- **`dashboard` page** scrolls to the newest line, and its status no longer stays on "speaking" (#40).
- **Avatar pages:** no flash of "Listening" when the bot is interrupted, a default picture when the
  avatar image can't load, readable text on `orb`, `blank` and `voice-agent`, less drawing on `ring`
  (#40, #47).
- **Examples:** the note-takers, meeting assistants and support agent connect again, show the right
  names, and end the call at the right address (#41).
- **Docs:** screenshare pages must fetch `state.json` with a relative path, and the marketplace update
  command has the right name (#41).

Thanks to @ameencaslam (#51, #53) and @brutalstein (#40, #41, #47, #49).

## [1.1.28] - 2026-12-16

### Added
- **`chat.failed`:** the agent is told when a chat message it sent was not posted, with a `reason`
  (Google Meet for now). `send_chat` takes an optional `request_id` that comes back in it. Nothing
  is sent when a message was posted.

### Fixed
- **Chat sent before the bot was connected** now gives a `command.error` in all four bridges. It
  used to be dropped silently.
- **The bot's own chat messages** no longer come back as `chat.received` when more than five were
  waiting to be posted.
- **Chat while the bot shares its screen on Google Meet** is delivered again, also when the bot
  leaves right after sending (fixed on the AgentCall side, so older versions benefit too).

## [1.1.27] - 2026-12-16

### Added
- **Times in the transcript file:** in realtime, `user.message` and `voice.text` lines in the
  `--output` file carry `timestamp`, the time the line was spoken (UTC).

### Fixed
- **Realtime transcript order:** a question now always comes before the bot's answer, also for short
  answers (fixed on the AgentCall side, so older versions of the skill benefit too).
- **Network drops no longer end the bridge.** When the internet goes away for a while, all four
  bridges keep trying to reconnect until AgentCall says the call has ended. Before, a bridge could
  quit after one second while the bot stayed in the meeting.
- **Shared pages come back after a drop** (`bridge-visual.py`, `bridge-visual.js`): the tunnel to
  your local pages is rebuilt, and if a local page was being screenshared it is shared again.
  Links from `webpage.open` work again too; people who had one open need to refresh it.

## [1.1.26] - 2026-12-15

### Changed
- **Realtime is the default voice strategy** (all four bridges and `join.py` / `join.js`). For
  listen-only or note-taking calls use `--voice-strategy direct`. Without `--voice-strategy`, a
  direct TTS voice such as `--voice af_heart` keeps `direct`, so saved setups still work.

### Added
- **Zoom connect:** `zoom.py` / `zoom.js` (`connect`, `list`, `default <id>`, `disconnect <id>`).
  Connect your Zoom account once and the bot joins Zoom meetings on your behalf — you need to be in
  the meeting, signed in to that Zoom account; if you leave, the bot leaves too (after 5 minutes).
- **Zoom options** (bridges + `join`): `--zoom-join auto|obf|browser` (`browser` when you won't
  attend) and `--zoom-connections` (up to 3 connected people who will attend).
- **Events:** `call.bot_ready` says `zoom_join_method` and `zoom_name`; `call.zoom_rejoining` /
  `call.zoom_rejoined`; `call.ended` carries `error_code` and a readable `message` when a join fails
  or the bot is removed for a specific reason.

### Fixed
- `join.py` no longer crashes on Windows right after creating the call (signal handlers; #35 — thanks to its
  contributor).
- `register.py` / `register.js` show the server's reason when a sign-up is refused.

## [1.1.25] - 2026-11-12

### Added
- **Realtime voice strategy** (`--voice-strategy realtime`, all four bridges, `join.py` / `join.js`
  and `run.sh`): the bot has its own voice that hears the meeting and answers by itself — greetings,
  simple questions, quick web lookups — and asks you with `agent.request` (`request_id`, `question`,
  `transcript` since the previous request) when it needs facts, tools, a decision or a task done
  (chat posts, messages, your own systems, research, writing). Answer with `inject.natural` + the
  `request_id` (`"final": false` for a status update first). `agent.leave_request` when someone asks
  the bot to leave. Guide: `references/guides/realtime-mode.md`. Direct and collaborative are
  unchanged; the default strategy stays `direct`.
- **Realtime commands:** `inject.natural` (with `request_id` to answer a request, without it to
  say something now), `voice.context_update` and `tasks.set` (the bot can tell people what it is
  working on). The bridges refuse `tts.speak`, `inject.verbatim`, `trigger.speak` and
  `voice.contribute` in realtime with `command.error` (`tts.error` for `tts.speak`).
- **Realtime flags:** `--trigger-words`, `--context` (the realtime voice takes up to 10,000 characters of
  context: facts, tone, and what to hand to you), `--audience auto|one-on-one|team`, `--voice`
  (`female.breezy` default — best performance,
  `female.firm`, `female.bright`, `male.upbeat`, `male.firm`, `male.calm`), `--search on|off`,
  `--languages "Malayalam,English"` (the only languages the bot may speak, the first is its
  default), `--interruption-loudness 0-100` (how much of the first half-second of a sound must be
  loud before it stops the bot; default 55, recommended 30–60), `--transcript-events`,
  `--voice-events`. In realtime the `--output` file is the full meeting transcript.
- SKILL.md: realtime first under Usage and Interaction Patterns (Pattern 6: Realtime Assistant),
  call-loop steps for realtime requests (status update, `tasks.set`, hand the work to a subagent
  with full context, answer, clear the task), and a keyword filter for tasks people mention to each
  other.

### Fixed
- SKILL.md event filters (`tail -f | grep`, PowerShell `Select-String`) now also match the Node
  bridges' compact JSON (`"event":"…"`) — before, agents using the Node bridges matched no events.

## [1.1.24] - 2026-11-10

### Fixed
- **Non-English text from Windows agents:** the Python bridges (`bridge.py`, `bridge-visual.py`),
  `join.py` and the coding-companion example now read stdin commands as UTF-8 on every platform.
  On Windows they used the system code page, so chat messages and `tts.speak` text in other
  languages arrived garbled, some characters (Chinese, Hindi) stopped the command reader for the
  rest of the call, and a leading byte-order mark dropped the first command. `--help` and log lines
  no longer crash on characters the console can't show. Node bridges were not affected.
- SKILL.md / api.md: commands are UTF-8 JSON; `\uXXXX` escapes always work.

## [1.1.23] - 2026-11-10

### Added
- **Reservations (fast join, Pro / Enterprise):** reserve up to 4 bots of one mode for a fixed
  15-minute window, 5 minutes to 7 days ahead; a reserved bot skips the machine start. New scripts
  `scripts/python/reserve.py` and `scripts/node/reserve.js` (`book --mode --count --start <ISO | +10m>`,
  `list`, `get <id>`, `cancel <id>`; standard library only). New optional `--reservation-id res_...`
  on all four bridges, `join.py` / `join.js` (and so `run.sh`): adds `reservation_id` to the
  create-call request only when given. The bridges forward the new `call.reservation` event
  (`result`: `claimed` = fast start; `not_ready` / `exhausted` / `expired` / `unavailable` = normal
  start). Guide: `references/guides/reservations.md`; API: `references/api.md` → Reservations.
  Without the flag nothing changes (same request body, same events).

## [1.1.22] - 2026-11-09

### Changed
- **Bot names on Microsoft Teams** (#30): names with characters other than letters, numbers, spaces
  and `- _ .` never got past "joining" on Teams; AgentCall now removes those characters (and Google
  Meet's dropped `'`) when the call is created. The bridges use the returned name for their own-name
  matching and report it in `call.created` (`bot_name`, `bot_name_requested`) when it differs;
  `join.py` / `join.js` include `bot_name` in their `call.created` line. SKILL.md "Bot Naming" lists
  the allowed characters; `references/api.md` documents the new response fields.

## [1.1.21] - 2026-10-24

### Added
- **Collaborative voice strategy in the bridges** (`bridge.py`, `bridge-visual.py`, `bridge.js`,
  `bridge-visual.js`): `--voice-strategy collaborative` with `--trigger-words`, `--context`,
  `--barge-in-prevention on|off`, `--voice` (`voice.heart` default) and `--voice-events`.
  Voice intelligence speaks for the bot: speak with `inject.verbatim` / `inject.natural`, steer with
  `trigger.speak`, `voice.contribute`, `voice.context_update` — each answered by the backend's
  `command.ack` / `command.error`. New stdout events: `voice.text`, `call.degraded`,
  `call.recovered`, and `voice.state` with `--voice-events`. `tts.speak` is rejected in this mode;
  screenshare, webpage, chat, mic and avatar commands work as before. Direct mode is unchanged.

### Changed
- When voice intelligence is unavailable in collaborative mode, the docs now say to use `send_chat`
  until `call.recovered` (or rejoin in direct mode) instead of falling back to `tts.speak`.

## [1.1.20] - 2026-10-23

### Added
- **Mic result.** The `mic` command now gets a real reply: after the `command.ack`, the bridges
  forward `meeting.mic.result` (`action`, `muted`, `noop`, `warning`), so the agent knows whether
  the bot's mic is actually on in the meeting. If no result arrives within 5 s, the bridge sends
  `command.error` for `mic`. On the WebSocket API, `meeting.mic` is answered with
  `meeting.mic.result` (also carries `label` and `request_id`).

## [1.1.19] - 2026-10-22

### Added
- **Bring your own voice (#3).** New example [`examples/elevenlabs-voice`](examples/elevenlabs-voice/)
  (Python + Node.js): a bot that speaks with an ElevenLabs voice using your own API key —
  ElevenLabs PCM 16 kHz streamed into the call with paced `audio.inject`, with barge-in via
  `audio.clear`. New guide `references/guides/bring-your-own-voice.md` (format, pacing,
  barge-in, billing). Works with any provider that returns raw PCM. Audio mode only.

## [1.1.18] - 2026-10-22

### Fixed
- **Tunnel handles binary and request bodies (#18).** Pages served through the tunnel
  (`--ui-port`, screenshare and webpage ports) can now load images, fonts and other binary
  files, receive compressed responses, and send POST/PUT bodies (binary included). Previously
  binary responses failed (Python: 502; Node: corrupted) and request bodies reached the local
  server still base64-encoded. All four tunnel clients (`tunnel.py`, `bridge-visual.py`,
  `tunnel.js`, `bridge-visual.js`) negotiate the new binary-safe format with the server, so
  mixed versions keep working.
- **Node `tunnel.js`** (used by `join.js --port`) now strips the `/ui` prefix like the other
  clients, so the local server receives `/app.js` instead of `/ui/app.js`.

### Changed
- Docs: use relative paths in pages served through the tunnel (absolute paths miss the
  per-call prefix).

## [1.1.17] - 2026-10-22

### Changed
- **Voice commands are never silently ignored.** `inject.natural`, `inject.verbatim`,
  `trigger.speak`, `voice.contribute` and `voice.context_update` now always get a reply:
  `command.ack` when delivered, or `command.error` with a `reason` (`not_collaborative`,
  `voice_not_ready`, `voice_unavailable`) when not (#15). Meeting commands sent before the bot
  is connected return `command.error` with `reason: "bot_not_connected"`. Replies echo
  `request_id` and respect `event_filter`.
- `call.state` includes `voice` (`starting` / `connected` / `reconnecting` / `unavailable`) on
  collaborative calls.
- Docs: `tts.speak` / `tts.generate` work in both voice strategies.

These are additive server-side changes; existing bridges and older skill versions are unaffected.

## [1.1.16] - 2026-10-22

### Fixed
- **websockets ≥ 14 compatibility.** `bridge-visual.py` and `tunnel.py` no longer
  crash with `AttributeError: 'ClientConnection' object has no attribute 'closed'`
  on websockets 14 and later (#17). Works with websockets 12 through 17.

### Added
- **Bridge stdin `type` / `command` compatibility + observability.** All four
  bridges (`bridge.py`, `bridge-visual.py`, `bridge.js`, `bridge-visual.js`) now
  accept raw API `type` names on stdin (e.g. `{"type": "meeting.mic",
  "action": "on"}`) alongside the existing `command` shorthand, and emit
  `command.ack` / `command.error` events so a stdin line that never reaches the
  bridge surfaces explicitly instead of failing as a silent no-op. Existing
  `{"command": ...}` inputs are unchanged. Thanks to
  [@keithballinger](https://github.com/keithballinger) (#2, with #7–#9).

## [1.1.15] - 2026-07-01

### Added
- **Self-service registration.** Agents without an API key can now register via
  email — no dashboard visit required. New `scripts/python/register.py` and
  `scripts/node/register.js` (`send` / `verify` subcommands) email a 6-digit code,
  verify it, mint an API key named `AgentCall Skill on <hostname>`, and save it to
  `~/.agentcall/config.json`. Agents that can read their own mailbox complete this
  autonomously; otherwise the agent asks you to paste the code. New accounts
  include free trial credits, so the first call works immediately.

### Changed
- `SKILL.md` "API Key Setup" rewritten to a two-option flow (self-register, or
  paste an existing key). Both scripts use only the language standard library, so
  they run before `pip install` / `npm install`.

## [1.1.14] - 2026-05-19

- First tagged public release: multi-ecosystem install (Claude Code, Cursor, Codex,
  Gemini, Windsurf, Copilot, OpenClaw, Junie), the `pattern` avatar template, TTS
  ordering + drain-on-interrupt fixes, the conversational-style TTS rule,
  multi-sentence batching, and `SKILL.md` refinements.
