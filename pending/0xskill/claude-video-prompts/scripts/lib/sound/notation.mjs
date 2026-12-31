// Music written as notes, chords and beats: the voices and drums that play it, how it is read, and how it is placed in a film.
import { band, decay, hz, lowpass, mul, noise, normalize, scale, signal } from "./audio.mjs";
import { bass, bell, brush, clap, epiano, hat, kick, marimba, pad, pluck, shaker } from "./instruments.mjs";

const TAU = 2 * Math.PI;
const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const partials = (f, seconds, list) => signal(seconds, (t) => list.reduce((v, [ratio, amp, tau]) => v + amp * Math.sin(TAU * f * ratio * t) * Math.exp(-t / tau), 0) * Math.min(1, t * 1200) * Math.min(1, (seconds - t) * 30));

/** voice(frequency, seconds the note is held, seed) */
export const VOICES = {
  musicbox: ["a music box: tender, night, memory", (f, d, s) => { const x = partials(f, 2.2, [[1, 1, 0.42], [2.003, 0.34, 0.28], [3.01, 0.1, 0.17], [5.41, 0.13, 0.09], [8.9, 0.05, 0.055]]); mul(band(noise(0.012, s), 3000, 9000), decay(0.012, 0.0004, 0.004)).forEach((v, i) => { x[i] += v * 0.08; }); return x; }],
  celesta: ["a softer, rounder music box", (f) => partials(f, 1.8, [[1, 1, 0.55], [2, 0.12, 0.3], [4, 0.28, 0.12], [6.7, 0.05, 0.05]])],
  chime: ["tubular bells: feasts, midnight, wonder", (f) => partials(f, 3, [[0.5, 0.25, 1], [1, 0.8, 0.77], [1.19, 0.22, 0.59], [2, 0.55, 0.55], [2.74, 0.28, 0.38], [3.76, 0.16, 0.29]])],
  bell: ["small bright bells", (f) => scale(bell(f, 1.2), 0.8)],
  marimba: ["wooden bars: curious, light-footed", (f, d, s) => marimba(f, 0.7, s)],
  toypiano: ["a toy piano: playful, a bit clumsy", (f, d, s) => { const x = partials(f, 1.1, [[1, 1, 0.3], [2.01, 0.5, 0.2], [3.9, 0.3, 0.09], [6.2, 0.18, 0.05]]); mul(noise(0.01, s), decay(0.01, 0.0004, 0.002)).forEach((v, i) => { x[i] += v * 0.2; }); return x; }],
  pluck: ["a plucked string: walking, travelling", (f, d, s) => pluck(f, 0.8, s, 0.5)],
  epiano: ["an electric piano: evening, close", (f) => epiano(f, 1.4)],
  flute: ["a breathy flute; holds its notes", (f, d, s) => { const seconds = Math.max(0.18, d * 0.96); const air = band(noise(seconds, s), f, f * 3); return signal(seconds, (t, i) => (Math.sin(TAU * f * t + 0.25 * Math.sin(TAU * 5.2 * t) * Math.min(1, t * 2)) + 0.18 * Math.sin(TAU * 2 * f * t) + 0.10 * air[i]) * Math.min(1, t * 18, (seconds - t) * 14) * 0.7); }],
  strings: ["slow strings; hold chords", (f, d) => scale(lowpass(pad([f], Math.max(0.6, d + 0.3), 1500), 2400), 0.8)],
  tuba: ["a small tuba: heavy feet, comedy", (f, d) => { const seconds = Math.min(0.42, Math.max(0.16, d * 0.8)); return lowpass(signal(seconds, (t) => (Math.sin(TAU * f * t) + 0.6 * Math.sin(TAU * 2 * f * t) + 0.35 * Math.sin(TAU * 3 * f * t)) * Math.min(1, t * 60, (seconds - t) * 25)), 700); }],
  bass: ["a round plucked bass", (f, d) => bass(f, Math.min(1, Math.max(0.3, d)))],
};
export const DRUMS = {
  kick: ["a soft drum", () => kick(0.3)], brush: ["a brushed snare", (s) => brush(s)], clap: ["hands", (s) => clap(s)], hat: ["a small cymbal", (s) => hat(s)], shaker: ["a shaker", (s) => shaker(s)],
  sleighbells: ["sleigh bells", (s) => mul(signal(0.24, (t) => [6120, 7340, 8210, 9480, 10900].reduce((v, f, i) => v + Math.sin(TAU * f * t + i * s), 0) * 0.2), decay(0.24, 0.004, 0.06))],
  woodblock: ["a wood block, a clock", (s) => signal(0.09, (t) => Math.sin(TAU * (s % 2 ? 980 : 760) * t) * Math.exp(-t / 0.015))],
};

/** "F#4" → 66 (MIDI). */
export const midi = (name) => {
  const [, letter, sharp, octave] = /^([A-G])([#b]?)(-?\d)$/.exec(name) ?? [];
  if (!letter) throw new Error(`"${name}" is not a note; write notes like C5, F#4 or Bb3, "." for a rest and "-" to hold`);
  return NOTE[letter] + (sharp === "#" ? 1 : sharp === "b" ? -1 : 0) + (Number(octave) + 1) * 12;
};

const QUALITY = { "": [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11], sus: [0, 5, 7], dim: [0, 3, 6], 6: [0, 4, 7, 9], add9: [0, 4, 7, 14] };
/** "Am7" → MIDI notes from octave 3 up. */
export const chord = (name) => {
  const [, root, quality] = /^([A-G][#b]?)(.*)$/.exec(name) ?? [];
  if (!root || !QUALITY[quality]) throw new Error(`"${name}" is not a chord; write C, Am, G7, Fmaj7, Dsus, Bdim, C6 or Cadd9`);
  return QUALITY[quality].map((n) => midi(`${root}3`) + n);
};

/** "C5 . E5 - | G5" → [{ beat, beats, token }]; a bar is split evenly between its tokens. */
export const parseBars = (text, perBar = 4) => {
  const out = [];
  text.split("|").forEach((bar, b) => {
    const tokens = bar.trim().split(/\s+/).filter(Boolean);
    tokens.forEach((token, i) => {
      const beats = perBar / tokens.length;
      if (token === "-" && out.length > 0) out.at(-1).beats += beats;
      else out.push({ beat: b * perBar + i * beats, beats, token });
    });
  });
  return out.filter((n) => n.token !== ".");
};

/** One part of the music as [{ beat, beats, midi }]. */
export const partNotes = (part, perBar = 4) => {
  if (part.notes) return parseBars(part.notes, perBar).map((n) => ({ ...n, midi: midi(n.token) + 12 * (part.octave ?? 0) }));
  if (!part.chords) throw new Error(`a music part needs notes, chords or hits: ${JSON.stringify(part)}`);
  const bars = part.chords.split("|").length;
  const held = parseBars(part.chords, perBar);
  const at = (beat) => chord(held.findLast((c) => c.beat <= beat + 1e-6)?.token ?? held[0].token);
  if (!part.pattern) return held.flatMap((c) => chord(c.token).map((m) => ({ ...c, midi: m + 12 * (part.octave ?? 0) })));
  return Array.from({ length: bars }, (_, b) => parseBars(part.pattern, perBar).map((p) => ({ ...p, beat: p.beat + b * perBar }))).flat().map((p) => {
    const notes = at(p.beat);
    const k = Number(p.token);
    if (!Number.isInteger(k)) throw new Error(`pattern "${part.pattern}": use chord note numbers 0, 1, 2 ... and "." or "-"`);
    return { ...p, midi: notes[k % notes.length] + 12 * (Math.floor(k / notes.length) + (part.octave ?? 0)) };
  });
};

/** Hand every note and hit of music { bpm, beatsPerBar, parts } to add(second, sound, gain, pan, part). Notes that are held end by
 *  `seconds`; levelAt(second, voice) turns a voice up or down there. voiceOf(part) may give an instrument of the caller's for
 *  a part, (hz, seconds, n) => sound, or (n) => sound for a part of hits; without one the part plays the voice it names. */
export const placeParts = ({ bpm = 120, beatsPerBar: perBar = 4, parts = [] }, { seconds, add, levelAt = () => 1, voiceOf = () => undefined }) => {
  const beat = 60 / bpm;
  const cache = new Map();
  const make = (key, build) => cache.get(key) ?? cache.set(key, build()).get(key);
  for (const part of parts) {
    const start = part.from ?? 0;
    const own = voiceOf(part);
    const mine = own ? `${part.role}:` : "";
    if (part.hits) {
      if (!own && !DRUMS[part.voice]) throw new Error(`sound.mjs: unknown drum "${part.voice}" (${Object.keys(DRUMS).join(", ")})`);
      const bar = parseBars(part.hits, perBar);
      for (let b = 0; start + b * perBar * beat < (part.to ?? seconds); b += 1) {
        for (const [i, h] of bar.entries()) {
          const t = start + (b * perBar + h.beat) * beat;
          if (t < (part.to ?? seconds) - 0.05) add(t, make(`${mine}${part.voice}${i % 4}`, () => (own ? own(i + 1) : normalize(DRUMS[part.voice][1](i + 1)))), (part.gain ?? 0.1) * levelAt(t, part.voice) * (h.token === "X" ? 1.4 : 1), part.pan ?? 0.2, part);
        }
      }
      continue;
    }
    if (!own && !VOICES[part.voice]) throw new Error(`sound.mjs: unknown voice "${part.voice}" (${Object.keys(VOICES).join(", ")})`);
    partNotes(part, perBar).forEach((n, i) => {
      const t = start + n.beat * beat;
      if (t < Math.min(seconds, part.to ?? seconds) - 0.05) {
        const held = Math.min(n.beats * beat, seconds - t);
        add(t, make(`${mine}${part.voice}${n.midi}/${held.toFixed(3)}`, () => (own ?? VOICES[part.voice][1])(hz(n.midi), held, i + 1)), (part.gain ?? 0.18) * levelAt(t, part.voice), part.pan ?? (i % 2 ? 0.15 : -0.15), part);
      }
    });
  }
};
