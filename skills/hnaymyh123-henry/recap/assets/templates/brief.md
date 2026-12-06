# Brief template: big picture first, then the recent changes

The reader is a user coming back after some time away. What they're missing is the whole picture. Write the five parts below: the first three give the big picture, the last two land on what's recent.

How to write: like a colleague who knows the project briefing the user face to face. Short, conversational sentences; say each thing once; prefer paragraphs and use short lists only for parallel items; no "→" telegraph style, no emoji status markers, no layers of bold; keep only the numbers and times that matter; add a parenthetical explanation only for genuinely unfamiliar terms. Keep it to about one screen: roughly 30 lines, about 1,200 Chinese characters or 500 English words, not counting the text diagram. Cut padding and adjectives. Write in the user's language and translate the headings below to match.

---

*As of {MM-DD HH:MM}. You were last in this project at {MM-DD HH:MM}; {what happened since, in one sentence}.*

(If the user asked a specific question, answer it here in one sentence; otherwise leave this line out.)

**What this project is.** Two or three sentences: what it is, which roles exist and what each one does, where it runs, where its scope ends, where it came from.

**Philosophy.** One paragraph of two or three sentences: the core idea and the trade-offs it brings, with the user's most important quote embedded (with its date). No bullet points.

**Current architecture.** First draw a diagram of the current architecture, then explain in two or three sentences how data and decisions flow through a day. Mark recently changed parts in the diagram (dashed, or "new"), and say in one sentence which discussion added them and why. Don't write a history; tell the full story only if the user asks for detail.

How to draw it:
- Always put a top-down text diagram in the body (a code block of about ten lines) so it shows up in any interface. CJK characters don't line up well in monospace fonts, so draw a single column, not boxes side by side.
- For a clearer picture, add a PNG: write a JSON spec as described at the top of `scripts/draw_diagram.py` (the row layout is the easiest; for exact placement see `references/diagram-example.json`). Keep the JSON and the image in the system temp folder, not in the project. Run `python "<skill dir>/scripts/draw_diagram.py" <spec.json> <out.png>`, look at the image yourself, then send it to the user with a file-sending tool. Without matplotlib, use the text diagram only.
- Inline widgets such as show_widget don't display in some interfaces (for example the Code tab, or remote viewing on a phone or the web), and a tool saying "displayed" doesn't mean the user saw it. Don't rely on them alone.
- Include only what's in use now: agents, automated jobs, external services, where data lives. Arrows show where data or instructions go. At most 8 to 10 boxes.

**What we were doing before you left.** Two to four short list items, at most two sentences each: what was being done and where it stands now (done / done but not verified / in progress / blocked). If something went wrong, say so plainly. Mention defaults the AI chose on the user's behalf only if they affect the direction.

**Next steps.** First, one or two sentences comparing reality with the philosophy and saying where it still falls short (this is the drift check). Then two or three directions, one sentence each on what, why and the cost, with the recommended one marked. Decisions only the user can make get one sentence; if there are none, leave them out.

End with one question: which way next?
