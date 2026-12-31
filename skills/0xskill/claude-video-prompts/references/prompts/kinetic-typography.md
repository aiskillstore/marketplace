# Kinetic typography

Words are the picture. These work for hooks, quotes, titles and lyric-style edits. Replace every
`[BRACKET]`; keep the timestamps unless you change the length.

## K1. Word-by-word hook

**Model:** Opus 5.5 · **Length:** 7 s · **Format:** 9:16, 1080×1920

```text
Make a 7-second vertical video (1080x1920, 30 fps) of kinetic typography for a short-form hook.
Copy, exactly: "[STATEMENT OF 5-9 WORDS]". The word "[KEY WORD]" is the accent.
0-0.2s: my handle "[@HANDLE]" is already visible small at the top, so frame 0 is not empty.
0.2-3.0s: the words slam in one at a time (scale 1.6 to 1, snappy, about 0.25 s apart), stacked
two or three words per line, huge and centred. The key word lands last in [ACCENT HEX].
3.0-7.0s: everything holds still; at 3.4s a thin accent underline sweeps under the key word.
Look: background [BG HEX], text [TEXT HEX], font Archivo Black. No narration, no images.
Build it as a HyperFrames composition and render it to MP4.
```

**Why it works:** the statement is readable by 3 s and then held for 4 s; one accent; frame 0
already shows the handle, which becomes the thumbnail.

## K2. Quote card, line by line

**Model:** Opus 5.5 · **Length:** 10 s · **Format:** 16:9, 1920×1080

```text
Make a 10-second 1920x1080 quote video. Editorial look: off-white background #F6F3EE, ink #1A1A1A,
accent [ACCENT HEX], quote in Fraunces 400 at about 76px, attribution in Inter 700 small caps.
Quote, exactly, split into these lines: "[LINE 1]" / "[LINE 2]" / "[LINE 3]".
0s: a large accent opening quotation mark is already on screen top-left.
0.3-3.5s: the lines rise out of a mask one after another (smooth ease, 0.6 s each, 0.8 s apart).
3.8s: an accent underline draws under the phrase "[PHRASE TO UNDERLINE]".
4.5s: "- [NAME], [ROLE]" fades up below. Hold everything still until 10s.
No narration, no images. Build it with HyperFrames and render to MP4.
```

**Why it works:** each line has its own beat, the underline points at the idea, and the 5 s hold
covers the reading time of a three-line quote.

## K3. Numbered list title

**Model:** Opus 5.5 · **Length:** 10 s · **Format:** 9:16, 1080×1920

```text
Make a 10-second vertical (1080x1920) list intro: "[N] [THINGS] I [VERB] every day".
Frame 0: the big number "[N]" is already on screen in [ACCENT HEX], top third.
0.2-1.6s: the rest of the title types in word by word below the number (rise from a mask).
2.0-8.0s: [N] items appear one by one, 1.5 s apart, each as a rounded row with its number in an
accent circle on the left and the name on the right: [ITEM 1]; [ITEM 2]; [ITEM 3].
Each row slides in from the right (dramatic ease, 0.5 s) and stays.
8.0-10.0s: the title and all rows hold. Background [BG HEX], white text, font Inter 800.
No narration, no images. HyperFrames composition, rendered to MP4.
```

**Why it works:** a list is a promise; the number on frame 0 sells it, and rows that stay let the
viewer pause and read.

## K4. Beat-grid text cut

**Model:** Opus 5.5 · **Length:** 8 s · **Format:** 1:1, 1080×1080

```text
Make an 8-second square (1080x1080) text-only video cut to a 120 BPM beat grid (one beat = 0.5 s),
for a music post. Words, one per beat, hard cuts, no transitions:
"[WORD 1]" "[WORD 2]" "[WORD 3]" "[WORD 4]" "[WORD 5]" "[WORD 6]" "[WORD 7]" "[WORD 8]",
then the phrase "[FINAL PHRASE]" from 4.0s to 8.0s.
Each word fills the frame (as large as fits), alternating black on [ACCENT HEX] and [ACCENT HEX] on
black every beat. Each word pops from scale 0.9 to 1 in the first 0.1 s of its beat, then holds.
The final phrase sits on black, in two lines, accent colour, and holds.
Font Bebas Neue. No audio. Use a timed clip per word at exact multiples of 0.5 s.
Build it in HyperFrames and render to MP4.
```

**Why it works:** timing in beats (not "fast") makes the cut land on any 120 BPM track you add
later in your editor.
