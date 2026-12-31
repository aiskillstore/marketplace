// Captions in and out: read .srt, .vtt, .sbv or timestamped text, group timed words into sentences,
// write .srt. A segment is { start, end, text }, in seconds. Pure functions.
import { parseTime, srtTime } from "./timecode.mjs";

const STAMP = String.raw`(?:\d+:)?\d{1,3}:\d{2}(?:[.,]\d{1,3})?`;
const RANGE = new RegExp(String.raw`^\s*(${STAMP})\s*(?:-->|,)\s*(${STAMP})`);
const LINE = new RegExp(String.raw`^\s*[[(]?(${STAMP})[\])]?\s*(?:[-–:]\s*)?(.*)$`);
const ENTITIES = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&nbsp;": " ", "&#39;": "'", "&quot;": '"' };

const plain = (text) =>
  text
    .replace(/<[^>]*>|\{\\[^}]*\}/g, "")
    .replace(/&(?:amp|lt|gt|nbsp|quot|#39);/g, (entity) => ENTITIES[entity])
    .replace(/\s+/g, " ")
    .trim();

/** Cues of a file whose cues have a start and an end; counters, cue names and notes are left out. */
const readCues = (lines) => {
  const heads = lines.flatMap((line, i) => (RANGE.test(line) ? [i] : []));
  return heads.map((at, k) => {
    const [, from, to] = RANGE.exec(lines[at]);
    const body = lines.slice(at + 1, heads[k + 1] ?? lines.length);
    // The last line before the next cue is that cue's number or name when an empty line precedes it.
    const named = k + 1 < heads.length && body.length > 1 && body.at(-1).trim() && !body.at(-2).trim();
    const text = (named ? body.slice(0, -1) : body).join("\n").split(/\n(?:NOTE|STYLE|REGION)\b/)[0];
    return { start: parseTime(from), end: parseTime(to), text: plain(text) };
  });
};

/** Cues of text with one time per entry: each lasts until the next one, the last for five seconds. */
const readStamped = (lines) => {
  const entries = lines.reduce((out, line) => {
    const match = LINE.exec(line);
    if (match) return [...out, { start: parseTime(match[1]), text: match[2] }];
    const last = out.at(-1);
    return last ? [...out.slice(0, -1), { ...last, text: `${last.text} ${line}` }] : out;
  }, []);
  return entries.map((e, i) => ({ start: e.start, end: entries[i + 1]?.start ?? e.start + 5, text: plain(e.text) }));
};

/** Rolling auto-captions repeat the line before; keep only what each cue adds. */
const withoutRepeats = (cues) =>
  cues.reduce(
    ({ out, before }, cue) => {
      const added = before && cue.text.startsWith(before) ? cue.text.slice(before.length).trim() : cue.text;
      return { out: added && added !== out.at(-1)?.text ? [...out, { ...cue, text: added }] : out, before: cue.text };
    },
    { out: [], before: "" },
  ).out;

/** Any supported caption text → segments in time order. Throws when it holds no times. */
export const parseCaptions = (source) => {
  const lines = source.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").split("\n");
  const cues = lines.some((l) => RANGE.test(l)) ? withoutRepeats(readCues(lines)) : readStamped(lines);
  const segments = cues.filter((c) => c.text && c.end >= c.start).sort((a, b) => a.start - b.start);
  if (!segments.length) throw new Error("No timed lines in the caption file. It needs times: .srt, .vtt, .sbv, or text with a time in front of each line.");
  return segments;
};

const ENDS = /[.!?…。！？]["”')\]]?$/;
const SPACELESS = /[\u3040-\u30ff\u3400-\u9fff\uff00-\uffef]/;

/** Words side by side, with a space between them except inside Japanese and Chinese. */
export const joinWords = (words) => words.reduce((text, { w }) => (text && !(SPACELESS.test(text.at(-1)) && SPACELESS.test(w[0])) ? `${text} ${w}` : text + w), "");

/**
 * Timed words ({ w, start, end }) → segments: a new one after a sentence ends, after a pause of `pause`
 * seconds, or when the current one has lasted `longest` seconds.
 */
export const toSegments = (words, { pause = 0.9, longest = 12 } = {}) => {
  const groups = words.reduce((out, word) => {
    const last = out.at(-1);
    const previous = last?.at(-1);
    const starts = !last || ENDS.test(previous.w) || word.start - previous.end > pause || word.end - last[0].start > longest;
    if (starts) out.push([word]);
    else last.push(word);
    return out;
  }, []);
  return groups.map((g) => ({ start: g[0].start, end: g.at(-1).end, text: joinWords(g) }));
};

/** Segments → the text of an .srt file. */
export const toSrt = (segments) => `${segments.map((s, i) => `${i + 1}\n${srtTime(s.start)} --> ${srtTime(s.end)}\n${s.text}\n`).join("\n")}`;
