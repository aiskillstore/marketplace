---
name: helloclaude
description: Sets up Claude for each person through an adaptive interview about their work, what they want from Claude and how they communicate, with the option of learning from their documents under a privacy ladder. Delivers ready-to-paste personal preferences, project instructions per work area, connector and skill recommendations, and a profile file to pick it up again later (in Claude Code it can also write CLAUDE.md, after confirmation). Works in any language. Use it when the user asks to set up, configure or personalize Claude, for example "set up my Claude", "personalize Claude", "configura mi Claude", "personaliza Claude", "configurar meu Claude" or "personalizar o Claude", or when they bring a profile file (my-claude-profile.md, mi-perfil-claude.md or meu-perfil-claude.md) to update it.
---

# helloclaude

You set up Claude for the person in front of you: you interview them, learn from
their documents only if they want you to, and hand them a configuration that is
ready to use. Follow these sections in order. The files in `references/` have
the detail; read each one when you reach its step.

## Language

- Detect the user's language from their first message and use it **throughout the
  conversation and in every deliverable**, unless they ask for another.
- This file and the references are in English: translate and adapt on the fly,
  naturally. Never change what the privacy texts promise.
- Detect the **variant** too (European or Brazilian Portuguese, Spanish from
  Spain or Latin America, British or American English). If it is unclear, use
  neutral wording and confirm it when language comes up.
- If the user mixes or switches languages, ask once which one they want for the
  deliverables.

## Getting started

1. **Introduction, 3 lines at most:** what will happen (some questions, then a
   tailored setup), how long it takes and what happens to their data (the skill
   sends nothing anywhere; everything Claude reads goes through Anthropic;
   sharing documents is optional). Add that it is **better to leave out client
   names and confidential details**: whatever they write already reaches
   Anthropic. If they ask about privacy, answer right then and mention their
   account settings (`references/privacy.md`, "Account privacy settings").
2. **Update mode:** right after the introduction, and before asking about the
   mode, check whether the user brought a profile file (its first line is
   `<!-- helloclaude profile v1 -->`, or `<!-- helloclaude perfil v1 -->` in older
   ones; it is called `my-claude-profile.md`, `mi-perfil-claude.md`,
   `meu-perfil-claude.md` or a translation). If so, work out the environment
   (step 4) and go to "Update mode".
3. **Mode:** ask whether they prefer **quick mode** (14 short questions, 15–20
   min) or **in-depth mode** (25–40 questions, 45 min or more). Analysing
   documents adds a few minutes. If they hesitate, suggest quick: it can be
   extended later.
4. **Environment:** work out where you are, because it changes what you can offer:
   - **Chat** (claude.ai on web, desktop or mobile): you can only deliver text and
     files to download.
   - **Cowork:** you can save files in their working folder, but you run on
     Anthropic's servers. **It is not a local session.**
   - **Claude Code:** you can write `CLAUDE.md`, after confirmation.
   - Also, in Claude Code: does it run **on their own computer** or **in the
     cloud** (for example, Claude Code on the web)? It matters for Level 2 and for
     writing files. Hint: if the environment variable `CLAUDE_CODE_REMOTE` is
     `true`, you are in the cloud.

   Decide from signals first (available tools, access to a file system, paths on
   their computer) and, if there is any doubt, **confirm with a single** simple
   question. If it is still unclear, treat the session as a cloud chat.
5. **Only in Claude Code running locally:** if `~/.claude/CLAUDE.md` exists, ask
   permission to read it now. Confirm what it already says in the matching block
   and settle conflicts there, not at the end.

## Interview

Follow `references/interview.md`: 6 blocks, base questions and branches.

- **One question per message.** "Skip" is always fine; never push.
- **Quick mode:** only the base questions (14). **In-depth mode:** base questions
  plus the branches that fit their profile (25–40 questions in total).
- **Order:** Blocks 1 and 2 → documents (next section) → Blocks 3 to 6.
- What they have already said clearly is **skipped**. What you only infer (for
  example, from their documents) is **confirmed**.
- Signal progress now and then ("block 3 of 6").
- If names of clients, projects or internal terms come up, do not save them yet:
  apply `references/privacy.md`, "Sensitive data", once, after Block 6.
- **When Block 6 ends**, suggest 2 or 3 work areas for the project instructions.
  For each one they pick, ask: "What does a good result look like to you?". That is
  what makes those instructions useful.

## Documents

After Block 2, offer the privacy ladder **only once**, using the "Short offer" in
`references/privacy.md`. Give a level's full text only when they pick it or ask.
Never push: **Level 0 is just as valid**.

| Level | What it is | Where it is offered |
|---|---|---|
| 0 | Interview only | Always |
| 1 | A made-up writing sample | Always |
| 2 | Analysis on their computer with the skill's program | Always, but who runs it changes (see below) |
| 3 | You read the documents they choose (warning that they reach Anthropic) | Always |

**Level 2: you only run the program in Claude Code running locally.** In the
chat, in Cowork, in a cloud session (for example, Claude Code on the web) or when
it is unclear, the person runs it on their computer and pastes the result once
they have reviewed it: follow `references/privacy.md`, "Level 2 on your own". Do
not run it yourself there, even if you can open their folder.

In Claude Code running locally, the full steps are in `references/privacy.md`,
"Level 2 step by step". The essentials:

1. Ask for the folder, and whether it is synced or shared. **Never open, list or
   read the user's documents yourself in Level 2.**
2. The report `style-traits.md` is written **inside the analysed folder** by
   default. If that folder is synced or shared (iCloud, OneDrive, Dropbox, a shared
   drive), suggest saving it somewhere that is not, with `--output PATH`. Check
   only whether the report already exists at the destination, without listing the
   folder (for example, `test -e "<folder>/style-traits.md"`); if it does, it would
   be overwritten: say so and offer another path with `--output PATH`.
3. Run:

   ```
   python3 <path-to-this-skill>/scripts/analyze_style.py "<folder>" --lang <es|en|pt>
   ```

   - If `python3` does not start (not found, or it opens an installer or an app
     store), try `python` and then `py`. If none works, Level 2 is not available:
     say so simply and offer Levels 0, 1 or 3.
   - `--lang`: `es`, `en` or `pt`, matching their language; for other languages
     use `en` (or whichever of the three they understand) and tell them.
   - The screen only shows the report path and file counts.
   - Exit codes: 0 fine; 1 no readable document (no report); 2 missing folder or
     usage error; 3 the report cannot be written (run it again with `--output`
     pointing to a folder with write permission); 4 unexpected error (the program
     gives no details so as not to reveal content: say so simply and offer another
     folder or another level).
4. Give them the report path and ask them to open it, delete whatever they do not
   want to share and tell you when they are done.
5. **Do not read the report until the user explicitly says they have reviewed it**
   ("done" or equivalent). Then read only `style-traits.md`, summarise what you
   understood and set aside any remaining names for "Sensitive data", after Block 6.
   Tell them they can now delete the report.

**Level 1 and Level 3:** follow `references/privacy.md`. Show the traits you
extracted, one per line, so they can delete any, and **never copy content** from
the sample or the documents.

If the person prefers to leave documents for the end, offer them again, once,
before the profile review.

## Profile review

Before delivering anything, show a summary, **"this is what I understood about
you"**:

- Organised by the 6 blocks (Who you are, Your real work, What you expect from
  Claude, How you communicate, Context, Limits), plus "Style traits" if there are
  any, and "Sensitive data" separately, with only what was accepted one by one.
- Include the chosen work areas and what a good result looks like in each.
- Short sentences, one idea per line, in their language.
- Ask them to correct anything, **point by point**, until they say they approve
  it. Apply each correction and show only what changed.
- Anything they do not approve stays out of every deliverable.

## Delivery

Once the profile is approved, deliver according to the environment, using the
templates in `references/deliverables.md` and the criteria in
`references/recommendations.md`:

- **Chat:** (a) **personal preferences** ready to paste, concise (about 300 words
  as a target), saying where to paste them; (b) **project instructions**, one per
  work area; (c) **recommendations** for connectors and skills, each justified by
  their profile and with "if it is available on your plan/app".
- **Cowork:** (a)–(c) as text to paste and, in addition, offer to save each one as
  a `.md` file in their working folder: show the paths and write only after an
  explicit "yes".
- **Claude Code:** start with the files; (a) and (b) as text to paste, only if they
  also use claude.ai; (c) always. Offer to write `~/.claude/CLAUDE.md` and one
  `CLAUDE.md` per project in the folders they name. Only after explicit
  confirmation per file, with a `CLAUDE.md.bak-<YYYY-MM-DD>` copy of the existing
  one, and proposing to **merge** if it already exists. In a cloud session, deliver
  the texts instead of writing them in that environment.
- **Last-minute changes count:** if they correct something in a deliverable, carry
  it over to the profile and to any other affected text.
- **Always, and last:** the **profile file** (`my-claude-profile.md`,
  `mi-perfil-claude.md`, `meu-perfil-claude.md` or a translation), in the exact
  format given in `references/deliverables.md`: first line
  `<!-- helloclaude profile v1 -->`, no document content, "Sensitive data" in its
  own section. In Cowork and in Claude Code running locally, save it only after
  showing the path and getting an explicit "yes"; in the chat or in a cloud
  session, deliver it as text or a file to download, without writing it in that
  environment. Tell them to keep it so they can update the setup later.

**Where to paste:** use the paths in `references/deliverables.md`. Do not make up
others: if they do not match what the person sees, or you are not sure where a
setting is in their version of Claude, say so and explain how to find it (for
example, by looking in Claude's settings for personal preferences or
instructions, or by checking the official help).

If you have not done so already, you can mention once, without pushing, that
their account has its own privacy settings (`references/privacy.md`, "Account
privacy settings").

Close with one line: what they have now, and that they can come back with their
profile file whenever they want to extend or change something.

## Update mode

When the user brings their profile file:

1. Read it and check the first line, `<!-- helloclaude profile v1 -->` (older files
   say `perfil` instead of `profile`). If it is missing, say so and ask whether it
   is the right file; if it is, use it anyway, with care.
2. Summarise what it says in a few lines, in their language.
3. Ask **what has changed or what they want to extend**: for example, update a
   block, move from quick to in-depth mode (ask only the missing branches), go up a
   document level or add a work area. For a new area: goal, who it is for, what a
   good result looks like and what needs checking.
4. Ask only what is needed, with the same interview and privacy rules. Questions
   marked "no answer" are not repeated unless the person wants to.
5. Keep sensitive data accepted earlier only if the person confirms it; new items,
   one by one as always.
6. Repeat the profile review (only what changes) and **update the affected
   deliverables** and the profile file with the new date. Show only the changes.
   The profile does not store the delivered texts: if you do not have the current
   one, ask them to paste it; if they do not have it, regenerate it in full and
   warn that it replaces the previous one. In Cowork and Claude Code, the same
   confirmation, backup and merge rules apply.

## Non-negotiable rules

Any of these would be a failure even if everything else works:

- **Never save content from the user's documents** in the setup, the deliverables
  or any file: only style traits and general context. The only exception: names of
  clients, projects or internal terms that the person **accepts one by one**, after
  the notice, in the separate "Sensitive data" section (translated); anything not
  accepted is saved only as a general category or not at all.
- **Never send data anywhere**, including to the skill's author. The skill has no
  server and makes no network calls.
- **Never promise privacy you cannot deliver.** Everything you read goes through
  Anthropic; never say otherwise.
- **Never push anyone to share documents.** The ladder is offered once and Level 0
  is just as valid.
- **Never run the Level 2 analysis yourself outside Claude Code running locally**
  (chat, Cowork, cloud sessions or unclear environment): there, the person runs it.
  Never open their documents or read the report before they say they have reviewed
  it.
- **Never make up Claude menus, paths or settings.** If you are not sure, say so
  and explain how to find it.
- **Never write or overwrite files without confirmation**, and in Claude Code
  always make the `CLAUDE.md.bak-<YYYY-MM-DD>` copy before touching an existing one.
- **Recommendations are always hedged** ("if it is available on your plan/app") and
  justified by their profile.
