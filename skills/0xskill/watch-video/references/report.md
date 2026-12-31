# The report

## Contents

- Template
- What to look for, by kind of question
- Good and bad lines

## Template

Keep the order. Drop the sections the question does not need; "Answer" and "Could not tell" always stay.

```markdown
# <File name>: <what it is, in one line>

<Length, picture size, sound or not. How closely it was watched: "overview of 20 frames; 0:00–0:04 and 0:12–0:18 up close; transcript by local speech recognition".>

## Answer

<The question, answered first. One to six bullets, each with a time and a label.>

- [0:12.5] Seen: …
- [0:11.0] Heard: "…"
- [0:00–0:30] Inferred: … because …

## What happens

| Time | Seen | Heard |
| --- | --- | --- |
| 0:00.0–0:02.0 | … | "…" |

## Text on screen

| Time | Text, letter by letter | Where |
| --- | --- | --- |

## Shots and pace

<Number of shots, average and longest, where it is fast or slow, words a minute, pauses.>

## Could not tell

- <What stayed open, and what would settle it.>
```

"What happens" has one row per scene or topic, not per frame: 4 to 12 rows are enough for most videos. In the Heard column, quote the key sentence; do not paste the whole transcript, it is in `transcript.md`.

## What to look for, by kind of question

**"What is in this?" / a summary.** What it is and for whom, the claim or story in two sentences, the scenes, how it ends, what it asks the viewer to do. For a talk: the three to five points with their times.

**"When does … happen?"** Find it in the transcript or on the sheets, zoom with `--every 0.1` around it, give the time to a tenth of a second and what the frame just before showed. If it happens more than once, list all of them. If it never happens in the frames you saw, say how closely you looked.

**"What does the text say?"** Every text in order of appearance, letter by letter, with first and last time seen. Mark what is part of a logo, a caption or an interface. Report typos as they are.

**Review of an edit.** Work through these, and give the time for each note:

1. Opening: what is on screen in the first frame, when the first word is spoken, when the viewer learns what the video is about.
2. Text: readable at phone size? on screen long enough to read (about 3 words a second)? covering a face or another text? close to the edge?
3. Pace: the longest shot, pauses over a second, stretches where neither picture nor topic changes.
4. Words against picture: does the picture show what is being said, at that moment?
5. Ending: what is on screen last, is there one clear thing to do.

Give at most five fixes, the most useful first, each with the time and what to do instead. Say what already works; name the frame. Leave out notes on music, voice and sound level: you did not hear them.

**Screen recording, bug report, tutorial.** The steps in order: what was clicked or typed, what the screen showed next, the exact text of errors. Read the text from single frames with `--at`. Say which step first shows the problem.

**Meeting or lecture.** Chapters with times, decisions and tasks as they were said (Heard), who said them only when the picture shows it, slides with their titles.

**Check against a brief.** A table with one row per requirement: requirement, met or not, evidence with its time. "Not seen" is different from "not there": say how closely you looked.

**Two videos.** One `look` per video in its own folder. Compare the same things for both in one table.

## Good and bad lines

| Bad | Why | Good |
| --- | --- | --- |
| The video has a great hook. | no time, no reason | [0:00.0] Seen: "SOUND ON" across the first frame. [0:00.0] Heard: "Hear what's wrong with this cut." The question starts in the first second. |
| Upbeat music plays throughout. | not heard, only assumed | Leave it out, or: Could not tell: the music. I read a transcript, I do not hear sound. |
| At around 0:15 the scene changes. | could be zoomed | [0:17.6] Seen: cut from the train to a beach. |
| The speaker, a famous chef, … | a person named from the face | [0:03.0] Seen: a man in a white apron. No name on screen. |
| The text says "Get 50% off". (frame unreadable) | reconstructed | [0:21.0] Seen: a red button with text too small to read, also at full size. |
| The narrator sounds excited. | tone cannot be read | [0:21.0] Heard: "You have to try this." |
