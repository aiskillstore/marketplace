// Placing voice lines and resolving every time in sound.json (numbers, lines, words, the film's end).
import { normalizeWord } from "./align.mjs";
import { BEDS } from "./beds.mjs";

const round = (x) => Math.round(x * 1000) / 1000;

const findLine = (lines, id) => {
  const line = lines.find((l) => l.id === id);
  if (!line) throw new Error(`unknown line "${id}"`);
  return line;
};

/**
 * A time in seconds from: a number; { line, edge: "start"|"end", word, nth, offset, snap };
 * or { end: true, offset } counted from the film's end. `snap: "beat"|"bar"` moves the time to the
 * nearest beat or bar of the music (ctx.beat = { bpm, beatsPerBar, start }).
 */
export const resolveTime = (ref, ctx) => {
  let t;
  if (typeof ref === "number") t = ref;
  else if (ref && typeof ref === "object" && ref.end === true) t = ctx.length + (ref.offset ?? 0);
  else if (ref && typeof ref === "object" && typeof ref.line === "string") {
    const line = findLine(ctx.lines, ref.line);
    const edge = ref.edge ?? "start";
    if (ref.word !== undefined) {
      const target = normalizeWord(ref.word);
      const hits = (line.words ?? []).filter((w) => normalizeWord(w.w) === target);
      const hit = hits[(ref.nth ?? 1) - 1];
      if (!hit) throw new Error(`no word "${ref.word}" in line "${ref.line}"`);
      t = hit[edge];
    } else t = line[edge];
    t += ref.offset ?? 0;
  } else throw new Error(`cannot read the time ${JSON.stringify(ref)}`);
  return snapTime(t, ref && typeof ref === "object" ? ref.snap : undefined, ctx.beat);
};

/** Move a time to the nearest beat or bar of the music; without `snap` it stays. */
export const snapTime = (t, snap, beat) => {
  if (!snap) return round(t);
  if (!beat) throw new Error(`"snap": "${snap}" needs music with a beat`);
  const step = (60 / beat.bpm) * (snap === "bar" ? beat.beatsPerBar : 1);
  return round(beat.start + Math.round((t - beat.start) / step) * step);
};

/**
 * Start and end of every voice line, given each line's spoken length. A line has `at` (any time that
 * resolveTime reads, pointing only at lines before it) or a `gap` after the line before
 * (default `defaults.gap`); the first line without either starts at `defaults.first`.
 */
export const placeLines = (lines, durations, { gap = 0.15, first = 0.05 } = {}) => {
  const placed = [];
  for (const line of lines) {
    const length = durations[line.id];
    if (!(length > 0)) throw new Error(`line "${line.id}" has no audio`);
    const previous = placed.at(-1);
    const start =
      line.at !== undefined ? resolveTime(line.at, { lines: placed, length: Infinity }) : previous ? round(previous.end + (line.gap ?? gap)) : first;
    placed.push({ ...line, start, end: round(start + length) });
  }
  return placed;
};

const beatOf = (music, ctx) => {
  const bed = music && BEDS[music.bed];
  if (!bed && !(music && music.bpm)) return null;
  return { bpm: music.bpm ?? bed.bpm, beatsPerBar: bed?.beatsPerBar ?? 4, start: music.start === undefined ? 0 : resolveTime(music.start, ctx) };
};

const CLOSING = 4; // seconds before the music's end from which a last `land` closes it

/** The second a bed closes: its last `land`, if that is where the music ends (the film's end, or where a last "off"
 *  section begins). A `land` before that is an accent, and the bed plays on. */
const closeOf = (music, { beat, sections, effects, length }) => {
  if (music.file) return undefined;
  const last = Math.max(...effects.filter((e) => e.sound === "land" && e.at > beat.start).map((e) => e.at));
  const ends = sections.at(-1)?.level === "off" ? sections.at(-1).at : length;
  return last >= round(ends - CLOSING) ? last : undefined;
};

/** Every time in sound.json resolved against the placed, word-timed lines (ctx = { length, lines }). */
export const resolvePlan = (config, ctx) => {
  const beat = beatOf(config.music, ctx);
  const at = (ref) => resolveTime(ref, { ...ctx, beat });
  const effects = (config.effects ?? []).flatMap((e, index) => {
    const start = at(e.at);
    const count = e.count ?? 1;
    const until = e.until !== undefined ? at(e.until) : start;
    const step = count > 1 ? (until - start) / (count - 1) : 0;
    return Array.from({ length: count }, (_, k) => ({ ...e, at: snapTime(start + k * step, e.snap, beat), until: e.sound === "riser" ? until : undefined, seed: (e.seed ?? index * 97) + k, count: undefined, snap: undefined }));
  });
  const sections = (config.music?.sections ?? [{ at: 0, level: "full" }]).map((s) => ({ at: snapTime(at(s.at), s.snap, beat), level: s.level }));
  const music = config.music ? { ...config.music, beat, closes: closeOf(config.music, { beat, sections, effects, length: ctx.length }), sections } : null;
  const quiet = (config.quiet ?? []).map((q) => ({ from: at(q.from), to: at(q.to), keep: q.keep ?? [] }));
  const ambience = (config.ambience ?? []).map((a) => ({ ...a, from: at(a.from), to: at(a.to) }));
  return { length: ctx.length, effects: effects.map(dropUndefined), music: music && dropUndefined(music), quiet, ambience };
};

const dropUndefined = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
