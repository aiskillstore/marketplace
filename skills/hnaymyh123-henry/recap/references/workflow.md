---
name: recap
description: Project recap / re-entry briefing for AI agents using project files, conversation history, exported chats or handoff notes. Use when the user says things like "recap the project", "catch me up", "where are we", "what's the status", "what should we do next", "what needs my decision", "write a handoff for Codex", or in Chinese "帮我 recap 一下项目""recap 一下""回顾一下""目前进度如何""现在项目到哪了""重新梳理一下目标/架构""下一步做什么""有哪些需要我决定的""写个交接", even without the word "recap". It gives the big picture first (what the project is, its philosophy, the current architecture as a diagram), then what was in progress and where to go next, with a drift check against the agreed direction. Especially useful after hours or days away or after context compaction; when the user returns after a long gap and just says "continue" / "继续", give a three-line recap first. Not for summarizing a single document, code review, or weekly reports.
---

# Recap: project re-entry briefing

When users come back to a project after a day or two, they have lost more than the progress. They have lost three things:

1. **The big picture**: what the project actually is, how the parts fit together, and why it is built this way.
2. **Decisions and their reasons**: the architecture was shaped by a series of discussions, but many decisions were made with replies of a few words ("go with the recommendation", "fast-forward first", "remove it"). The substance lives in the options the AI offered in its previous message; out of context, it can't be reconstructed.
3. **The main line**: the details of the last few rounds easily bury it, and nobody notices when the work drifts from what was agreed.

So a recap gives the big picture first, then lands on what changed recently, and it stays short and sounds like a person talking. A brief that only reports progress and piles up internal codes makes the user say "I can't follow this, I can't even tell what the project is." A brief that covers everything across two screens doesn't get read either.

This is one comprehensive skill: no sub-commands, no modes for the user to pick. Decide how much detail to give from how the user asks, following the rules below. Always write in the user's language.

## Step 0: which project, what time window, how much detail

**Choose the evidence available in this agent.** Use project notes, available history in this host, and relevant user-supplied chat exports or handoffs. For a historical replay, respect its cutoff and do not consult later project state. With files alone, report verifiable progress and mark missing decisions, quotes, times and rationale as unknown. Pair questions and replies only within the same conversation, and label the source when combining agents. Use the optional Python digest only for local Claude Code transcripts. On other hosts, resolve bundled paths relative to this SKILL.md and skip that script. These routes all use the same brief and handoff templates.

**Which project.** By default, the project directory of the current session. If the current directory doesn't look like a project (a scratch folder, the home directory), check whether the user named one; otherwise ask which project or materials to use. When local Claude Code transcripts are available, run `python "${CLAUDE_SKILL_DIR}/scripts/session_digest.py" --list-projects` to list recently active projects and ask which one. (`${CLAUDE_SKILL_DIR}` is this skill's directory. If it hasn't been replaced with a real path, use the Base directory the Skill tool gives you, or the directory that contains this file.)

**Time window.** Use the user's if they give one ("the last three days", "since 11-24"). Otherwise start from the user's last message before their latest absence (a gap of 4 hours or more), so the work the AI did while they were away is included.

**How much detail.** By default, a five-part brief of about one screen (`assets/templates/brief.md`). Adjust within the same frame:

- The user wants more depth ("walk me through the architecture / how it works", "do a full review", "what's left before launch"): write the same five parts, each expanded; see `assets/templates/deep.md`.
- The user wants to hand the work to another agent ("let Codex take over", "write a handoff"): write the brief, then add a prompt the next agent can copy as-is; see `assets/templates/handoff.md`.
- The user comes back after a long break and only says "continue": give three lines (what happened while they were away, where things stand and whether the main line still holds, what you'll do next), then carry on with the work.

## Step 1: gather material (read-only)

Gather in this order and stop when you have enough, usually within about ten tool calls. Read curated docs before raw records: docs are conclusions, records are raw material.

1. **The ledger** `docs/RECAP.md` (maintained by this skill). If it exists, read it first: the project summary, philosophy, architecture, decision ledger and the time of the last recap are there, and afterwards you only need the delta.
2. **The project's own status docs.** Look in the root and in `docs/` for `PROJECT_CONTEXT.md`, `DECISIONS.md`, `TAKEOVER.md`, `HANDOFF*.md`, `CHANGELOG*`, `PLAN*.md`, `ROADMAP*`, `*progress*.md`, `*进展*.md`, `README.md`, `docs/glossary.md` and `docs/architecture.md`. Read the goals, the roadmap, the decision log and the most recently updated sections; don't read the whole repository. In large repositories Glob can time out; use `ls` on specific directories instead.
3. **Conversation evidence.** Read the available conversation or user-provided exports for this project. For local Claude Code transcripts, the optional digest command is:

   ```bash
   python "${CLAUDE_SKILL_DIR}/scripts/session_digest.py" --project "<absolute project path>"
   ```

   It writes the digest to a temp file and prints the path; read that file. The digest has: when the user was last in this project and how long they were away; an excerpt of the latest context-compaction summary; the full decision ledger (short replies paired with the question the AI asked, and ⭐ on the user's own statements of direction or correction); a turn-by-turn timeline for the time window; and the latest progress notes of the last turn, which may still be running. Common options: `--since 3d`, `--since 2026-11-24`, `--since all`, `--gap-hours 6`.

   If the user already gave you an exported digest file (for example in a replay test), read it directly. Don't run the script, and don't read the repository's current state, which would be "the future".
4. **Changes to code and artifacts.** For git projects: `git log --since="<window start>" --oneline --all | head -30` and `git status --short`. Otherwise look at recently modified files.
5. **What's running**: background jobs, cloud tasks, CI. Check what you can; write "not verified" for what you can't.
6. **The current session's context** is supplementary only. For a compacted session, trust the docs and records over memory.

This step is read-only: don't change code, run experiments or push the work forward. A recap is valuable because it lets the user see the whole picture before the next step; if you report while executing, the execution swallows the report. A real example: the user said "re-check task progress, then keep going"; the AI made 159 tool calls and finally replied with one line, "continuing with step 3", and the review never reached the user. So when the user combines a review with "keep going", deliver the full brief first, then start working.

## Step 2: think before you write

Settle these first, in the order of the five parts (think a lot, write little):

- **What the project is**: clear enough for someone hearing about it for the first time. What problem it solves, which roles exist and what each one does, where it runs, where its scope ends.
- **Philosophy**: the core ideas behind the project, preferably in the user's own words, and the trade-offs they bring. This is the yardstick for "have we drifted?".
- **Current architecture**: the components (agents, automated jobs, external services, storage), how data and decisions flow through a day, and where each part runs. It should be drawable as one diagram. Mark the parts that recent discussions changed. Use the decision ledger here: turn few-word approvals back into full decisions to explain why the marked parts are the way they are.
- **What was in progress before the user left**: two to four items and where each one stands now. Decisions the AI made by default while the user was away go into the brief only if they affect the direction.
- **Drift check**: compare the philosophy with reality, looking at three places:
  - capabilities the user explicitly asked for: are they actually wired in, or agreed on but with data or tools only half-built and not yet reaching the agent?
  - the focus of the last few rounds: is it on the main line, or circling a side track (round after round about rehearsals, backtests or infrastructure while the main line stays thin)?
  - default decisions the AI made: did any of them quietly change the direction?

  This is the most important step. If the user has to discover the drift themselves, the recap has failed. Be specific about the evidence (to-dos, docs, the user's own words); the conclusion goes at the start of "Next steps".
- **The user's specific question**: if they asked "is there anything I need to decide?" or "are we on plan?", prepare a one-sentence direct answer.

## Step 3: write

Follow `assets/templates/brief.md` (see `assets/templates/deep.md` when expanding). Writing principles:

1. **Big picture first, then the recent changes.** Don't open with a one-line summary; the first part says what the project is. The only exception: if the user asked a specific question, answer it in one sentence at the very top.
2. **Sound like a person.** Write like a colleague who knows the project and is briefing the user face to face: short sentences, conversational, concrete (who, what, which data, where it runs). Prefer paragraphs, and use short lists only for parallel items. No telegraphic chains of "→", no emoji status markers, no layers of bold.
3. **Write the philosophy as one paragraph.** Two or three sentences on the core idea and its trade-offs, with the user's most important quote embedded. No bullet points.
4. **Say each thing once, and keep it dense.** What the architecture part already covered, later parts only update. Keep only the numbers and times that matter for decisions. Cut padding and adjectives.
5. **Explain unfamiliar terms on the spot.** Add a short parenthetical only for genuinely unfamiliar codes and internal names, and use plain words instead of codes where you can.
6. **Draw the architecture.** The core of part three is a diagram of the current architecture. Always put a top-down text diagram in the body so it shows up in any interface. For a clearer picture, also render a PNG with `scripts/draw_diagram.py` and send it to the user (see the script's header and the template). Inline widgets such as show_widget don't display in some interfaces, so don't rely on them alone. After the diagram, add two or three sentences on how to read it. Mark recently changed parts in the diagram and say in one sentence which discussion changed them and why. Don't narrate the history; tell it only when the user asks for detail.
7. **State status in words.** Done, done but not verified, in progress, blocked. "Written" and "working" are different things.
8. **Open "Next steps" with the drift check.** One or two sentences on where reality falls short of the philosophy, then two or three directions, one sentence each on what, why and what it costs, with your recommendation marked.
9. **Keep decisions for the user to a minimum.** Only account authorization, spending money, legal or external commitments and product trade-offs go to the user, in one sentence. If there are none, leave it out.
10. **Keep it short.** About one screen by default: roughly 30 lines, which is about 1,200 Chinese characters or 500 English words, not counting the text diagram. Each item under "What we were doing before you left" gets at most two sentences. Expand only when the user asks for detail.
11. **Use the user's language.** Answer in English if they ask in English and in Chinese if they ask in Chinese, and translate the template headings to match. In Chinese, keep sentences short and spoken, and avoid phrasing that reads like a translation.

End with one question: which direction to take next. Don't start executing in the recap turn, except when the user only said "continue".

## Step 4: the ledger

- If `docs/RECAP.md` exists: after delivering the brief, update it (append new decisions, update the architecture and the current position, change last_recap), and say what you changed in one sentence at the end of the brief.
- If it doesn't exist: don't create it on your own. On the first recap, offer it in one sentence just before the closing question (the brief still ends with the one question about direction), and say what it's for: "the next recap will be faster, and drift checks get a baseline." Offer it only once; if the user doesn't take it up, don't bring it up again. If they agree, create it from `assets/templates/RECAP.md`.
- If the project already keeps decision records such as DECISIONS.md or TAKEOVER.md, put pointers to them in the ledger instead of copying them.

## References

- `references/example.md`: a worked example (a fictional project; the failure mode comes from real long-running sessions). What the old recap missed, what the user asked next, and how this skill would write it. Worth reading the first time you use this skill.
- `references/diagram-example.json`: a complete example of the coordinate format for `scripts/draw_diagram.py`.
