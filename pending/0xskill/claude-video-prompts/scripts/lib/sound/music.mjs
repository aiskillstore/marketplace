// The film's music: a piece of the book (../tunes.mjs) as a bed, or the user's own track. A bed plays its piece from the
// music's start to the film's end, or to the `land` that closes it (`closes`); section levels choose which parts are heard, and quiet stretches cut it dead.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { TUNES, chordAt, playTune } from "../tunes.mjs";
import { SR, bus, dbToGain, decode, hz, loudness, samples, writeWav } from "./audio.mjs";
import { ECHO, hall } from "./hall.mjs";
import { chord, midi, placeParts } from "./notation.mjs";

/** Who plays at a section level. "soft" is for speech: the tune, which lies in the voice's range, rests. */
const PLAYING = { off: [], intro: ["harmony"], soft: ["harmony", "bass", "drums"], full: ["harmony", "bass", "drums", "lead"] };
/** Under speech the parts that go on are this much quieter as well. */
const SOFT = dbToGain(-6);
/** How loud the user's own track is at a section level. */
const TRACK_GAIN = { off: 0, intro: 0.5, soft: 0.7, full: 1 };
/** The plan's times are rounded to the millisecond, the notes are not: a note this close before a cue is on it. */
const ROUNDED = 0.001;

const levelAt = (sections, t) => sections.reduce((level, s) => (s.at <= t + 1e-6 ? s.level : level), "off");
const cutsMusic = (quiet) => quiet.filter((q) => !q.keep.includes("music"));

/** Integrated loudness (LUFS) of channels. The pieces are not equally loud, so music is weighed before it is set at a level. */
export const lufsOf = (channels) => {
  const dir = mkdtempSync(join(tmpdir(), "sound-level-"));
  try {
    const file = join(dir, "level.wav");
    writeWav(file, channels);
    return loudness(file).lufs;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

/** Zero the bus inside quiet stretches, with 8 ms ramps so the cut does not click. */
export const silence = (channels, quiet) => {
  const ramp = Math.round(0.008 * SR);
  for (const q of quiet) {
    const a = Math.round(q.from * SR);
    const b = Math.round(q.to * SR);
    for (const ch of channels)
      for (let i = Math.max(0, a - ramp); i < Math.min(ch.length, b + ramp); i += 1) {
        const g = i < a ? (a - i) / ramp : i >= b ? (i - b) / ramp : 0;
        ch[i] *= g;
      }
  }
};

/** The notes of a bed that are heard, as [{ at, sound, gain, pan, role }]: those whose part plays at that second's level,
 *  until the piece closes. `soft` is how loud a "soft" stretch plays.
 *  The piece runs on under every level, so a part joins or leaves it where it is; a note that has begun rings out. */
export const bedNotes = ({ bed, beat, sections, closes = Infinity }, { length, quiet, soft = SOFT }) => {
  const notes = [];
  placeParts(playTune(bed, { from: beat.start, to: length, bpm: beat.bpm }), {
    seconds: length,
    add: (at, sound, gain, pan, { role }) => notes.push({ at, sound, gain, pan, role, level: levelAt(sections, at + ROUNDED) }),
  });
  const cuts = cutsMusic(quiet);
  return notes
    .filter(({ at, role, level }) => at + ROUNDED < closes && PLAYING[level].includes(role) && !cuts.some((q) => at >= q.from - 0.02 && at + ROUNDED < q.to))
    .map(({ level, gain, ...note }) => ({ ...note, gain: level === "soft" ? gain * soft : gain }));
};

/** The chord (Hz, from middle C's octave up) the bed is on at a second, for a sound that belongs to the music;
 *  where the piece closes, the closing chord the book gives it. */
export const chordUnder = (music, second, length) => {
  if (!music?.bed || music.file) return undefined;
  const { bed, beat, closes } = music;
  if (second === closes) return TUNES[bed].close.notes.split(" ").map((note) => hz(midi(note)));
  return chord(chordAt(bed, { from: beat.start, to: length, bpm: beat.bpm })(second + ROUNDED)).map((note) => hz(note + 12));
};

/** The notes of a bed, each part with its share of the hall. */
const addBed = (out, notes, length) => {
  const room = bus(length);
  for (const { at, sound, gain, pan, role } of notes) {
    out.add(at, sound, gain, pan);
    room.add(at, sound, gain * ECHO[role], pan * 0.5);
  }
  const wet = [hall(room.l, 0), hall(room.r, 1.3)];
  for (let i = 0; i < out.length; i += 1) {
    out.l[i] += wet[0][i];
    out.r[i] += wet[1][i];
  }
};

/** The user's own track from the music's start, as loud as each section says. */
const addTrack = (out, { file, start = 0, sections }, projectDir) => {
  const [l, r] = decode(`${projectDir}/${file}`, 2);
  const first = Math.round(start * SR);
  for (let i = 0; i < l.length && first + i < out.length; i += 1) {
    const g = TRACK_GAIN[levelAt(sections, (first + i) / SR)];
    out.l[first + i] += l[i] * g;
    out.r[first + i] += r[i] * g;
  }
};

/** Render the plan's music (a bed by name, or the user's file) as stereo channels. */
export const renderMusic = (music, { length, quiet, projectDir, soft }) => {
  const out = bus(length);
  if (music.file) addTrack(out, music, projectDir);
  else addBed(out, bedNotes(music, { length, quiet, soft }), length);
  silence([out.l, out.r], cutsMusic(quiet));
  const tail = samples(0.12);
  for (let i = 0; i < tail; i += 1) {
    out.l[out.length - 1 - i] *= i / tail;
    out.r[out.length - 1 - i] *= i / tail;
  }
  return [out.l, out.r];
};
