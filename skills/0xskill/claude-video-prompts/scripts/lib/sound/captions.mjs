// Caption groups: 2 to 5 words on screen at a time, following the voice. Pure functions.
import { lineUnits, normalizeWord, scriptTokens } from "./align.mjs";

/** Words a group should never end on: they belong with the word after them. */
const SMALL_WORDS = new Set(["a", "an", "the", "this", "that", "these", "on", "in", "at", "of", "to", "for", "and", "or", "but", "my", "your", "our", "its", "with", "from", "by", "as", "is", "so"]);
const MAX = 5;
const ENDS_CLAUSE = /[.,!?;:…—]$|\.\.\.$/;
const ENDS_SENTENCE = /[.!?…]$/;

const endsSmall = (group) => SMALL_WORDS.has(String(group.at(-1)?.w ?? "").toLowerCase());

/** Cut a clause longer than MAX into balanced chunks whose cut points avoid small words. */
const chunk = (clause) => {
  const count = Math.ceil(clause.length / MAX);
  const out = [];
  let rest = clause;
  for (let k = count; k > 1; k -= 1) {
    let cut = Math.floor(rest.length / k);
    while (cut > 2 && SMALL_WORDS.has(String(rest[cut - 1].w).toLowerCase()) && rest.length - cut + 1 <= MAX) cut -= 1;
    out.push(rest.slice(0, cut));
    rest = rest.slice(cut);
  }
  return [...out, rest];
};

/**
 * Group timed words for captions. `manual` is the line's text with "|" between hand-set groups.
 * Otherwise: split at punctuation, fold a one-word clause into the clause before (a one-word sentence
 * may stand alone when that would pass five words), cut long clauses into balanced parts, smaller part
 * first, and move a trailing small word ("the", "on", "this" …) to the next group.
 */
export const groupWords = (words, { manual } = {}) => {
  if (manual) {
    const parts = String(manual).split("|").map((p) => scriptTokens(p)).filter((p) => p.length);
    const flat = parts.flat();
    if (flat.length !== words.length || flat.some((t, i) => normalizeWord(t) !== normalizeWord(words[i].w)))
      throw new Error(`the caption text "${manual}" does not match the line's words`);
    let at = 0;
    return parts.map((p) => {
      const group = words.slice(at, at + p.length);
      at += p.length;
      return group;
    });
  }
  const clauses = [];
  let current = [];
  for (const word of words) {
    current.push(word);
    if (ENDS_CLAUSE.test(word.w)) {
      clauses.push(current);
      current = [];
    }
  }
  if (current.length) clauses.push(current);
  const merged = [];
  for (let i = 0; i < clauses.length; i += 1) {
    const clause = clauses[i];
    const prev = merged.at(-1);
    const short = clause.length === 1 || prev?.length === 1;
    const fits = prev && prev.length + clause.length <= MAX;
    const continues = prev && !ENDS_SENTENCE.test(prev.at(-1).w);
    if (prev && short && (fits || continues)) merged[merged.length - 1] = [...prev, ...clause];
    else merged.push(clause);
  }
  const groups = merged.flatMap((clause) => (clause.length > MAX ? chunk(clause) : [clause]));
  for (let i = 0; i < groups.length - 1; i += 1) {
    if (endsSmall(groups[i]) && groups[i].length > 1 && groups[i + 1].length < MAX) {
      groups[i + 1] = [groups[i].at(-1), ...groups[i + 1]];
      groups[i] = groups[i].slice(0, -1);
    }
  }
  return groups;
};

const round = (x) => Math.round(x * 1000) / 1000;

/**
 * The words captions show for a timed line: a phrase in `show` ("sixteen by nine" → "16:9") becomes
 * one word, marked from its first spoken word's start to its last one's end, keeping the trailing
 * punctuation.
 */
export const displayWords = ({ words, show }) =>
  lineUnits(
    words.map((w) => w.w),
    show,
  ).map((u) => {
    if (!u.shown) return words[u.from];
    const last = words[u.to - 1];
    return { w: `${u.shown}${(last.w.match(/[.,!?;:…]+$/) ?? [""])[0]}`, start: words[u.from].start, end: last.end };
  });

/**
 * Caption groups for the whole film, with on-screen times. A group appears `lead` seconds before its
 * first word (the first group from 0) and stays until the next group appears, or `hold` seconds after
 * its last word when the voice pauses.
 */
export const captionGroups = (lines, { length, lead = 0.03, hold = 0.4 }) => {
  const groups = lines.flatMap((line) => groupWords(displayWords(line), { manual: line.captions }).map((words) => ({ line: line.id, words })));
  const starts = groups.map((g, i) => (i === 0 ? 0 : round(Math.max(0, g.words[0].start - lead))));
  return groups.map((g, i) => ({
    line: g.line,
    start: starts[i],
    end: round(Math.min(i + 1 < groups.length ? starts[i + 1] : length, g.words.at(-1).end + hold, length)),
    words: g.words,
  }));
};
