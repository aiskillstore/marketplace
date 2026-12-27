#!/usr/bin/env node
// Makes original music for a film from a small plan (music.json). Every sound is calculated here: no packages, no samples, no account.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const HELP = `Make original music for a film.

  node music.mjs --fit 4.5,8,13.5,20,24          the best speeds for scenes that start at these seconds
  node music.mjs music.json                      music.wav, next to the plan
  node music.mjs music.json --style piano --out music-piano.wav

Options
  --style NAME   synth, piano or soft. Replaces the style of the plan
  --out FILE     where to write (WAV)
  --json         print the result as JSON

The plan is explained in references/music.md.
Exit code: 0 done, 2 the plan has a mistake.`;

const RATE = 48000, TAU = Math.PI * 2;
export const STYLES = ["synth", "piano", "soft"], PARTS = ["drums", "bass", "pad", "run", "melody"];
const clamp = (n, a = 0, b = 1) => Math.min(b, Math.max(a, n)), round = (n) => Math.round(n * 100) / 100;

// ------------------------------------------------------------------ notes
const LETTERS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const KINDS = { "": [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11], 6: [0, 4, 7, 9], m6: [0, 3, 7, 9], add9: [0, 2, 4, 7], madd9: [0, 2, 3, 7], sus2: [0, 2, 7], sus4: [0, 5, 7], 5: [0, 7], dim: [0, 3, 6] };
const pitch = (letter, mark) => (LETTERS[letter] + (mark === "#" ? 1 : mark === "b" ? 11 : 0)) % 12;
/** "F#m7" or "D/F#" gives the bass and the notes, as numbers from 0 to 11. */
export function chord(name) {
  const m = String(name).match(/^([A-G])([#b]?)([a-z0-9]*)(?:\/([A-G])([#b]?))?$/);
  if (!m || !Object.hasOwn(KINDS, m[3])) throw new Error(`"${name}" is not a chord that this tool knows. Use for example C, Am, F#m7, Gmaj7, Dsus4, Cadd9 or D/F#.`);
  const root = pitch(m[1], m[2]);
  return { bass: m[4] ? pitch(m[4], m[5]) : root, notes: KINDS[m[3]].map((n) => (root + n) % 12) };
}
/** "F#5" gives 78. */
export function note(name) {
  const m = String(name).match(/^([A-G])([#b]?)([1-7])$/);
  if (!m) throw new Error(`"${name}" is not a note. Use for example C4, F#5 or Bb4.`);
  return LETTERS[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0) + (Number(m[3]) + 1) * 12;
}
const hz = (n) => 440 * 2 ** ((n - 69) / 12);
/** Puts the notes of a chord in the 12 keys above `low`. The next chord stays near, so the hand moves little. */
const near = (notes, low) => notes.map((n) => low + ((n - low) % 12 + 12) % 12).sort((a, b) => a - b);

// ------------------------------------------------------------------ the plan
/** The speeds that put these moments closest to a beat. `worst` is the largest distance, in seconds. */
export function fit(moments, from = 84, to = 140) {
  const all = [];
  for (let bpm = from; bpm <= to; bpm += 0.5) {
    const beat = 60 / bpm, off = moments.map((t) => Math.abs(t - Math.round(t / beat) * beat));
    all.push({ bpm, worst: Math.max(...off), mean: off.reduce((a, b) => a + b, 0) / off.length });
  }
  // Nobody sees a difference under 0.02 s. Then the more usual speed is better.
  return all.sort((a, b) => Math.max(0.02, a.worst) - Math.max(0.02, b.worst) || Math.abs(a.bpm - 112) - Math.abs(b.bpm - 112));
}

/** Checks the plan, and gives the exact seconds of each part. */
export function plan(p) {
  const wrong = [], warn = [], number = (v) => typeof v === "number" && Number.isFinite(v);
  if (!number(p.seconds) || p.seconds < 4 || p.seconds > 300) wrong.push(`"seconds" is the length of the film, from 4 to 300.`);
  if (!number(p.bpm) || p.bpm < 60 || p.bpm > 180) wrong.push(`"bpm" is the speed, from 60 to 180. Find it with --fit.`);
  if (!STYLES.includes(p.style)) wrong.push(`"style" is one of: ${STYLES.join(", ")}.`);
  if (!Array.isArray(p.sections) || !p.sections.length) wrong.push(`"sections" needs at least one part.`);
  if (wrong.length) throw new Error(wrong.join("\n"));
  const beat = 60 / p.bpm, snap = (t, what) => { const s = Math.round(t / beat) * beat; if (Math.abs(s - t) > 0.05) warn.push(`${what} is at ${t} s, but the nearest beat is at ${round(s)} s. Move the picture there, or use another bpm.`); return s; };
  if (p.sections[0].from !== 0) wrong.push("The first section starts at 0, so that the music starts with the first picture.");
  const end = snap(p.end?.at ?? p.seconds - 3, "The end");
  if (!(end > 0 && end <= p.seconds - 1)) wrong.push(`"end.at" is 1 s or more before the end of the film (${p.seconds} s), so that the last chord can ring.`);
  const sections = p.sections.map((s, i) => {
    const name = s.name ?? `section ${i + 1}`, play = s.play ?? PARTS, bad = play.filter((x) => !PARTS.includes(x));
    if (!number(s.from)) { wrong.push(`"${name}" needs "from", in seconds.`); return null; }
    if (bad.length) wrong.push(`"${name}" plays "${bad[0]}". Use: ${PARTS.join(", ")}.`);
    if (!s.chords?.length) { wrong.push(`"${name}" needs "chords", one for each bar.`); return null; }
    const energy = [s.energy ?? 0.6].flat();
    if (energy.length > 2 || energy.some((e) => !number(e) || e < 0 || e > 1)) wrong.push(`"energy" of "${name}" is a number from 0 to 1, or two numbers: [start, end].`);
    try { return { name, play, chords: s.chords.map((c) => ({ name: c, ...chord(c) })), energy: [energy[0], energy.at(-1)], start: snap(s.from, `"${name}"`), melody: tune(s.melody) }; } catch (e) { wrong.push(`"${name}": ${e.message}`); return null; }
  });
  if (wrong.length) throw new Error(wrong.join("\n"));
  sections.forEach((s, i) => {
    s.stop = sections[i + 1]?.start ?? end; s.beats = Math.round((s.stop - s.start) / beat);
    if (s.beats < 1) wrong.push(`"${s.name}" has no time. Each section starts after the one before it, and before the end (${round(end)} s).`);
    const long = s.melody.at(-1); if (long && long.at + long.beats > s.beats + 0.01) warn.push(`The melody of "${s.name}" needs ${long.at + long.beats} beats, but the section has ${s.beats}. The rest is cut.`);
    if (s.melody.length && !s.play.includes("melody")) warn.push(`"${s.name}" has a melody, but "melody" is not in "play".`);
    for (const m of s.melody) {
      const c = s.chords[Math.floor(m.at / 4) % s.chords.length], n = m.note % 12;
      if (m.beats >= 1 && !c.notes.includes(n) && c.notes.some((x) => [1, 11].includes((x - n + 12) % 12))) warn.push(`"${s.name}": the note ${m.name} at beat ${m.at + 1} is next to a note of ${c.name}, and it is long. This can sound wrong.`);
    }
  });
  const hits = (p.hits ?? []).map((h) => (number(h) ? { at: h } : h)).map((h) => {
    if (!number(h.at) || h.at < 0 || h.at >= p.seconds) { wrong.push(`Each hit has a second inside the film.`); return h; }
    return { at: snap(h.at, "A hit"), rise: clamp(h.rise ?? 0, 0, h.at) };
  });
  if (hits.length > 3) warn.push("More than 3 hits make all of them small.");
  let last; try { last = p.end?.chord ? { name: p.end.chord, ...chord(p.end.chord) } : sections[0].chords[0]; } catch (e) { wrong.push(`"end": ${e.message}`); }
  if (wrong.length) throw new Error(wrong.join("\n"));
  return { seconds: p.seconds, bpm: p.bpm, beat, style: p.style, sections, hits, end: { at: end, chord: last }, warn };
}
/** "F#5:1.5 E5:1.5 -:1" gives the notes with their beats. "-" is silence. */
function tune(text) {
  const out = []; let at = 0;
  for (const word of (text ?? "").split(/[\s|]+/).filter(Boolean)) {
    const [name, long = "1"] = word.split(":"), beats = Number(long);
    if (!(beats > 0)) throw new Error(`"${word}" in the melody needs a length in beats, for example F#5:2.`);
    if (name !== "-") out.push({ at, beats, name, note: note(name) });
    at += beats;
  }
  return out;
}

// ------------------------------------------------------------------ filters and tracks
let seed = 1;
const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1; // The same in each run.
/** A filter that can move while it plays. It gives the low, the middle or the high part. */
function filter(kind, freq, q = 0.7) {
  let a = 0, b = 0, a1 = 0, a2 = 0, a3 = 0; const k = 1 / q;
  const run = (x) => { const v3 = x - b, v1 = a1 * a + a2 * v3, v2 = b + a2 * a + a3 * v3; a = 2 * v1 - a; b = 2 * v2 - b; return kind === "low" ? v2 : kind === "band" ? k * v1 : x - k * v1 - v2; };
  run.set = (f) => { const g = Math.tan((Math.PI * clamp(f, 20, RATE * 0.42)) / RATE); a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2; };
  run.set(freq); return run;
}
/** Takes the hard edge out of a saw wave, so that high notes stay clean. */
const edge = (p, d) => { if (p < d) { const x = p / d; return x + x - x * x - 1; } if (p > 1 - d) { const x = (p - 1) / d; return x * x + x + x + 1; } return 0; };

/** How loud each part is (dB), how much goes to the room, and how much it goes down at each kick. */
const MIX = {
  synth: { kick: [-15, 0, 0], snare: [-21, 0.15, 0], hats: [-31, 0, 0], bass: [-17, 0, 0.55], pad: [-23, 0.3, 0.6], run: [-24, 0.25, 0.35], melody: [-20, 0.3, 0.15], ring: [-21, 0.4, 0], hits: [-19, 0.25, 0] },
  piano: { kick: [-20, 0.05, 0], snare: [-26, 0.2, 0], hats: [-35, 0, 0], bass: [-20, 0, 0.25], pad: [-26, 0.4, 0.15], run: [-20, 0.3, 0], melody: [-18, 0.35, 0], ring: [-19, 0.4, 0], hits: [-22, 0.3, 0] },
  soft: { kick: [-18, 0, 0], snare: [-25, 0.15, 0], hats: [-34, 0, 0], bass: [-18, 0, 0.35], pad: [-23, 0.35, 0.3], run: [-22, 0.3, 0.1], melody: [-20, 0.4, 0], ring: [-20, 0.4, 0], hits: [-23, 0.3, 0] },
};

/** Makes the music. It gives the left and the right side, with values from -1 to 1. */
export function compose(p) {
  seed = 11;
  const N = Math.round(p.seconds * RATE), beat = p.beat, step = beat / 4, tracks = {}, kicks = [];
  const track = (name) => (tracks[name] ??= [new Float32Array(N), new Float32Array(N)]);
  const sides = (pan) => [Math.cos(((pan + 1) * Math.PI) / 4) * 1.414, Math.sin(((pan + 1) * Math.PI) / 4) * 1.414];
  /** Adds one sound. `wave(t, i)` gives its value t seconds after the start. */
  const add = (name, at, seconds, gain, wave, pan = 0) => {
    const [l, r] = track(name), from = Math.round(at * RATE), long = Math.min(N - from, Math.round(seconds * RATE)), [gl, gr] = sides(pan);
    for (let i = 0; i < long; i++) { const v = wave(i / RATE, i) * gain * Math.min(1, (long - i) / 240); l[from + i] += v * gl; r[from + i] += v * gr; }
  };

  // ---- instruments
  /** Some saw waves, a little out of tune, through a filter that closes. */
  const saws = (name, at, n, seconds, vel, { count = 2, spread = 8, cut = 3000, to = 800, fall = 0.15, attack = 0.004, release = 0.06, sub = 0, q = 0.8, width = 0.7 } = {}) => {
    const f = hz(n);
    for (let k = 0; k < count; k++) {
      const x = count > 1 ? (k / (count - 1)) * 2 - 1 : 0, d = (f * 2 ** ((x * spread) / 1200)) / RATE, lp = filter("low", cut, q); let ph = Math.abs(noise());
      add(name, at, seconds + release * 5, (vel * 0.3) / Math.sqrt(count), (t, i) => {
        if (i % 16 === 0) lp.set(to + (cut - to) * Math.exp(-t / fall));
        ph += d; if (ph >= 1) ph -= 1;
        return (lp(2 * ph - 1 - edge(ph, d)) + sub * Math.sin(TAU * f * t)) * Math.min(1, t / attack) * (t > seconds ? Math.exp(-(t - seconds) / release) : 1);
      }, x * width);
    }
  };
  /** A piano: each tone is a sum of string tones that fade at different speeds. */
  const piano = (name, at, n, seconds, vel) => {
    const f = hz(n), stiff = 1.2e-4 * 2 ** ((n - 45) / 9), slow = 3.2 * 2 ** (-(n - 45) / 16), dark = (500 + 2600 * vel) * 2 ** ((n - 60) / 36), parts = [];
    for (let k = 1; k <= 18; k++) { const fk = k * f * Math.sqrt(1 + stiff * k * k); if (fk > 9000) break; parts.push([TAU * fk, (0.14 + Math.abs(Math.sin(Math.PI * k * 0.121))) / k ** 0.3 / (1 + (fk / dark) ** 2.2), slow / (1 + 0.26 * (k - 1)), noise() * 3]); }
    const knock = filter("band", 300, 0.7);
    for (const side of [-1, 1]) add(name, at, Math.min(seconds + 0.5, slow * 5), 0.2 * vel, (t) => {
      let s = 0; for (const [w, a, tau, ph] of parts) { if (t > tau * 7) continue; s += a * (0.7 * Math.exp(-t / (tau * 0.2)) + 0.3 * Math.exp(-t / tau)) * Math.sin(w * (1 + side * 0.0002) * t + ph); }
      return (s * Math.min(1, t / 0.002) + 0.35 * knock(noise()) * Math.exp(-t / 0.015)) * (t > seconds ? Math.exp(-(t - seconds) / 0.09) : 1);
    }, clamp((n - 64) / 50, -0.4, 0.4) + side * 0.35);
  };
  /** A warm electric piano. */
  const keys = (name, at, n, seconds, vel) => {
    const f = hz(n), bite = 0.4 + 1.4 * vel;
    for (const side of [-1, 1]) add(name, at, seconds + 0.4, 0.2 * vel, (t) => Math.min(1, t / 0.003) * Math.exp(-t / 1.3) * (t > seconds ? Math.exp(-(t - seconds) / 0.08) : 1) * (1 + side * 0.18 * Math.sin(TAU * 4.8 * t)) * Math.sin(TAU * f * (1 + side * 0.0004) * t + bite * (0.3 + 0.7 * Math.exp(-t / 0.3)) * Math.sin(TAU * f * t)), side * 0.5);
  };
  const deep = (at, n, seconds, vel) => { const f = hz(n); add("bass", at, seconds + 0.15, 0.4 * vel, (t) => Math.min(1, t / 0.006) * (t > seconds ? Math.exp(-(t - seconds) / 0.03) : 1) * Math.tanh(1.5 * (Math.sin(TAU * f * t) + 0.45 * Math.sin(TAU * 2 * f * t) * Math.exp(-t / 0.5) + 0.2 * Math.sin(TAU * 3 * f * t) * Math.exp(-t / 0.2)))); };
  const bell = (name, at, n, vel, long = 1) => { const f = hz(n); add(name, at, 3 * long, 0.22 * vel, (t) => Math.min(1, t / 0.0015) * (Math.sin(TAU * f * t) * Math.exp(-t / (0.8 * long)) + 0.3 * Math.sin(TAU * f * 2.004 * t) * Math.exp(-t / (0.4 * long)) + 0.1 * Math.sin(TAU * f * 5.41 * t) * Math.exp(-t / 0.06)), 0.2); };
  const kick = (at, vel) => { kicks.push([at, vel]); const to = p.style === "synth" ? 50 : 55; add("kick", at, 0.5, vel, (t) => Math.tanh(1.5 * Math.sin(TAU * (to * t + 3.5 * (1 - Math.exp(-t / 0.028)))) * Math.exp(-t / 0.14)) * Math.min(1, t / 0.0008) + (p.style === "synth" ? 0.12 : 0.03) * noise() * Math.exp(-t / 0.003)); };
  const snare = (at, vel) => { const a = filter("high", 1100), long = p.style === "synth" ? 0.12 : 0.07; add("snare", at, 0.5, vel, (t) => 0.55 * Math.sin(TAU * (185 * t + 1.4 * (1 - Math.exp(-t / 0.018)))) * Math.exp(-t / 0.07) + 0.5 * a(noise()) * Math.exp(-t / long)); };
  const hat = (at, vel, open = false) => { const a = filter("high", 7500), long = open ? 0.09 : 0.022; add("hats", at, long * 6, vel, (t) => a(noise()) * Math.min(1, t / 0.0008) * Math.exp(-t / long), 0.2); };
  const crash = (at, vel, long = 0.9) => { for (const pan of [-0.7, 0.7]) { const a = filter("high", 3200); add("hits", at, long * 4, vel * 0.3, (t) => a(noise()) * Math.min(1, t / 0.002) * Math.exp(-t / long), pan); } };
  const boom = (at, vel) => add("hits", at, 2, vel, (t) => Math.tanh(1.4 * Math.sin(TAU * (42 * t + 2.6 * (1 - Math.exp(-t / 0.05)))) * Math.exp(-t / 0.5)) * Math.min(1, t / 0.003));
  const riser = (at, seconds) => { for (const pan of [-0.7, 0.7]) { const a = filter("band", 400, 1.2); add("hits", at, seconds, 0.7, (t, i) => { const x = t / seconds; if (i % 32 === 0) a.set(400 * 18 ** x); return a(noise()) * x ** 2 * Math.min(1, (seconds - t) / 0.01); }, pan); } };

  // ---- each style plays the same parts with other instruments
  const play = {
    synth: {
      pad: (at, notes, seconds, e) => notes.forEach((n) => saws("pad", at, n, seconds - 0.03, 0.7, { count: 5, spread: 13, attack: 0.08, release: 0.1, cut: 400 + 5000 * e, to: 400 + 3800 * e, fall: seconds, width: 0.95 })),
      run: (at, n, i, e) => saws("run", at, n + (i % 8 === 3 || i % 8 === 6 ? 12 : 0), step * 0.7, i % 4 ? 0.6 : 0.9, { spread: 6, cut: 900 + 5500 * e, to: 300 + 800 * e, fall: 0.05 + 0.05 * e, q: 1.6, width: 0.4 }),
      bass: (at, n, seconds, e, i) => saws("bass", at, n + (i % 4 === 3 ? 12 : 0), seconds * 0.8, 0.9, { count: 1, sub: 0.7, cut: 400 + 1900 * e, to: 170, fall: 0.08, q: 1.2 }),
      melody: (at, n, seconds, e) => saws("melody", at, n, seconds, 0.6 + 0.4 * e, { count: 5, spread: 10, cut: 2600 + 4500 * e, to: 1100 + 1800 * e, fall: 0.2, release: 0.09 }),
      last: (at, notes, seconds) => notes.forEach((n) => saws("ring", at, n, seconds * 0.5, 0.8, { count: 5, spread: 13, cut: 5000, to: 700, fall: seconds * 0.3, release: seconds * 0.2, width: 0.95 })),
    },
    piano: {
      pad: (at, notes, seconds, e) => notes.forEach((n) => saws("pad", at, n, seconds - 0.05, 0.6, { count: 6, spread: 15, attack: 0.3, release: 0.2, cut: 900 + 1900 * e, to: 900 + 1900 * e, width: 0.9 })),
      run: (at, n, i, e) => i % 2 === 0 && piano("run", at, n, beat * 0.9, (i % 8 ? 0.4 : 0.6) + 0.3 * e),
      bass: (at, n, seconds, e, i) => i % 4 === 0 && piano("bass", at, n + 12, beat * 1.9, 0.6 + 0.2 * e),
      melody: (at, n, seconds, e) => piano("melody", at, n, seconds, 0.6 + 0.35 * e),
      last: (at, notes, seconds) => notes.forEach((n, i) => piano("ring", at + i * 0.03, n, seconds, 0.7)),
    },
    soft: {
      pad: (at, notes, seconds, e) => notes.forEach((n) => saws("pad", at, n, seconds - 0.05, 0.6, { count: 4, spread: 11, attack: 0.25, release: 0.25, cut: 500 + 1300 * e, to: 500 + 1300 * e, width: 0.9 })),
      run: (at, n, i, e) => [0, 3, 6, 8, 11, 14].includes(i % 16) && keys("run", at, n, beat * 0.8, 0.45 + 0.4 * e),
      bass: (at, n, seconds, e, i) => [0, 3, 6].includes(i % 8) && deep(at, n, seconds * (i % 8 === 0 ? 2.4 : 1), 0.8),
      melody: (at, n, seconds, e) => { bell("melody", at, n, 0.6 + 0.3 * e, 0.8); keys("melody", at, n, seconds, 0.5); },
      last: (at, notes, seconds) => notes.forEach((n, i) => keys("ring", at + i * 0.04, n, seconds, 0.7)),
    },
  }[p.style];

  const place = p.style === "synth" ? 55 : 53;
  for (const s of p.sections) {
    const has = (x) => s.play.includes(x), energy = (b) => s.energy[0] + (s.energy[1] - s.energy[0]) * (b / Math.max(1, s.beats));
    for (let b = 0; b < s.beats; b += 4) {
      const c = s.chords[(b / 4) % s.chords.length], at = s.start + b * beat, beats = Math.min(4, s.beats - b), middle = near(c.notes, place), high = near(c.notes, 64), low = 31 + ((c.bass - 31) % 12 + 12) % 12, order = [0, 1, 2, 3, 1, 2, 3, 2];
      if (has("pad")) play.pad(at, middle, beats * beat, energy(b + beats / 2));
      for (let i = 0; i < beats * 4; i++) {
        const t = at + i * step, e = energy(b + i / 4), n = order[i % 8];
        if (has("run")) play.run(t, high[n % high.length] + (n >= high.length ? 12 : 0), i, e);
        if (has("bass") && i % 2 === 0) play.bass(t, low, step * 2, e, i / 2);
        if (!has("drums")) continue;
        // More energy gives more drums, in the same order each time.
        const calm = p.style !== "synth";
        if (calm ? i % 16 === 0 || (i % 16 === 10 && e > 0.4) : i % 4 === 0) kick(t, 0.6 + 0.4 * e);
        if (e > 0.35 && i % 8 === 4) snare(t, 0.5 + 0.5 * e);
        if (e > 0.2 && (i % 4 === 2 || e > 0.6)) hat(t, i % 4 === 2 ? 0.8 : 0.35, !calm && i % 4 === 2);
      }
    }
    if (has("melody")) for (const m of s.melody) { const beats = Math.min(m.beats, s.beats - m.at); if (beats > 0) play.melody(s.start + m.at * beat, m.note, beats * beat - 0.02, energy(m.at)); }
  }
  for (const h of p.hits) { boom(h.at, p.style === "synth" ? 0.9 : 0.6); crash(h.at, p.style === "synth" ? 0.9 : 0.45); if (h.rise) riser(h.at - h.rise, h.rise); }
  const left = p.seconds - p.end.at;
  play.last(p.end.at, near(p.end.chord.notes, place).concat(near(p.end.chord.notes, 64)), left);
  // A soft layer keeps the end card warm until the last second.
  if (p.style !== "synth") near(p.end.chord.notes, place).forEach((n) => saws("ring", p.end.at, n, left * 0.55, 0.35, { count: 6, spread: 13, attack: 0.3, cut: 1500, to: 900, fall: left, release: left * 0.2, width: 0.9 }));
  if (p.style === "synth") saws("ring", p.end.at, 31 + ((p.end.chord.bass - 31) % 12 + 12) % 12, left * 0.4, 1.4, { count: 1, sub: 1, cut: 900, to: 150, fall: 0.4, release: left * 0.14 }); else piano("ring", p.end.at, 43 + ((p.end.chord.bass - 43) % 12 + 12) % 12, left, 0.7);
  if (p.sections.at(-1).play.includes("drums")) kick(p.end.at, 0.8);

  // ---- the mix
  const out = [new Float32Array(N), new Float32Array(N)], send = [new Float32Array(N), new Float32Array(N)], duck = new Float32Array(N);
  for (const [at, vel] of kicks) { const from = Math.round(at * RATE); for (let i = 0; i < 0.4 * RATE && from + i < N; i++) duck[from + i] = Math.max(duck[from + i], vel * Math.min(1, i / 200) * Math.exp(-Math.max(0, i / RATE - 0.03) / 0.09)); }
  for (const [name, both] of Object.entries(tracks)) {
    const [level, room, down] = MIX[p.style][name], g = 10 ** ((level - loudness(both)) / 20);
    if (!Number.isFinite(g)) continue;
    for (let k = 0; k < 2; k++) for (let i = 0; i < N; i++) { const v = both[k][i] * g * (1 - down * duck[i]); out[k][i] += v; send[k][i] += v * room; }
  }
  const tail = p.style === "synth" ? 0.8 : 0.84;
  for (let k = 0; k < 2; k++) {
    const wet = hall(send[k], k * 23, tail), hp = filter("high", 32);
    for (let i = 0; i < N; i++) out[k][i] = hp(out[k][i] + wet[i]) * Math.min(1, (N - i) / (0.5 * RATE));
  }
  const gain = 10 ** ((-16 - loudness(out)) / 20); let peak = 0;
  for (const side of out) for (let i = 0; i < N; i++) { side[i] = Math.tanh(side[i] * gain); peak = Math.max(peak, Math.abs(side[i])); }
  if (peak > 0.89) for (const side of out) for (let i = 0; i < N; i++) side[i] *= 0.89 / peak;
  return out;
}
/** How loud the parts that play are, in dB. Deep tones count less, as in the ear. Silence does not count. */
function loudness(both) {
  const size = Math.round(0.4 * RATE), blocks = [], hp = both.map(() => filter("high", 90, 0.6));
  for (let i = 0; i < both[0].length; i += size) { let e = 0; for (let j = i; j < Math.min(both[0].length, i + size); j++) for (let k = 0; k < 2; k++) e += hp[k](both[k][j]) ** 2; blocks.push(e / size); }
  const top = Math.max(...blocks), on = blocks.filter((e) => e > top * 0.02);
  return 10 * Math.log10(on.reduce((a, b) => a + b, 0) / on.length);
}
/** A room: eight echoes that go round, then four filters that make them soft. */
function hall(input, shift, back) {
  const N = input.length, out = new Float32Array(N);
  for (const size of [1214, 1293, 1390, 1476, 1548, 1623, 1695, 1760]) { const line = new Float32Array(size + shift); let i = 0, last = 0; for (let n = 0; n < N; n++) { const y = line[i]; last = y * 0.7 + last * 0.3; line[i] = input[n] + last * back; if (++i === line.length) i = 0; out[n] += y * 0.2; } }
  for (const size of [605, 480, 371, 245]) { const line = new Float32Array(size + shift); let i = 0; for (let n = 0; n < N; n++) { const y = line[i], x = out[n]; line[i] = x + y * 0.5; out[n] = y - x; if (++i === line.length) i = 0; } }
  return out;
}

/** The two sides as a WAV file. */
export function wav([l, r]) {
  const data = Buffer.alloc(44 + l.length * 4);
  data.write("RIFF", 0); data.writeUInt32LE(36 + l.length * 4, 4); data.write("WAVEfmt ", 8); data.writeUInt32LE(16, 16); data.writeUInt16LE(1, 20); data.writeUInt16LE(2, 22);
  data.writeUInt32LE(RATE, 24); data.writeUInt32LE(RATE * 4, 28); data.writeUInt16LE(4, 32); data.writeUInt16LE(16, 34); data.write("data", 36); data.writeUInt32LE(l.length * 4, 40);
  for (let i = 0; i < l.length; i++) { data.writeInt16LE(Math.round(l[i] * 32767), 44 + i * 4); data.writeInt16LE(Math.round(r[i] * 32767), 46 + i * 4); }
  return data;
}

function main(args) {
  if (!args.length || args.includes("--help") || args.includes("-h")) return console.log(HELP), 0;
  const given = {}; let input = null;
  for (let i = 0; i < args.length; i++) {
    if (["--out", "--style", "--fit"].includes(args[i])) given[args[i].slice(2)] = args[++i] ?? "";
    else if (args[i] === "--json") given.json = true;
    else if (args[i].startsWith("--")) return console.error(`There is no option ${args[i]}. Run with --help.`), 2;
    else input = resolve(args[i]);
  }
  if (given.fit !== undefined) {
    const moments = given.fit.split(",").map(Number);
    if (!given.fit || moments.some((t) => !(t >= 0))) return console.error("--fit needs seconds, for example --fit 4.5,8,13.5"), 2;
    const best = fit(moments).slice(0, 3).map(({ bpm, worst }) => ({ bpm, worst: Math.round(worst * 1000) / 1000 }));
    return console.log(given.json ? JSON.stringify(best, null, 2) : best.map((b) => `${b.bpm} bpm: each moment is ${b.worst} s or less from a beat`).join("\n")), 0;
  }
  if (!input) return console.error("Give the path of a plan, for example music.json."), 2;
  let p; try { p = JSON.parse(readFileSync(input, "utf8")); } catch (e) { return console.error(`Cannot read the plan ${input}: ${e.message}`), 2; }
  if (given.style !== undefined) p.style = given.style;
  const ready = plan(p), out = resolve(given.out ?? join(dirname(input), `${basename(input, ".json")}.wav`));
  if (!/\.wav$/i.test(out)) return console.error("--out needs a name that ends with .wav"), 2;
  mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, wav(compose(ready)));
  const parts = ready.sections.map((s) => ({ name: s.name, from: round(s.start), to: round(s.stop) }));
  console.log(given.json ? JSON.stringify({ file: out, seconds: ready.seconds, bpm: ready.bpm, style: ready.style, sections: parts, end: round(ready.end.at), consider: ready.warn }, null, 2)
    : `${out}\n${ready.seconds} s, ${ready.bpm} bpm, ${ready.style}\n${parts.map((s) => `- ${s.from} to ${s.to} s: ${s.name}`).join("\n")}\n- ${round(ready.end.at)} s: the last chord${ready.warn.length ? `\n\nCONSIDER (${ready.warn.length})\n${ready.warn.map((w) => `- ${w}`).join("\n")}` : ""}`);
  return 0;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) { try { process.exitCode = main(process.argv.slice(2)); } catch (e) { console.error(e.message); process.exitCode = 2; } }
