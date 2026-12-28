# Music for the film

Read this after the user accepts the first pictures. `<skill>` is the folder of the `launch-video` skill.

- [Ask first](#ask-first)
- [The user has music](#the-user-has-music)
- [Make music with code](#make-music-with-code)
- [The plan](#the-plan)
- [Write good music without ears](#write-good-music-without-ears)
- [Let the user listen](#let-the-user-listen)

## Ask first

The user chooses. Ask this one question, in the same message as the first pictures:

> Which music do you want? **1.** Your own file. Send me the path, and check that you may use it in public and in ads. **2.** I make original music with code. It is free, and it follows the scenes of your film.

If the user said "just do it", make music with code and say so. If the user wants no music, use none. Never take a song from the web.

## The user has music

1. Ask if they may use it in public and in ads, if they did not say it. A song from a streaming app is not allowed. X, YouTube and LinkedIn can mute the film or remove it.
2. Find the speed (bpm) of the track: ask, or read it on the page where the user got it. Then the length of one beat is 60 / bpm seconds.
3. Move the big cuts to a beat. The music starts with the first picture.
4. Is the track longer than the film? The film maker cuts it and fades the last 1.5 s. To use another part of the track, cut it first: `ffmpeg -ss 42 -i track.mp3 -t 28 music.wav`.

Give the file to the film maker with `--music`.

## Make music with code

`music.mjs` calculates every sound. It needs only Node.js: no account, no samples, no cost. You write a small plan, and it writes a WAV file.

1. **Find the speed.** Give the seconds where the scenes change:

   ```bash
   node <skill>/scripts/music.mjs --fit 4.5,8,13.5,20,24
   ```

   Take the first answer. If a moment is more than 0.05 s from a beat, move the scene to the beat. The picture is easier to move than the music.
2. **Write the plan.** Copy `<skill>/assets/music.json` to `launch-video/music.json`. It fits the sample film. Change it to fit your script.
3. **Make the music.** Repair each line under CONSIDER, or know why you keep it.

   ```bash
   node <skill>/scripts/music.mjs launch-video/music.json
   ```
4. **Put it in the film.**

   ```bash
   node <skill>/scripts/render.mjs launch-video/film/film.html --music launch-video/music.wav --out launch-video/launch.mp4
   ```

When a scene moves, change the plan and make the music again.

## The plan

```json
{
  "seconds": 28,
  "bpm": 120,
  "style": "synth",
  "sections": [
    { "name": "problem", "from": 0, "energy": 0.2, "chords": ["Em", "Em7"], "play": ["bass", "pad"] },
    { "name": "demo", "from": 4, "energy": [0.6, 0.9], "chords": ["G", "D", "Em", "C"], "play": ["drums", "bass", "pad", "run", "melody"], "melody": "B4:1.5 D5:1.5 G5:1 | F#5:3 -:1" }
  ],
  "hits": [{ "at": 14, "rise": 2 }],
  "end": { "at": 24, "chord": "G" }
}
```

| Field | What it does |
|---|---|
| `seconds` | The length of the film |
| `style` | `synth`: modern and strong. `piano`: warm and human. `soft`: calm, for a voice or a serious product |
| `sections` | One for each part of the film. `from` is its first second. It ends where the next one starts |
| `energy` | 0 to 1. More energy opens the sound and adds drums. `[0.4, 0.9]` grows during the section |
| `chords` | One chord for each bar of 4 beats. They repeat until the section ends |
| `play` | Who plays: `drums`, `bass`, `pad` (long chords), `run` (fast notes), `melody` |
| `melody` | Notes with their length in beats. `-` is silence. The sign `|` only helps you to read |
| `hits` | Big moments. `rise` is how many seconds of rising air come before |
| `end` | The last chord. It starts with the end card and rings until the film ends |

Chords: `C`, `Cm`, `C7`, `Cm7`, `Cmaj7`, `C6`, `Cm6`, `Cadd9`, `Cmadd9`, `Csus2`, `Csus4`, `C5`, `Cdim`, and another bass note with `D/F#`.

## Write good music without ears

You cannot hear the result. These rules keep it safe.

**Follow the film.**

| Part of the film | Energy | Who plays |
|---|---|---|
| The opening shows the result | 0.6 to 0.7 | All, without melody |
| The problem | 0.2 | Bass and pad. No drums |
| The product answers | 0.4, then up | The drums come back on this cut |
| The demo | 0.6 to 0.8 | All. The melody comes in here |
| The best result | 0.9 | One hit, with a rise of 1 to 2 s |
| The end card | - | The last chord |

**Use chords that people know.** Take one row and stay in it for the full film. A problem can use only the minor chord (the one with `m`).

| Feeling | Chords | Last chord |
|---|---|---|
| Sure and bright | `D` `A` `Bm` `G` | `D` |
| Strong, with some tension | `Bm` `G` `D` `A` | `D` |
| Warm | `Cmaj7` `Am7` `Fmaj7` `G` | `C` |
| Calm and open | `Fadd9` `C` `G` `Am7` | `C` |
| Serious | `Am` `F` `C` `G` | `Am` |

**Keep the melody small.**

- Start each bar on a note of its chord. Use 3 to 5 notes in a bar, from A4 to B5.
- Repeat a short idea, and change only its end.
- Use the melody in one or two sections. No melody while a voice speaks or while the viewer must read a lot.
- Not sure? Leave the melody out. `run` already gives movement.

**Leave space.**

- Change something in each section: take a part away, or add one. Music that stays the same feels long.
- One or two hits. If the music has a hit at a moment, do not add a boom or a riser of `film.js` there.
- The film must also work with no sound.
- Do not copy the melody of a known song. Do not promise the sound of a named artist.

## Let the user listen

Make two styles from the same plan. It takes some seconds, and choosing is easier than explaining:

```bash
node <skill>/scripts/music.mjs launch-video/music.json --style piano --out launch-video/music-piano.wav
```

Give the paths of the two files. Say this: "I cannot hear the music. Listen one time with headphones and one time on your phone. Which one do you want?" If the user is not there, use the style that fits the product, and write this in the hand over.

| The user says | Change |
|---|---|
| Too much, too nervous | Energy down by 0.2. Take `run` or `drums` out of one section |
| Boring | More difference between the sections. Add a rise before the best result |
| Too dark or too sad | Start on a chord without `m`, and end on it |
| Something sounds wrong | Take the melody out. If that repairs it, write it again with only notes of the chords |
| It hides the voice | `soft`, and no melody under the voice |
| None of this helps | Ask for a file. Some films need a real musician |
