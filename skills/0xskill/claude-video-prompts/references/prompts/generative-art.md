# Generative art

Pattern, particles and loops made from code. Video renders seek frame by frame, so anything
"random" must come from a seeded generator, and anything that evolves must be computed from the
time t, not built up step by step. Every prompt here says so explicitly; keep that sentence.

## G1. Seeded particle field

**Model:** Fable 5.2 recommended (Opus 5.5 works) · **Length:** 10 s · **Format:** 16:9, 1920×1080

```text
Make a 10-second 1920x1080 generative video: [N, e.g. 1,200] particles drifting through a smooth
flow field on a <canvas>, drawn in a palette of [HEX 1], [HEX 2], [HEX 3] on [BG HEX].
Rules: seed every random value with a fixed seed ([SEED]) using a small PRNG such as mulberry32;
compute each particle's position as a pure function of its seed and the time t (for example
sums of sines), and redraw the whole canvas from t in a GSAP onUpdate driven by a tweened
progress value. No Math.random, no requestAnimationFrame, no accumulating state between frames.
Particles are 2-4px dots with a short trail drawn as 6 earlier positions at falling opacity.
At 6-10s the title "[TITLE]" fades in centred in white, Inter 800. HyperFrames, render to MP4.
```

**Why it works:** the "pure function of t" rule is what makes canvas art render identically in a
seek-based renderer.

## G2. Seamless geometric loop

**Model:** Opus 5.5 · **Length:** 8 s · **Format:** 1:1, 1080×1080

```text
Make an 8-second square (1080x1080) seamless loop: a 9x9 grid of [SHAPE, e.g. rounded squares]
in [HEX 1] on [BG HEX]. A wave travels out from the centre: each tile rotates 90 degrees and
scales 1 to 0.5 and back, with its delay proportional to its distance from the centre
(gsap stagger from "center", grid [9,9]). Two full waves in 8 s; the last frame must match the
first frame exactly so the video loops. Tiles nearer the wave front take [HEX 2]. No text, no
randomness. HyperFrames composition, rendered to MP4.
```

**Why it works:** stagger from the centre gives organic motion from a single tween; asking for
first frame = last frame makes it loop on social players.

## G3. Generative poster

**Model:** Opus 5.5 · **Length:** 10 s · **Format:** 9:16, 1080×1920

```text
Make a 10-second vertical (1080x1920) animated poster for [EVENT/RELEASE]. Background: [N, e.g. 14]
overlapping circles and arcs in [HEX 1], [HEX 2], [HEX 3] on [BG HEX], with positions and sizes from
a seeded PRNG (seed [SEED]); they drift slowly (each moves less than 60px over the 10 s, linear,
no loops) in the top 55% of the frame. Frame 0 already shows the composition. The lower part is a
solid [BG HEX] band so the text never sits on the shapes. 0.5-2.5s: the title "[TITLE]" in two
lines, Archivo Black, very large, on the band, reveals with a clip-path wipe from the left; 2.8s: "[DATE] · [PLACE]"
fades in under it. Hold to 10s. No Math.random. HyperFrames, MP4.
```

**Why it works:** slow drift keeps the poster alive without stealing attention from the title,
and the band keeps the title readable (over the shapes it failed the contrast check).

## G4. Sine-wave visualiser

**Model:** Opus 5.5 · **Length:** 10 s · **Format:** 1:1, 1080×1080

```text
Make a 10-second square (1080x1080) audio-style visualiser without audio: 48 vertical bars in a
row, centred, each 12px wide with rounded ends, in a gradient from [HEX 1] to [HEX 2] on [BG HEX].
Each bar's height is a pure function of time: a mix of three sine waves with different
frequencies and phases (deterministic, no randomness), between 8% and 70% of the frame height,
updated in a GSAP onUpdate from a tweened time value. A circular glow behind the bars pulses with
the average height. Text "[ARTIST] - [TRACK]" sits under the bars from 0s. HyperFrames, MP4.
```

**Why it works:** a visualiser without real audio still reads as music when the motion is
smooth and periodic; the sine mix keeps it deterministic. Add the real audio track later in your
editor.
