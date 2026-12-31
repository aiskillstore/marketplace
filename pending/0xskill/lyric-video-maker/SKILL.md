---
name: lyric-video-maker
description: Turn a finished song and its lyrics into a lyric video in which every line is a real place and the words are things in it - burned, baked, stitched, lit window by window, blown away by the wind - each word landing when it is sung. Finds the start of every word by listening to the song on the user's own computer, or takes an LRC or SRT file; builds a new 3D scene for each line in Three.js, records it frame by frame in headless Chrome, and measures every word for timing, size and contrast. Makes 9:16 for TikTok, Reels and Shorts, 16:9 for YouTube, and 1:1. No template, no video model, no paid service, no upload. Use it whenever someone has a song, a track, a demo, a chorus or a jingle and wants a lyric video, lyrics on screen, a kinetic typography or music video, karaoke-style visuals, or a clip to post their music with, even if they do not say "lyric video".
license: Proprietary. Licensed under the 0xskill terms at https://0xskill.com/terms
compatibility: Needs Node.js 22+, FFmpeg on PATH, Google Chrome (or CHROME_PATH) with a GPU, a shell, 8 GB of memory, 3 GB of free disk, and network access for npm packages and, once, 1.3 GB of listening models. The agent must be able to look at images. Listening works for English; other languages need an LRC or SRT file.
metadata:
  version: "1.0.1"
  updated: "2026-12-25"
---

# Lyric video maker

A song and its lyrics become `film.mp4`: 1080x1920, 1920x1080 or 1080x1080, 30 fps, H.264, the user's own mix under it.

The bar is not "text that moves in time". It is: **the words are things in the place the line is about.** Not type over a
picture: a word is iced on the cake, chalked on the runway, spelled by the lit windows across the street. Take the word away
and the place must miss something. A stranger should stop for it with the sound off.

Reply in the language the user writes in.

## Before you start

- `<skill>` is the folder this file is in. Make the project in the user's folder, not in `<skill>`.
- The user must have the right to use the song. Ask only if it looks like somebody else's (`references/rights.md`). Never fetch a song or lyrics from the web.
- **The film shows the words of the sheet, letter for letter.** Never correct, join, split or add one, in no copy of it either. If something looks like a slip, show it as written and mention it at the end.
- Work through the steps without stopping for approval. If the lyrics are missing, ask for them.
- **Work in few, large steps**: everything you know is wrong is repaired in one go, then looked at once. `references/kit.md` is all there is to know about the kit; its source adds nothing and is long. There is no example film, on purpose: the places come from this song.

## Steps

### 1. The song

```sh
node <skill>/scripts/doctor.mjs                                    # what is missing, and what will be downloaded
node <skill>/scripts/new.mjs <project> <song> --aspect 9:16        # or 16:9, 1:1
node <skill>/scripts/align.mjs <project> <lyrics.txt>              # or .lrc / .srt: no listening, no download;
                                                                    # only line times in it? add --listen
```

**Tell the user before the first run of `align.mjs`** what it downloads: 1.3 GB once, from the sources `doctor.mjs` prints.
It listens three times and names the words it is unsure of. Look at the pictures it lists (`references/timing.md` says how to
read them), decide where those words begin, and set them in one command: `align.mjs <project> --fix "12=28.30 40=+0.12"`. Leave the
other words alone. A word 0.2 s late spoils a scene; this is the cheapest place to repair it.

### 2. The plan

Read `references/scenes.md` and `references/kit.md`. Write `<project>-plan.md`: first one sentence that says **who wants what, and what is
different at the end**, then one row per shot: line, place, **what the word is made of and how it comes to be there**, light and
colours, what else moves, camera, verse or chorus. Check your own table before you build:

1. For every line: is the word something this place would really have, and does the verb of the line do something to it?
2. The first second already has movement and something to read: the first word, or, if nobody sings yet, the name of the song as a thing of that place (`title`).
3. No material twice (a returning chorus: once, but changed). No two neighbours with the same light, layout or camera. No shot over 7 s.
4. Bright letters on dark ground or dark on bright, written into the table for every shot. Middle on middle is what fails later.
5. The verse is calmer and darker, the chorus brighter, fuller, with twice as many cuts. One moment is larger than all others.
6. The last 3-5 seconds are an action that answers the opening, not a pause. The film runs to the last sound of the song.

### 3. All scenes

Choose two or three fonts that belong to this song and enter them in `film/fonts.js`. Write every scene, one file each, and list them in
`film/film.js`. For each: the place first (what stands in front, in the middle, behind), then the word as part of it, then light,
what lives there, the camera. Then look at everything at once:

```sh
node <skill>/scripts/check.mjs <project>                           # 40 s: every word measured, words.jpg, the faults
```

**Look at `words.jpg`** and read the list. The list knows whether a word is on time, clear, large enough, held by something you can see, free of things
before it, in the picture until its line is over, and whether the chorus rises. Your eyes must answer the rest:

- Is it a place, or things before a gradient? Is there an empty area larger than a quarter of the picture? Which two scenes look alike?
- Can you read every word at the size of a phone, at once, in the right order? Does confetti, smoke or a reflection run over one that has been sung? Nothing may.
- Do letters lie on, hang from or grow out of something?
- Do at least three things move besides the word: weather, a person, a lamp, the camera?
- Would you know the feeling of the line without reading it?

Repair all of it, in all scenes, then check again. **Two rounds at the least**; look at one scene large or as movement only where the small picture
leaves a question: `render.mjs <project> still 4.2,4.9,5.6` or `render.mjs <project> sheet --shot kitchen`.

### 4. The film

```sh
node <skill>/scripts/render.mjs <project> film                     # 40 s of film: 2-4 min; 3.5 min of song: 10-20 min
```

It checks once more, records, puts the song under the picture and draws `watch-1.jpg` … from the finished file. Run it in the background; after an
interruption add `--resume`. **It exports nothing while a fault is open.** Repair the fault. Only if it is meant and good that way, accept it, each
word with its own true reason, because the user will read it: `check.mjs <project> --accept "37=the word is smoke and thins out on purpose"`. Do not
work around this with FFmpeg. Look at every `watch-*.jpg`. After a change in one scene: `film --shot <name>`.

### 5. Hand over

Give the path, length and size of `film.mp4`, and in a few lines:

- the idea of the film in one sentence, and one line on what the words become in each part
- **every line of `tell-the-user.txt`, unchanged**: that nobody has listened, which words are uncertain, what was left as it is and why
- ask the user to watch once with sound and name any word that comes early or late
- one sentence on how to change it ("say which line, and what it should be instead"), and that the other shapes can be made from the same scenes

## Files

- `scripts/`: `doctor.mjs` what is missing · `new.mjs` start · `align.mjs` when each word is sung · `check.mjs` every word and the whole film measured · `render.mjs` stills, sheets, the film. Each has `--help`.
- `references/`: `scenes.md` from a line to a place, rise and climax, whole songs, shapes · `kit.md` the parts, with the contract of a scene · `timing.md` listening, reading the spectrum, LRC and SRT, how exact it is · `rights.md`
- `assets/starter/` the project that `new.mjs` copies: `kit/` the parts, `film/` empty
