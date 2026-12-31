# Reading a video from frames

## Contents

- What the sheets can and cannot show
- Traps
- Cost by length
- Long videos
- The transcript
- What runs where

## What the sheets can and cannot show

Each frame carries its time and its shot number, `0:12.5 #4`. Frames run left to right, then down. The overview takes the opening frame, one frame about 0.4 s into every shot, one at least every 2 seconds in between, and the last frame. In longer videos the steps grow so the total stays at 72 frames or fewer; then a shot can go by without a frame of its own. `overview.md` lists the time of every frame, so you never have to guess one.

| You can say | You cannot say from frames alone |
| --- | --- |
| what is in the picture, where, in which order | that something happened "suddenly" or "smoothly" |
| what the text reads | that a text was on screen for the whole time between two frames |
| that the picture changed between two times | the exact moment it changed, before you zoom |
| how many shots, how long they are | whether a cut feels right |

## Traps

- **The gap.** A caption, a pop-up or a price can appear and go between two frames. "There is no text" needs a zoom through the stretch first.
- **The half-finished frame.** Text caught while it types on or fades in looks like a typo or an empty card. Look at the next frame, or zoom a second later, before you report it.
- **Word-by-word captions.** Captions that follow the voice show two to five words at a time. Take the full sentence from the transcript, and use the frames for the look of the captions.
- **The same scene again.** Two frames that look alike can be different takes, or one shot that comes back. The shot number tells them apart.
- **The list of shots.** It comes from measuring how much of the picture changes. Hard cuts are found reliably and to the frame, even when only part of the picture changes. Slow fades between similar pages can be missing; a big animation can count as a cut. Smaller jumps are listed apart: zoom into each with `--every 0.04` before you count it. When you state a number of shots, check it against the sheets, or write "about".
- **HDR video** (most recent phones): the sheets look greyer than the video. `overview.md` says when this applies. Do not comment on colour then.
- **Tiny text** in screen recordings: use `--at` on one frame. If it is still not readable, say so rather than reconstructing it.

## Cost by length

A full sheet costs about 1,900 to 3,100 tokens on current Claude models (one token per 28 × 28 pixels, as described in https://platform.claude.com/docs/en/build-with-claude/vision, checked 2026-12-22), and less on models that shrink images.

| Video | Frames, about | Sheets, about | Transcript | Together |
| --- | --- | --- | --- | --- |
| 30 s | 20 | 1–2 | 100 words | 3,500 tokens |
| 3 min | 72 | 3–4 | 450 words | 12,000 tokens |
| 10 min | 72 | 3–4 | 1,500 words | 14,000 tokens |
| 60 min | 72 | 3–4 | 9,000 words | 25,000 tokens |

A zoom adds up to two sheets, a single frame one picture of about 1,800. `--frames 36` halves the overview when the user only cares about the words; `--frames 140` doubles it for a fast, silent video.

## Long videos

1. Read the transcript first and split the video into chapters: a new topic, a new speaker, a long pause, a new screen.
2. Match the chapters to the sheets. Slides and screens often change exactly there.
3. Zoom across every boundary you give a time for, from a few seconds before to a few after. The last scene of one part is easily given to the next.
4. Zoom into the chapters the question is about, one stretch of 10 to 60 seconds at a time.
5. In the report, say which chapters you looked at closely and which only in the overview.

For a silent long video, zoom through it in even stretches where the overview shows change, and leave out the parts where nothing moves.

## The transcript

- Starts are good to about 0.3 s. Ends often run on into the pause that follows.
- Expect mistakes in names, brands, numbers, and words from another language. Compare with on-screen text.
- With music or noise and no speech, a recogniser can invent a few words, often a thank-you or a greeting. `overview.md` warns when there are very few words.
- It does not say who is speaking. Tell speakers apart only when the picture shows it.
- If the language was detected wrongly (the text is nonsense, or English that sounds like another language), run `look` again with `--language`.
- Japanese and Chinese often come without punctuation. Add it when you quote, and change nothing else.

## What runs where

Everything runs on the user's computer. The video, its sound and the frames are not uploaded by these scripts; the frames and text you open become part of this conversation, like any file you read. Tell a user who asks.

- **FFmpeg** reads the video. Free, LGPL 2.1 or later with some parts GPL: https://ffmpeg.org/legal.html
- **Speech to text**: `npx hyperframes@0.9.33 transcribe` (Apache-2.0), run with its usage statistics turned off. It uses Parakeet when that is installed and knows the language, otherwise whisper.cpp (MIT) with the multilingual "small" model.
- The one-time download happens only with `--install`. Ask first.
