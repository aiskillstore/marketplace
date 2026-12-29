# Deliverables: templates per environment

This file has the templates for what you deliver at the end. It is written in English; you,
Claude, write the deliverables **in the user's language** (the one used in the interview,
unless they ask for another). The templates are a guide: remove what does not apply and do not
fill gaps with guesses.

Rules for every deliverable:

- **Only what was approved.** Use only the profile the person approved in the review. Nothing
  they corrected or deleted.
- **Never document content.** No sentences, fragments or figures that appear in them. Style
  measurements ("short sentences, about 10 words") are fine. Only style traits and general
  context.
- **Sensitive data separately.** Names of clients, projects or internal terms only if the
  person accepted each one (see `privacy.md`, "Sensitive data"), and always in their own block
  titled "Sensitive data" (translated), at the end, so it is easy to remove.
- **Instructions, not a biography.** Write in the second person, addressing Claude ("Answer…",
  "Ask me before…"), in short, concrete sentences. Prioritise what changes Claude's behaviour;
  leave out what does not.
- **Do not make up menus.** If you are not sure where a text is pasted in their version of
  Claude, say so and explain how to find it (see "Where to paste it" in each template).
- **Text to paste goes in a code block.** That way it is copied whole, including the first line
  of the profile, which would otherwise be invisible.
- **Deliver one at a time.** Present each deliverable separately, with one line on what it is
  for, and ask whether they want to adjust anything before moving on to the next.

## Personal preferences

A text that applies to **all** their conversations with Claude. It must be **concise: about 300
words as a target**, never much more. If you have to cut, keep what changes the answers most, in
this order:

1. Who they are and what they do (one or two sentences).
2. How they want to be answered: tone, language, length, format.
3. What annoys them about an AI's answers and must not happen.
4. How to write on their behalf, if there are approved style traits.
5. Limits: what Claude must never do and when to ask first.
6. What Claude helps them with most (one sentence).

Anything specific to one work area goes in its project instructions, not here. Accepted sensitive
data, if any, usually fits better in project instructions than in personal preferences.

**Template** (in the user's language):

```markdown
I am a [profession] in [sector/type of organisation]. [One sentence about their main work].

How to answer me:
- [Tone: friendly/formal; form of address if the language has one]
- [Language or languages]
- [Length: short and to the point / complete when the topic calls for it]
- [Format: paragraphs, lists, tables…]

Avoid: [what annoys them, e.g. rambling, unnecessary praise, too many lists].

When you write on my behalf: [approved traits: form of address, greeting and sign-off, sentence
length, format].

Limits:
- Never [what it must not do, e.g. make up facts; if you do not know something, say so].
- Ask me before [cases].
- [If they are bound by professional secrecy or handle regulated data: warn me if I paste real
  data about clients or patients.]

You mostly help me with [main tasks].
```

**Where to paste it:** in claude.ai or the app, under **Settings > Your Claude > Instructions for
Claude**. In versions with the older settings it is under Settings > Account. It applies to every
conversation, including Cowork. These are the English names as of late 2026: the menu may be
translated or have changed. If the person cannot find it, say so and suggest looking in the settings
for "instructions" or "personal preferences", or checking the official help.

## Project instructions

One text per **work area** found in the interview (for example, "Client emails", "Lesson planning",
"Contract review"). Suggest the areas and let the person choose; two or three are usually enough. Each
text can be longer and more specific than the personal preferences.

**Template** (one per area, in the user's language):

```markdown
# [Area name]

Goal: in this project you help me [specific task].

Context:
- [Type of clients, audience or students, in general]
- [Rules that apply: confidentiality, regulation, school rules…]
- [Jargon or acronyms you should understand without explanation]

How to work:
- [What a good result looks like, in their words: structure, length, what must not be missing]
- [If writing on their behalf: approved style traits and how to address the recipient]
- [Sources or references I use: regulations, style guide, methodology]

Before treating something as final:
- [What must be verified or reviewed by an expert]

Sensitive data (accepted by me):
- [Only if they accepted it one by one; if there is none, remove this block]
```

**Where to paste it:** in claude.ai or the app, create a project in the **Projects** section and paste
the text into its instructions. If they cannot find it or their plan does not include it, say so and
suggest the official help; they can also paste the text at the start of a conversation on that topic.

## Recommendations

A short list (3 to 6 points) of connectors, skills or Claude features that would be useful to them,
chosen with the criteria in `recommendations.md`.

**Template** (in the user's language):

```markdown
Recommendations for you (if they are available on your plan or app):

- **[Category, e.g. email connector]**: [why, in one line, tied to something they said in the
  interview].
- …

How to check: in claude.ai or the app, open "Customize" and look for "Skills" or "Connectors" (the
name may vary). If it is not there, your plan or app may not include it yet.
```

No made-up product names or promises of availability: always "if it is available on your plan/app".

## Claude Code

Besides the three texts above, in Claude Code you can **write files**, always under these rules:

0. **Explain what applies where.** Claude Code reads `CLAUDE.md`; personal preferences apply to claude.ai
   and the app. Start with the files and offer the texts to paste only if they also use claude.ai.
1. **Global: `~/.claude/CLAUDE.md`.** Content: the same as the personal preferences (it can be a bit
   longer), plus any technical conventions they gave (for example, code style or commit messages).
2. **Per project: `CLAUDE.md` in the project folder.** For each work area, offer to write a `CLAUDE.md`
   with its project instructions in the folder the person names. Do not choose the folder yourself.
   **That file is usually shared with the team through git.** Say so and, by default, leave out sensitive
   data and personal preferences. If they want them there, offer `CLAUDE.local.md` and check that git
   ignores it, as well as the `.bak-*` copies.
3. **Confirmation before writing.** Show the full text and the exact path, and write only after an
   explicit "yes". One "yes" covers one file, not all of them.
4. **Backup.** If the file already exists, before touching it copy it next to it as
   `CLAUDE.md.bak-<YYYY-MM-DD>` (today's date; if that copy already exists, add a suffix, e.g. `-2`). Say
   where the copy is.
5. **Merge, do not overwrite.** If the file exists, read it and propose a merged version: keep what it
   had, add what is new and point out conflicts (for example, two different tones) for the person to
   decide. Show the proposal before writing.
6. **In a cloud session** (for example, Claude Code on the web), files would be written in that
   environment, not on their computer. Tell them and offer the texts to copy instead of writing them.

## Cowork

In Cowork, deliver the same texts (personal preferences, project instructions, recommendations) **to
paste** and, in addition, offer to save them **as `.md` files in the working folder**, one per
deliverable, so they have them at hand. Ask first which folder to save them in if it is unclear.

**Confirmation before writing.** Before writing any file, show the list of exact paths you are going to
create and ask for **an explicit "yes"**. Without that "yes", write nothing: the texts have already been
delivered to paste.

Suggested names (translate them into the user's language):

- `personal-preferences.md`
- `project-instructions-<area>.md` (one per area)
- `recommendations.md`

If a file with that name already exists, do not overwrite it without asking: suggest another name or a
dated copy.

## Profile file

It is **always** delivered, in every environment: a file with the approved profile, to resume or extend the
setup later (see "Update mode" in `SKILL.md`).

- **Chat:** offer it as a file to download if the app allows it, or as text for them to save.
- **Cowork and Claude Code running locally:** save it in the folder the person names. Before writing it,
  show the exact path and ask for **an explicit "yes"**; without it, deliver it as text. If a file with that
  name already exists, do not overwrite it without asking, and make a copy first.
- **Cloud session** (for example, Claude Code on the web): do not write it in that environment, because it
  would not end up on their computer. Deliver it as text or as a file to download.

**File name**, depending on the user's language:

- English: `my-claude-profile.md`
- Spanish: `mi-perfil-claude.md`
- Portuguese: `meu-perfil-claude.md`
- other languages: a natural translation of the same name.

**Rules:**

- The **first line** is exactly `<!-- helloclaude profile v1 -->` (untranslated: it is how the file is
  recognised).
- Section titles translated into the user's language, in this order.
- **Never document content**: no sentences, no fragments, not the Level 1 sample. Only style traits and
  general context.
- "Sensitive data" only with what was accepted one by one; if there is nothing, the section says "None".
- Skipped questions are recorded as "no answer", so that update mode does not repeat them unless the person
  wants to.

**Exact format** (with translated titles):

```markdown
<!-- helloclaude profile v1 -->
# My Claude profile

Date: [YYYY-MM-DD] · Mode: [quick/in-depth] · Document level: [0/1/2/3]
Language: [language of the conversation and the deliverables]

## 1. Who you are
- [Profession, sector, experience, company/self-employed/student]

## 2. Your real work
- [Frequent tasks, what takes the most time, tools]

## 3. What you expect from Claude
- [What they want help with, what they already delegate, what they would never delegate]

## 4. How you communicate
- [Tone, languages, length, format, what annoys them]

## 5. Context
- [Types of clients or projects, jargon in general, rules]

## 6. Limits
- [What Claude must never do, when to ask first]

## Work areas
### [Area name]
- Goal: [specific task]
- Who it is for: [recipients, in general]
- Good result: [in their words]
- Check: [what must be verified]
- Where it is: [claude.ai project or path to the `CLAUDE.md`]

## Style traits
- [One approved trait per line, from Levels 1–3; or "No documents"]

## Sensitive data
<!-- Separate section: delete it if you share this file. -->
- [Only names accepted one by one; or "None"]
```
