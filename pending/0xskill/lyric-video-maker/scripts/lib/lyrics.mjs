// Lyric sheets and timed lyrics: plain text, LRC, enhanced LRC, SRT.
const ONES = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ");
const TENS = "_ _ twenty thirty forty fifty sixty seventy eighty ninety".split(" ");
const spell = (n) => (n < 20 ? ONES[n] : n < 100 ? TENS[Math.floor(n / 10)] + (n % 10 ? ONES[n % 10] : "") : n < 1000 ? `${ONES[Math.floor(n / 100)]}hundred${n % 100 ? spell(n % 100) : ""}` : n < 10000 && n % 1000 >= 100 ? `${spell(Math.floor(n / 100))}${n % 100 ? spell(n % 100) : "hundred"}` : [...String(n)].map((d) => ONES[d]).join(""));
/** What the voice says for a written word: capitals and apostrophes only. */
const letters = (shown) => shown.normalize("NFKD").replace(/[’`´]/g, "'").replace(/&/g, "and").replace(/\d+/g, (d) => spell(Number(d))).toUpperCase().replace(/[^A-Z']/g, "").replace(/^'+|'+$/g, "");
const HEADING = /^(\[.*\]|\(.*\)|(verse|chorus|bridge|intro|outro|pre-?chorus|post-?chorus|hook|refrain|interlude|instrumental)\b[\s\d:x×]*)$/i;
const split = (text, line) => text.trim().split(/\s+/).filter(Boolean).map((w) => ({ w, line, letters: letters(w) })).filter((w) => w.letters);
/** Section names in brackets are not sung. One entry per word; `line` counts sung lines from 0. */
export const readSheet = (text) => text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !HEADING.test(l)).flatMap(split);

const clock = (h, m, s) => Number(h ?? 0) * 3600 + Number(m) * 60 + Number(String(s).replace(",", "."));
const weight = (w) => 1 + w.letters.length * 0.35; // longer words take longer
/** A line whose words have no times of their own: spread them by length. These times are a guess and are marked so. */
const spread = (words, start, end) => { const long = Math.min(end - start, words.reduce((s, w) => s + weight(w), 0) * 0.22); const all = words.reduce((s, w) => s + weight(w), 0); let at = start; return words.map((w) => { const d = (long * weight(w)) / all; at += d; return { ...w, start: at - d, end: at, guessed: true }; }); };
const fromLrc = (text, total) => {
  const rows = text.split(/\r?\n/).flatMap((row) => { const tags = [...row.matchAll(/\[(\d+):(\d+(?:[.:]\d+)?)\]/g)]; const rest = row.replace(/\[[^\]]*\]/g, "").trim(); return tags.map((t) => ({ at: clock(0, t[1], t[2].replace(":", ".")), rest })); }).sort((a, b) => a.at - b.at);
  let line = -1;
  return rows.flatMap(({ at, rest }, i) => {
    if (!rest || HEADING.test(rest)) return [];
    line += 1;
    const until = rows[i + 1]?.at ?? total;
    const timed = [...rest.matchAll(/<(\d+):(\d+(?:\.\d+)?)>\s*([^<]*)/g)].flatMap((m) => split(m[3], line).map((w, k) => ({ ...w, start: k ? null : clock(0, m[1], m[2]) }))).filter((w) => w.start !== null);
    if (timed.length) return timed.map((w, k) => ({ ...w, end: timed[k + 1]?.start ?? Math.min(until, w.start + 1) }));
    return spread(split(rest, line), at, until);
  });
};
const fromSrt = (text) => text.split(/\r?\n\s*\r?\n/).map((block) => ({ time: block.match(/(\d+):(\d+):(\d+[.,]\d+)\s*-->\s*(\d+):(\d+):(\d+[.,]\d+)/), rest: block.split(/\r?\n/).filter((l) => l.trim() && !/-->/.test(l) && !/^\d+$/.test(l.trim())).join(" ").replace(/<[^>]+>/g, "") })).filter((b) => b.time && b.rest.trim())
  .flatMap(({ time: t, rest }, line) => spread(split(rest, line), clock(t[1], t[2], t[3]), clock(t[4], t[5], t[6])));
/** Words with times from an .lrc or .srt file, or null when the file is a plain sheet. */
export const readTimed = (text, name, total) => (/\.srt$/i.test(name) || /\d+:\d+:\d+[.,]\d+\s*-->/.test(text) ? fromSrt(text) : /\.lrc$/i.test(name) || /^\s*\[\d+:\d+/m.test(text) ? fromLrc(text, total) : null);
