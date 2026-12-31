# Sound: voice, captions, music and effects

`scripts/sound.mjs` turns one file, `sound.json` in the project folder, into a spoken, captioned,
scored soundtrack, plus `cues.json` with every time the picture needs. Plain Node (20+) and FFmpeg.
The voice and the listening run through `npx hyperframes@0.9.33` (`tts`, `transcribe`), locally, free,
with no account.

Contents: 1. When a video gets sound · 2. Writing for the ear · 3. The workflow · 4. sound.json ·
5. Times · 6. cues.json · 7. Music, effects, scene sound · 8. Captions · 9. Voices and rights ·
10. Checks · 11. Troubleshooting · 12. Limits

## 1. When a video gets sound

On by default for anything meant for Shorts, Reels, TikTok or YouTube, and for launch videos. Off for
overlays, lower thirds, charts for slides, loops, and whenever the user says so. State the choice in one
line ("It gets a voice, captions and a music bed; say if you want it silent") and go on; do not ask.

With a voice, **the voice sets the length of every shot**, not reading time: write the lines, run
`voice`, then cut the picture to the line and word times in `cues.json`.

## 2. Writing for the ear

- Talk to one person ("you"), in short spoken sentences, one idea each. No slogans.
- Say the question or the surprise in the first second; the first word starts at about 0.05 s.
- Write numbers and symbols as they are said ("twenty-eight", "sixteen by nine"): the voice reads
  `text` aloud. Captions show the words you wrote, unless the line's `show` says otherwise:
  `"show": { "sixteen by nine": "16:9", "two point three five": "2.35" }` speaks the words and shows
  the short form, marked while its spoken words run. `verify` accepts a recogniser that writes either; a ratio heard as "4x3" counts as "4:3".
- Contractions and plain words. Dry and a little funny beats excited.
- Leave a gap before a payoff (`"gap": 0.6`) and let the music stop there (`quiet`).
- After `voice`, read its table: a line marked `heard differently` will also be misheard by viewers.
  Rewrite it ("A race." was heard as "Erase"; "It's a race." was not) rather than hiding it.

## 3. The workflow

```sh
node <skill-dir>/scripts/sound.mjs voice  <project>    # lines → .sound/voice.wav + cues.json
#   … build or adjust the picture from cues.json …
node <skill-dir>/scripts/sound.mjs mix    <project>    # music + effects + scene sound → soundtrack
#   … render the video with the soundtrack …
node <skill-dir>/scripts/sound.mjs verify <video.mp4> --project <project>
```

Run `voice` again after changing a line (unchanged lines come from the cache in `<project>/.sound/`),
`mix` again after changing music or effects (seconds). `voice` exits with code 2 the first time when
the local voice is not installed: tell the user what it downloads (the message says: about 170 MB of
Python packages in a private cache folder, then about 340 MB of model on first use), and run the same
command with `--install` once they agree. Without Python, record the lines and give each a `file`.

The picture reads `cues.json` and plays `soundtrack.wav` (both paths can be changed in `files`), so the
live preview has sound and nothing is typed twice. `.sound/` is a cache; it can be deleted.

## 4. sound.json

```json
{
  "voice": {
    "voice": "af_heart", "speed": 1.1,
    "lines": [
      { "id": "open", "text": "Stuck on the first line? Same." },
      { "id": "try", "text": "Hey guys, so today... Delete.", "gap": 0.13 },
      { "id": "hook", "text": "Nobody filmed this cat.", "voice": "am_michael", "speed": 1.05, "at": 8.3 }
    ]
  },
  "music": { "bed": "shuffle", "sections": [{ "at": 0, "level": "intro" }, { "at": { "line": "hook" }, "level": "full", "snap": "beat" }] },
  "effects": [
    { "sound": "click", "at": { "line": "try", "word": "Hey" }, "until": { "line": "try", "word": "today", "edge": "end" }, "count": 18 },
    { "sound": "riser", "at": 6.5, "until": { "line": "hook" } },
    { "sound": "hit", "at": { "line": "hook" } }
  ],
  "quiet": [{ "from": 12.0, "to": 13.2 }]
}
```

| Field | Meaning |
| --- | --- |
| `length` | Film length in seconds. Default: last line's end + `tail` (default 0.8). Needed with no voice. |
| `files.cues`, `files.cuesScript`, `files.soundtrack` | Where the kit writes; relative to the project. Defaults `cues.json`, `cues.js`, `soundtrack.wav`. |
| `voice.voice`, `voice.speed` | Default Kokoro voice and speed (0.5–2) for every line. |
| `voice.gap`, `voice.first` | Default pause between lines (0.15 s) and the first line's start (0.05 s). |
| `voice.names` | Rare names said in the lines (`["Kerns"]`): the recogniser may spell them its own way, so `voice` and `verify` accept a close spelling. |
| `voice.lines[].id` | Name used by cues and captions: letters, digits, `-`, `_`. |
| `voice.lines[].text` | Exactly what is said and what the captions show. |
| `voice.lines[].at` / `gap` | A start time (section 5), or a pause after the line before. Not both. |
| `voice.lines[].voice`, `speed` | Per-line voice and speed. |
| `voice.lines[].file` | The user's own recording of this line (any format FFmpeg reads) instead of Kokoro. |
| `voice.lines[].captions` | Hand-set caption groups: the same text with `|` between groups. |
| `voice.lines[].show` | Spoken words shown in another form: `{ "sixteen by nine": "16:9" }`. Each key must be said in `text`. |
| `music.bed` / `music.file` | A bed made in code (section 7), or the user's own track (it needs a licence). |
| `music.bpm`, `music.start` | The bed's tempo, within 15 % of its own; when its first beat falls (a time). |
| `music.gain` | dB added to the bed (default places it 11 dB under the voice before ducking). |
| `music.sections[]` | `{ at, level, snap }`; level `off`, `intro`, `soft`, `full`. Before the first section: off. |
| `effects[]` | `{ id, sound, at, until, count, gain (dB), pan (-1…1), snap, seed }`. `id` names the moment so the picture can find it in `cues.json` and move on it. `count` spreads repeats from `at` to `until` (typing). A `riser` ends at `until`. |
| `ambience[]` | `{ sound or file, from, to, gain (dB), fade }`: a scene sound for a stretch, independent of cuts. |
| `quiet[]` | `{ from, to, keep }`: music and scene sound cut dead (no tails) unless `keep` lists them. The voice and effects still play. |
| `mix.duck` | How far the music dips under the voice, in dB (default 9; scene sound dips half). |
| `mix.lufs`, `mix.truePeak` | Master targets (default -14 LUFS, -1.5 dBTP so AAC stays under -1). |

## 5. Times

Anywhere a time goes (`at`, `until`, `from`, `to`, `music.start`, sections):

- a number of seconds: `4.5`
- a line: `{ "line": "hook" }` (its start), `{ "line": "hook", "edge": "end" }`
- a word: `{ "line": "try", "word": "Delete", "edge": "start", "nth": 1 }` (case and punctuation ignored)
- the film's end: `{ "end": true, "offset": -2 }`
- any of these plus `"offset"` in seconds, and `"snap": "beat"` or `"bar"` to land on the music's grid.

A line's `at` may only point at lines before it. Use times tied to words for anything that must sit on
the voice (a key click on each typed word, a hit on the punchline): they follow when a line is redone.

## 6. cues.json

Written by `voice` and refreshed by `mix`. All times in seconds from the film's start; multiply by the
frame rate for frames. The same data is written to `cues.js` as `window.SOUND_CUES = {…};` for HTML
compositions, which load it with `<script src="cues.js">` because they may not fetch at render time.

| Key | Content |
| --- | --- |
| `length` | Film length. Make the composition exactly this long. |
| `lines[]` | `{ id, text, show?, voice, start, end, words: [{ w, start, end }] }`: the spoken words. |
| `captions[]` | `{ line, start, end, words }`: groups of 2–5 words to show from `start` to `end`, with `show` applied. |
| `beat` | `{ bpm, beatsPerBar, start }` of the music, or null: cut on `start + n × 60 / bpm`. |
| `music`, `effects[]`, `ambience[]`, `quiet[]` | Every cue with its resolved time (`effects[].at`), so the picture can move on the same moment. |

## 7. Music, effects, scene sound

All of it is generated by code on this computer, the same every time, so there is no licence question.

| Bed | Tempo | Mood |
| --- | --- | --- |
| `waltz` | 138, in three | turning, a little funny: crafts, food, shops |
| `shuffle` | 92 | easy and sly, swung: jokes, mistakes found, myths, cats |
| `bossa` | 124 | light and sunny: explainers, travel, everyday tools |
| `night` | 80 | calm and sure: premium products, money, night |
| `lullaby` | 168, in six | tender: children, bedtime, memories, goodbyes |
| `funk` | 104 | busy and bright: launches, builds, lists |

Levels: `intro` is the harmony alone, `soft` adds bass and drums, all 6 dB lower, `full` the tune. Parts
join and leave while the piece runs on: keep `soft` under speech and open to `full` between lines.
A drop is `intro` until the moment, then `full`, with `riser` before and `drop` or `hit` on it.
A `land` is an accent on the chord the bed is playing, wherever you put it. If the last one falls in the last
4 seconds of the music (the film's end, or where a last `off` section begins), the bed ends there on its closing chord.

Effects: `whoosh`, `swipe`, `wipe`, `pop`, `click`, `backspace`, `enter`, `riser`, `hit`, `drop`, `ding`,
`shutter`, `tick`, `spray`, `snap`, `rewind`, `land` (`node sound.mjs --help` says what each is for).
Put one on every cut and on things that move; leave some cuts dry so the rest still count.

Scene sound: `room`, `rain`, `wind`, `rumble`, or a `file`. Its `from`/`to` are free of the cuts: start
it before the picture changes for a J-cut, end it after for an L-cut.

## 8. Captions

The kit groups words 2 to 5 at a time, breaks at punctuation, never ends a group on "a", "the",
"this", "on" and similar, and lets a one-word sentence stand alone ("Same."). Set groups by hand with
`captions` when the rhythm matters. A group appears 0.03 s before its first word and stays until the
next group, or 0.4 s after its last word when the voice pauses; the first group shows from frame 0.

On screen: mark the word being spoken (from `words[].start` until the next word starts); keep the
block inside the safe area of Shorts, Reels and TikTok, **nothing in the bottom 20 % or the right 12 %**
of a 9:16 frame; big, heavy type with a dark backing so it reads over any shot; brand colours only for
the marked word. The skill's own caption component does this.

## 9. Voices and rights

Tested in English only. You cannot hear the voices, so do not pick one for the user by taste. When
the voice matters, let the user choose: write a `sound.json` in a scratch folder with the same line
in each candidate voice, each after a line "This is <Name>." in that voice (`"gap": 0.6` between
voices), run `voice` and `mix`, convert the soundtrack to an `.m4a`, and send it. Until they answer,
use the candidate whose pitch moves most over the line (measure it: the spread of its pitch in
semitones) and that `voice` reports as heard without a difference. Keep the choice in one place:
the default `voice.voice`, with the other speaker's lines naming their own voice, so their pick is a
one-word change. Kokoro's voices: `af_heart`, `af_nova`, `af_sky`, `am_adam`, `am_michael`, `bf_emma`, `bf_isabella`,
`bm_george` (and voices for Spanish, French, Japanese and Chinese, untested here).

A voice may only imitate a real person who agreed to it. The user's own recordings (`file`) are fine;
music or effects files the user supplies need a licence that allows the use.

## 10. Checks

`verify` fails (exit 1) unless: integrated loudness is within 1 LU of -14 LUFS, true peak is at most
-1 dBTP, no stretch of at least 1 s is below -50 dB outside a `quiet` stretch, every script word is
heard, and at least 95 % of caption words start within 0.15 s of when they are heard (none beyond
0.3 s). A line's first word counts as in time when it is heard anywhere inside its own span:
its start is the line's trimmed audio start, which is exact, while a recogniser places an onset after
a pause loosely. Read its table into your report. It listens with the same engine `voice` used: once over the whole file, then again to
any line alone that the first pass missed words in (a recogniser can drop a line's first or last
word between long pauses), keeping the hearing that misses fewer.

## 11. Troubleshooting

| Symptom | Fix |
| --- | --- |
| `voice` exits 2 with an install note | Ask the user, then add `--install`. Python 3.10–3.13 needed. |
| `tts` fails after install | Delete the venv named in the note and run `--install` again. |
| A line is `heard differently` | Rewrite or respell it; check `verify` again after the render. |
| A name is `heard differently` ("Kerns" as "Kearn's") | Add it to `voice.names`; if the voice says it wrong, respell `text` and use `show`. |
| A word-tied cue throws `no word …` | The word must be in that line's `text`; punctuation and case do not matter. |
| Captions late or early by a frame | Times are seconds; round frames with `Math.round(t * fps)` the same way everywhere. |
| Music too loud | `music.gain: -3` (dB); or more `mix.duck`. Loudness of the whole stays -14 LUFS. |
| `verify` says silence | The composition did not play the soundtrack for that stretch, or add a `quiet` entry if it is meant. |
| Words fail after render | The video's audio is not the soundtrack (an old file, or a second audio track). |

## 12. Limits

- English is the only language tested; Kokoro has other voices, but captions and checks were not tried.
- Word times come from HyperFrames' local recogniser (Parakeet when installed, else Whisper); Parakeet
  rounds to 0.08 s, so a word can be up to one frame early on screen.
- A bed repeats its piece until the film ends, whatever the story does. For a music-led video use the
  user's licensed track (`music.file`).
