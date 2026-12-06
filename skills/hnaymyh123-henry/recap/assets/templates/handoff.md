# Handoff template (to Codex, a new session, or another person)

A handoff produces two things:

1. A handoff document written into the project (for example `docs/HANDOFF-{date}.md`; ask the user before writing the file);
2. A prompt the next agent can copy as-is.

## Structure of the handoff document

1. The project in one sentence, plus its north star
2. Current status: where we are, plus a progress table with verification status
3. Changes in this period: what was done and why
4. Decisions made, with reasons (mark the ones the AI made by default)
5. Work in progress or unfinished, down to files and commands
6. The plan ahead, by batch or phase
7. Items waiting for the user's decision: the next agent must not decide these itself
8. Rules and no-go zones: files not to touch, operations not to run, limits on spending and external actions
9. How to verify: test commands and acceptance criteria

## Prompt skeleton for the next agent

```text
You are taking over further development of {project} (previously done by {who}). Project root: {path}.

1. Read first, in order:
   1. {instruction file, e.g. AGENTS.md / CLAUDE.md}
   2. {handoff document path}
   3. {decision log path and range}

After reading, restate to me in my language: your understanding of the current state, your first planned step, and the risks you see. Wait for my confirmation before changing any code.

2. First task: {…} (steps, acceptance criteria)

3. After that: {…}

4. Must follow: {no-go zones and rules}

5. How to report: conclusion first; which tests you actually ran and which you didn't; remaining risks.
```

Keep "restate before acting". It surfaces misunderstandings before the next agent changes anything, at the cost of one extra round of conversation.
