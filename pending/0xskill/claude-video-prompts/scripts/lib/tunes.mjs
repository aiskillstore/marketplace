// The book of tunes: pieces of music written as notes and played by sound/notation.mjs. Each piece has its own metre, chords, groove
// and tune, because the same notes on another instrument are not a new piece. A piece repeats for as long as the film is;
// its parts say what they are (lead, harmony, bass, drums), so a scene can turn any of them up or down or leave them out,
// and `chords` is its one progression, so a sound that should belong to the music can ask which chord it is on.
// Notation: notes "C5 . E5 -" (a bar is split evenly between its steps; "." rests, "-" holds), chords "Dm7 | G7",
// pattern = which note of the chord (0 is the root), hits = "x" on a drum, fromBar = the bar at which a part joins.

/** One rhythm on three notes of the chord at once: a chord played short. */
const stabs = (voice, chords, rhythm, gain) =>
  [1, 2, 3].map((note, i) => ({ role: "harmony", voice, chords, pattern: rhythm.replaceAll("x", String(note)), octave: 1, gain, pan: (i - 1) * 0.25 }));

/** The last bars of a progression, for a part that joins late. */
const lastBars = (chords, bars) => chords.split(" | ").slice(-bars).join(" | ");

const WALTZ = "F | F | Gm | C7 | Gm | C7 | F | F | Bb | Bdim | F | D7 | Gm | C7 | F | F";
const SHUFFLE = "A7 | D7 | A7 | A7 | D7 | D7 | A7 E7 | A7";
const BOSSA = "Dmaj7 | Em7 A7 | Dmaj7 B7 | Em7 A7 | F#m7 B7 | Em7 A7 | Dmaj7";
const NIGHT = "Dm7 | G7 | Dm7 | G7 | Bbmaj7 | A7 | Dm7 | Dm7";
const LULLABY = "G | Cadd9 | G | D7 | Em | Cmaj7 | Am7 | D7 | G | G";
const FUNK = "Em7 | A7 | Em7 | A7 | Cmaj7 | B7 | Em7 | A7 | Em7";

export const TUNES = {
  waltz: {
    bpm: 138, beatsPerBar: 3, hall: 1.9, mood: "turning and graceful, a little funny: crafts, food, shops, small machines",
    chords: WALTZ,
    close: { voice: "epiano", notes: "F4 A4 C5 F5" },
    parts: [
      { role: "lead", voice: "flute", gain: 0.15, notes: "C5 F5 A5 | C6 - A5 | Bb5 - G5 | E5 - - | D5 G5 Bb5 | D6 - Bb5 | A5 - F5 | C5 - - | D6 - Bb5 | D6 - B5 | C6 - A5 | F#5 - A5 | G5 Bb5 D6 | C6 Bb5 G5 | F5 - - | F5 - ." },
      { role: "bass", voice: "bass", gain: 0.24, pan: 0, notes: "F2 . . | F2 . . | G2 . . | C2 . . | G2 . . | C3 . . | F2 . . | C2 . . | Bb2 . . | B2 . . | C3 . . | D3 . . | G2 . . | C2 . . | F2 . . | F2 . ." },
      ...stabs("epiano", WALTZ, ". x x", 0.055),
      { role: "harmony", voice: "strings", chords: lastBars(WALTZ, 8), octave: 1, gain: 0.035, fromBar: 8 },
      { role: "drums", voice: "brush", hits: ". x x", gain: 0.03 },
    ],
  },
  shuffle: {
    bpm: 92, hall: 1.3, mood: "easy and sly, swung in threes: jokes, mistakes found, myths, old machines, cats",
    chords: SHUFFLE,
    close: { voice: "epiano", notes: "A3 E4 G4 C#5" },
    parts: [
      { role: "lead", voice: "pluck", gain: 0.2, notes: ". . . . . . E5 . G5 A5 - - | C6 - A5 G5 . A5 - - . . . . | . . . . . . E5 . G5 A5 . C6 | D6 Eb6 D6 C6 . A5 - - . . . . | . . . . . . D6 . C6 A5 . G5 | F5 F#5 A5 C6 - - . . . . . . | E6 - D6 C6 . A5 G#5 - B5 D6 - - | C6 . A5 G5 . E5 A5 - - - . ." },
      { role: "bass", voice: "bass", gain: 0.24, pan: 0, notes: "A2 . A2 C#3 . C#3 E3 . E3 F#3 . E3 | D3 . D3 F#3 . F#3 A3 . A3 B3 . A3 | A2 . A2 C#3 . C#3 E3 . E3 F#3 . E3 | A2 . A2 C#3 . C#3 E3 . E3 G3 . E3 | D3 . D3 F#3 . F#3 A3 . A3 B3 . A3 | D3 . D3 F#3 . F#3 A3 . A3 F#3 . D3 | A2 . A2 C#3 . C#3 E2 . E2 G#2 . B2 | A2 . A2 C#3 . E3 A3 - - . . ." },
      ...stabs("epiano", SHUFFLE, ". . . x . . . . . x . .", 0.06),
      { role: "drums", voice: "hat", hits: "x . x x . x x . x x . x", gain: 0.03 },
      { role: "drums", voice: "kick", hits: "x . . . . . x . . . . .", gain: 0.13, pan: 0 },
      { role: "drums", voice: "brush", hits: ". . . x . . . . . x . .", gain: 0.07 },
    ],
  },
  bossa: {
    bpm: 124, beatsPerBar: 8, hall: 1.5, mood: "light and sunny, off the beat: friendly explainers, travel, everyday tools",
    chords: BOSSA,
    close: { voice: "epiano", notes: "D4 F#4 A4 C#5" },
    parts: [
      { role: "lead", voice: "flute", gain: 0.14, notes: "F#5 - - A5 - - F#5 - E5 - - F#5 - - - - | G5 - - B5 - - G5 - E5 - - C#5 - - - - | A5 - - F#5 - - A5 - D#5 - - F#5 - - A5 - | G5 - - - . . E5 G5 B5 - - A5 - - - - | C#6 - - A5 - - C#6 - B5 - - A5 - - F#5 - | G5 - - E5 - - G5 - A5 - - C#6 - - E6 - | D6 - - - - - - - - - - - . . . ." },
      ...stabs("epiano", BOSSA, "x . . x . . x . . . x . . x . .", 0.05),
      { role: "bass", voice: "bass", chords: BOSSA, pattern: "0 . . 2 2 . . 0 0 . . 2 2 . . 0", octave: -1, gain: 0.2, pan: 0 },
      { role: "drums", voice: "shaker", hits: "x x x x x x x x x x x x x x x x", gain: 0.028 },
      { role: "drums", voice: "woodblock", hits: "x . . x . . x . . . x . . x . .", gain: 0.045 },
    ],
  },
  night: {
    bpm: 80, hall: 2.4, mood: "calm and sure, at half speed: premium products, money, late-night stories",
    chords: NIGHT,
    close: { voice: "epiano", notes: "D4 F4 A4 C5" },
    parts: [
      { role: "lead", voice: "flute", gain: 0.13, notes: "A5 - - - - - F5 G5 A5 - - - C6 - A5 - | B5 - - - - - - - . . G5 A5 B5 - D6 - | C6 - - - A5 - - - F5 - - G5 A5 - - - | G5 - - - - - - - . . . . . . . . | D6 - - - - - C6 Bb5 A5 - - - F5 - - - | E5 - - - G5 - - - C#6 - - - E6 - - - | D6 - - - - - - - - - - - A5 - - - | D5 - - - - - - - - - - - . . . ." },
      { role: "harmony", voice: "strings", chords: NIGHT, octave: 1, gain: 0.04 },
      ...stabs("epiano", NIGHT, "x . . . . . . x . . . . . . . .", 0.06),
      { role: "bass", voice: "bass", gain: 0.24, pan: 0, notes: "D2 . . . . . D2 F2 . . G2 . A2 . C3 . | G2 . . . . . G2 B2 . . D3 . F3 . D3 . | D2 . . . . . D2 F2 . . G2 . A2 . C3 . | G2 . . . . . G2 B2 . . D3 . F3 . D3 . | Bb2 . . . . . Bb2 D3 . . F3 . A3 . F3 . | A2 . . . . . A2 C#3 . . E3 . G3 . E3 C#3 | D2 . . . . . D2 F2 . . A2 . D3 - - - | D2 - - - - - - - . . . . . . . ." },
      { role: "drums", voice: "kick", hits: "x . . . . . . x . . x . . . . .", gain: 0.14, pan: 0 },
      { role: "drums", voice: "brush", hits: ". . . . . . . . x . . . . . . .", gain: 0.09 },
      { role: "drums", voice: "hat", hits: "x . x . x . x . x . x . x . x x", gain: 0.022 },
    ],
  },
  lullaby: {
    bpm: 168, beatsPerBar: 6, hall: 2.6, mood: "tender and small, rocking in six: children, bedtime, memories, goodbyes",
    chords: LULLABY,
    close: { voice: "musicbox", notes: "G4 B4 D5 G5" },
    parts: [
      { role: "lead", voice: "musicbox", gain: 0.2, notes: "B5 - A5 B5 - D6 | E6 - D6 G5 - - | B5 - A5 B5 - G5 | A5 - - F#5 - - | G5 - F#5 G5 - B5 | E6 - D6 C6 - B5 | A5 - B5 C6 - E6 | D6 - C6 A5 - F#5 | G5 - - - - B5 | G5 - - - - -" },
      { role: "harmony", voice: "strings", chords: LULLABY, octave: 1, gain: 0.045 },
      { role: "bass", voice: "bass", chords: LULLABY, pattern: "0 . . 2 . .", octave: -1, gain: 0.2, pan: 0 },
      { role: "harmony", voice: "flute", gain: 0.07, fromBar: 4, notes: "B4 - - - - - | G4 - - - - - | C5 - - - - - | A4 - - - - - | B4 - - - - - | B4 - - - - -" },
    ],
  },
  funk: {
    bpm: 104, hall: 1.1, mood: "busy and bright, in sixteenths: launches, builds, lists of things done",
    chords: FUNK,
    close: { voice: "epiano", notes: "E4 G4 B4 D5" },
    parts: [
      { role: "lead", voice: "pluck", gain: 0.19, notes: "E5 . G5 . A5 . . B5 - . . . . . . . | . . . . . . . . E6 . D6 . B5 . A5 . | E5 . G5 . A5 . . B5 - . D6 . E6 . . . | . . . . C#6 . . A5 - . . . . . . . | G5 . . E5 . . G5 . B5 . . G5 . . E6 . | D#6 . . B5 . . A5 . F#5 . . A5 . . B5 . | E5 . G5 . A5 . . B5 - . . . . . . . | . . . . . . . . E6 . D6 . B5 . G5 . | E5 - - - - - - - . . . . . . . ." },
      { role: "bass", voice: "bass", gain: 0.25, pan: 0, notes: "E2 . . E2 . G2 . A2 . . B2 . D3 . E3 . | A2 . . A2 . C#3 . E3 . . G3 . E3 . C#3 . | E2 . . E2 . G2 . A2 . . B2 . D3 . E3 . | A2 . . A2 . C#3 . E3 . . G3 . E3 . C#3 . | C3 . . C3 . E3 . G3 . . B3 . G3 . E3 . | B2 . . B2 . D#3 . F#3 . . A3 . F#3 . D#3 B2 | E2 . . E2 . G2 . A2 . . B2 . D3 . E3 . | A2 . . A2 . C#3 . E3 . . G3 . E3 . C#3 . | E2 - - - - - - - . . . . . . . ." },
      ...stabs("epiano", FUNK, ". . x . . . . x . . x . . . . .", 0.055),
      { role: "drums", voice: "kick", hits: "x . . x . . . . x . x . . . . .", gain: 0.15, pan: 0 },
      { role: "drums", voice: "clap", hits: ". . . . x . . . . . . . x . . .", gain: 0.07 },
      { role: "drums", voice: "hat", hits: "x x x x x x x x x x x x x x x x", gain: 0.018 },
    ],
  },
};

const ROLL = 0.07; // seconds between the notes of the closing chord

/** "waltz (turning and graceful ...)": the names to choose from, with what each is for. */
export const tuneList = () => Object.entries(TUNES).map(([name, tune]) => `${name} (${tune.mood})`);

/** How many bars one round of a tune has: its longest part. */
export const tuneBars = (tune) => Math.max(...tune.parts.filter((part) => !part.hits).map((part) => (part.fromBar ?? 0) + (part.notes ?? part.chords).split("|").length));

/** The closing chord of a tune, rolled upward from the second `at`. */
export const closing = ({ close }, at) =>
  close.notes.split(" ").map((note, i) => ({ role: "close", voice: close.voice, notes: note, gain: 0.16, pan: (i - 1.5) * 0.2, from: at + i * ROLL }));

const ROLES = ["lead", "harmony", "bass", "drums"];

/** A tune of the book by its name, or a film's own piece written in the same shape. */
const known = (tune) => {
  if (typeof tune === "string") {
    if (!TUNES[tune]) throw new Error(`there is no tune "${tune}"; choose the one that fits the film: ${tuneList().join("; ")}`);
    return TUNES[tune];
  }
  const whole = tune?.bpm > 0 && typeof tune.chords === "string" && tune.close?.voice && tune.close?.notes && tune.parts?.length > 0;
  if (!whole) throw new Error('a piece of your own needs bpm, chords, close and parts: { bpm: 96, chords: "Dm | G7", close: { voice: "epiano", notes: "D4 F4 A4" }, parts: [...] }');
  const bare = tune.parts.filter((part) => !ROLES.includes(part.role));
  if (bare.length > 0) throw new Error(`every part of a piece needs a role (${ROLES.join(", ")}): ${JSON.stringify(bare[0])}`);
  return tune;
};

/** Where the closing chord lands: the half bar at or after `last`; `to` when there is none before the end. */
const closeAt = (tune, { from, to, last, bpm }) => {
  if (last === undefined) return to;
  const half = ((tune.beatsPerBar ?? 4) * 60) / bpm / 2;
  return Math.min(to, from + Math.ceil((last - from) / half - 1e-6) * half);
};

/** A tune's parts repeated from `from` to `to`, beginning with its first bar. */
const rounds = (tune, parts, bpm, from, to) => {
  const beats = tune.beatsPerBar ?? 4;
  const round = (tuneBars(tune) * beats * 60) / bpm;
  const starts = Array.from({ length: Math.ceil((to - from) / round - 1e-6) }, (_, i) => [from + i * round, Math.min(to, from + (i + 1) * round)]);
  return parts.flatMap((part) => {
    if (part.hits) return [{ ...part, from, to }]; // drums are one bar; the player loops them
    const { fromBar: joins = 0, ...written } = part;
    return starts.map(([start, end]) => ({ ...written, from: start + (joins * beats * 60) / bpm, to: end })).filter((placed) => placed.from < placed.to);
  });
};

/** A tune as music for sound/notation.mjs, from `from` to `to`. With `last`, its closing chord lands on the half bar after that moment
 *  and the tune begins again from its first bar there, so the chord meets the harmony it belongs to.
 *  `only` keeps some of its parts: ["lead"], ["bass", "drums"] ... for a stretch where the music is thin.
 *  `bpm` is for a film whose cuts need whole frames in a beat; else a tune keeps the tempo it was written in. */
export const playTune = (name, { from = 0, to, last, only = ROLES, bpm } = {}) => {
  const tune = known(name);
  bpm ??= tune.bpm;
  if (!(to > from)) throw new Error("playTune: say until which second the tune plays (to), later than where it starts");
  const strange = only.filter((role) => !ROLES.includes(role));
  if (strange.length > 0) throw new Error(`playTune: only takes ${ROLES.join(", ")}, not ${strange.join(", ")}`);
  const parts = tune.parts.filter((part) => only.includes(part.role));
  const music = { bpm, beatsPerBar: tune.beatsPerBar ?? 4, hall: tune.hall };
  const close = closeAt(tune, { from, to, last, bpm });
  if (!(close < to)) return { ...music, parts: rounds(tune, parts, bpm, from, to) };
  return { ...music, parts: [...(close > from ? rounds(tune, parts, bpm, from, close) : []), ...rounds(tune, parts, bpm, close, to), ...closing(tune, close)] };
};

/** Which chord a tune played with the same options is on at a second: chordAt("night", { to: 30 })(13) is "Bbmaj7". */
export const chordAt = (name, { from = 0, to, last, bpm } = {}) => {
  const tune = known(name);
  bpm ??= tune.bpm;
  const bar = ((tune.beatsPerBar ?? 4) * 60) / bpm;
  const bars = tune.chords.split("|").map((written) => written.trim().split(/\s+/));
  const close = closeAt(tune, { from, to, last, bpm });
  return (seconds) => {
    const inBars = (seconds - (close < to && seconds >= close - 1e-6 ? close : from)) / bar + 1e-6;
    const names = bars[((Math.floor(inBars) % bars.length) + bars.length) % bars.length];
    return names[Math.floor((inBars - Math.floor(inBars)) * names.length)];
  };
};
