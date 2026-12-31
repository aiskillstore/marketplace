# Creator videos with sound

Vertical videos for Shorts, Reels and TikTok that give the viewer something on their own: a trick,
a story, a list. Each has a voice, captions that follow it, a music bed, effects and scene sound,
made with `scripts/sound.mjs` (`references/sound.md`). The voice sets the timing: write the lines,
run `sound.mjs voice`, then cut the picture to `cues.json`. Fill the `Copy:` block first; every
other line of the prompt refers to it.

## C1. A trick shown and heard

**Model:** Opus 5.5 · **Length:** 25-30 s · **Format:** 9:16, 1080×1920

```text
Make a 25-30 second vertical (1080x1920, 30 fps) video for Shorts, Reels and TikTok that teaches
[TRICK] so people hear it instead of being told.
Copy (spoken by af_heart at 1.1; captions show the same words):
  HOOK  "[a question about what they are about to hear, at most 6 words]"
  BAD   "[what is wrong with the plain version, one sentence]"
  FIX1  "[the first way to fix it, said before its demo]"
  NAME1 "[its name and what you just heard]"
  FIX2  "[the second way, said before its demo]"
  NAME2 "[its name and what you just heard]"
  TRY   "[one thing to try in your next video]"
Picture: the top half is a viewer with [3] bright flat illustrated scenes ([SCENE A], [SCENE B],
[SCENE C]), each with its own constant small motion; below it a dark [DIAGRAM, e.g. an editor
timeline] that shows the trick as it plays (a playhead crossing it, the shape of the trick drawn
over it). The bottom fifth holds only decoration that moves with the sound (a level meter).
Beats follow the voice: frame 0 shows scene A and HOOK; the plain version plays right after HOOK
with no voice; FIX1 is said, then its demo plays in silence under a "LISTEN" sticker, then NAME1;
the same for FIX2 and NAME2, with a different pair of scenes; TRY lands on the last demo.
Sound: each scene has its own sound you would recognise with your eyes shut ([SOUND A], [SOUND B],
[SOUND C]) as ambience that starts and stops where the trick says, not where the picture cuts;
bossa bed at soft, quiet during each demo; a rewind on each reset, a snap when something is
dragged into place.
Look: [BG HEX], [INK HEX], one accent [ACCENT HEX]; font [Fredoka 500/700]; captions from the
skill's caption component between the viewer and the diagram; [LOGO] 80 px in the top-left corner.
Build it in HyperFrames with sound.json and cues.json, render to MP4.
```

**Why it works:** the demos carry the lesson with the voice silent over them, and the diagram makes
the sound visible, so it also reads with the sound off. Scene sounds that are easy to tell apart
(water, an engine, the sea) make the moment the sound changes obvious.

## C2. A short true story

**Model:** Opus 5.5 · **Length:** 20-30 s · **Format:** 9:16, 1080×1920

```text
Make a 20-30 second vertical (1080x1920, 30 fps) story for Shorts, Reels and TikTok: [STORY IN ONE
SENTENCE]. Every fact must be true; check each against two sources.
Copy (spoken by af_heart at 1.1, to "you"; captions show the same words):
  HOOK  "[the surprising end, as a question]"
  WHEN  "[when and where it happened]"
  WHAT  "[what happened]"
  TURN  "[the turn]"
  END   "[why it matters to you, one line]"
Picture: one flat illustrated scene per line ([SCENE 1] to [SCENE 5]) with a slow push-in; the
date or number in WHEN lands as a big label when it is said; a new scene on each line's first word.
Beats follow the voice: frame 0 shows scene 1 and HOOK; a 0.6 s gap before END with the music
stopped, then END lands and holds 2 s.
Sound: night bed at soft, full from TURN's second phrase, quiet in the gap before END; a whoosh
0.25 s before each scene change (so it never covers the line's first word), a hit on the date;
[AMBIENCE, e.g. room or wind] under the scene where it fits. A name the voice may say wrong goes
on screen as a label, not into the copy; end TURN on a phrase, not a one-syllable word.
Look: [BG HEX], [INK HEX], [ACCENT HEX]; label font [Fraunces 700], captions from the skill's
caption component; [LOGO] 80 px in the top-left corner.
Build it in HyperFrames with sound.json and cues.json, render to MP4.
```

**Why it works:** the question at frame 0 is answered only at the end, the gap before END lets the
point land, and one scene per line changes the picture every 2 to 4 seconds.

## C3. Ranked list, 3 to 1

**Model:** Opus 5.5 · **Length:** 20-30 s · **Format:** 9:16, 1080×1920

```text
Make a 20-30 second vertical (1080x1920, 30 fps) list video: "[3] [THINGS], ranked".
Copy (spoken by af_heart at 1.1; captions show the same words):
  HOOK   "[a question that names the list]"
  THREE  "[number three: its name, then one reason]"
  TWO    "[number two: its name, then one reason]"
  ONE    "[number one: its name, then one reason]"
  END    "[which one to try first, or a question for the comments]"
Picture: three slots stacked in the top two thirds, empty at frame 0 under HOOK (a "?" in each,
bright enough to pass the contrast check); on the first word of each item its number (3, 2, 1)
slams in and its icon or small illustration builds next to its name; number one gets the accent
colour and a bigger slot.
Beats follow the voice: frame 0 shows HOOK and the empty slots; END holds 2 s on all three.
Sound: funk bed at intro under HOOK, full from THREE (on the beat), a hit on each number, a riser
into ONE and a drop on its number, a ding on END.
Look: [BG HEX], [INK HEX], [ACCENT HEX]; font [Inter 800/500]; captions from the skill's caption
component above the bottom fifth; [LOGO] 80 px in the top-left corner.
Only true reasons; exactly [3] items. Build it in HyperFrames with sound.json and cues.json,
render to MP4.
```

**Why it works:** the empty slots promise a payoff from frame 0, the countdown gives each item its
own beat, and the riser into number one makes the last item feel like the reveal.
