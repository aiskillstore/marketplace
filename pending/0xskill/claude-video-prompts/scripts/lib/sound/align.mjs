// Matching what a speech recogniser heard with the words of the script. Pure functions.

const SMALL = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };

const spelledNumber = (w) => {
  const small = SMALL.indexOf(w);
  if (small >= 0) return small;
  const [tens, unit] = w.split("-");
  if (!(tens in TENS)) return null;
  if (unit === undefined) return TENS[tens];
  const u = SMALL.indexOf(unit);
  return u > 0 && u < 10 ? TENS[tens] + u : null;
};

/** Lower case, no punctuation, spelled numbers as digits: "Twenty-eight," -> "28". */
export const normalizeWord = (word) => {
  // "4x3" is how a recogniser writes a ratio said "four by three" (shown "4:3"): drop the x like the colon.
  const lower = String(word).toLowerCase().replace(/[’']/g, "").replace(/(\d)x(?=\d)/g, "$1").replace(/[^a-z0-9-]/g, "").replace(/^-+|-+$/g, "");
  const n = spelledNumber(lower);
  return n === null ? lower.replace(/-/g, "") : String(n);
};

/** The words of a script line as shown in captions: "..." becomes "…", hand-set group marks "|" go. */
export const scriptTokens = (text) =>
  String(text)
    .replace(/\.\.\./g, "…")
    .split(/\s+/)
    .filter((t) => t && t !== "|");

/**
 * The units a script is matched in: single words, or a spoken phrase the line shows differently
 * (`show`: { "sixteen by nine": "16:9" }). A phrase matches either its spoken words or its shown form.
 */
export const lineUnits = (tokens, show = {}, names = []) => {
  const nameForms = names.map(normalizeWord);
  const phrases = Object.entries(show).map(([spoken, shown]) => ({ spoken, words: scriptTokens(spoken).map(normalizeWord), shown }));
  const units = [];
  for (let i = 0; i < tokens.length; ) {
    const phrase = phrases.find((p) => p.words.every((w, k) => i + k < tokens.length && normalizeWord(tokens[i + k]) === w));
    const length = phrase ? phrase.words.length : 1;
    const spoken = tokens.slice(i, i + length).map(normalizeWord).join("");
    const near = !phrase && nameForms.includes(spoken);
    units.push({ from: i, to: i + length, forms: phrase ? [spoken, normalizeWord(phrase.shown)] : [spoken], shown: phrase?.shown, ...(near ? { near } : {}) });
    i += length;
  }
  for (const p of phrases) if (!units.some((u) => u.shown === p.shown)) throw new Error(`"show": "${p.spoken}" is not said in "${tokens.join(" ")}"`);
  return units;
};

/** Levenshtein distance between two words. */
const editDistance = (a, b) => {
  const row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i += 1) {
    let diagonal = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const above = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, diagonal + (a[i - 1] === b[j - 1] ? 0 : 1));
      diagonal = above;
    }
  }
  return row[b.length];
};

/** A unit is heard as `word` when it is one of its forms, or, for a name, a close spelling of it. */
const hears = (unit, word) => unit.forms.includes(word) || Boolean(unit.near && unit.forms.some((f) => editDistance(f, word) <= Math.max(1, Math.round(f.length / 3))));

/** Longest common subsequence of script units and heard words, as matched index pairs. */
const matchPairs = (units, heard) => {
  const same = (i, j) => hears(units[i], heard[j]);
  const dp = Array.from({ length: units.length + 1 }, () => new Int32Array(heard.length + 1));
  for (let i = units.length - 1; i >= 0; i -= 1)
    for (let j = heard.length - 1; j >= 0; j -= 1) dp[i][j] = same(i, j) ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const pairs = [];
  for (let i = 0, j = 0; i < units.length && j < heard.length; ) {
    if (same(i, j)) {
      pairs.push([i, j, j]);
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) i += 1;
    else j += 1;
  }
  return pairs;
};

/** Regions between matches: unit indexes [i1, i2) against heard indexes [j1, j2). */
const gaps = (pairs, unitCount, heardCount) => {
  const out = [];
  let i = 0;
  let j = 0;
  for (const [pi, pj1, pj2] of [...pairs, [unitCount, heardCount, heardCount - 1]]) {
    if (pi > i || pj1 > j) out.push([i, pi, j, pj1]);
    i = pi + 1;
    j = pj2 + 1;
  }
  return out;
};

/** Matched units as [unit, firstHeard, lastHeard]: exact words, then words the recogniser split or joined. */
const matchUnits = (units, heard) => {
  const exact = matchPairs(units, heard);
  const joined = gaps(exact, units.length, heard.length).flatMap(([i1, i2, j1, j2]) => {
    const found = [];
    let j = j1;
    for (let i = i1; i < i2 && j < j2; i += 1) {
      for (let span = 1; span <= 4 && j + span <= j2; span += 1) {
        if (hears(units[i], heard.slice(j, j + span).join(""))) {
          found.push([i, j, j + span - 1]);
          j += span;
          break;
        }
      }
    }
    return found;
  });
  return [...exact, ...joined].sort((a, b) => a[0] - b[0]);
};

const round = (x) => Math.round(x * 1000) / 1000;

/** Spread [lo, hi] over items by their weights. */
const spread = (lo, hi, weights) => {
  const total = weights.reduce((s, w) => s + w, 0);
  let at = lo;
  return weights.map((w) => {
    const next = at + ((hi - lo) * w) / total;
    const span = [at, next];
    at = next;
    return span;
  });
};

const weight = (token) => normalizeWord(token).length + 1;

const MIN_WORD = 0.06;

/**
 * Give every word at least MIN_WORD seconds (a recogniser can return a word with no length): move its
 * start back into a pause or into the end of the word before when that one is long enough, or else
 * let it run a little longer.
 */
const widen = (words, line) =>
  words.reduce((out, w) => {
    if (w.end - w.start >= MIN_WORD) return [...out, w];
    const prev = out.at(-1);
    const start = round(Math.max(prev ? prev.start + MIN_WORD : line.start, w.end - MIN_WORD));
    if (start < w.start) {
      const before = prev && prev.end > start ? [...out.slice(0, -1), { ...prev, end: start }] : out;
      return [...before, { ...w, start }];
    }
    return [...out, { ...w, end: round(Math.min(Math.max(w.end, w.start + MIN_WORD), line.end)) }];
  }, []);

/** Words heard inside a placed line: their middle lies between its start (less 0.1 s) and its end (plus 0.05 s). */
export const wordsNear = (words, line) =>
  words.filter((w) => (w.start + w.end) / 2 >= line.start - 0.1 && (w.start + w.end) / 2 <= line.end + 0.05);

/** How many of a line's script words (or shown phrases) a hearing does not contain. */
export const missingWords = (line, heard) => {
  const units = lineUnits(scriptTokens(line.text), line.show, line.names);
  return units.length - matchUnits(units, heard.map((h) => normalizeWord(h.w))).length;
};

/** Of several hearings of one line, the one that fits it best: by default the one missing fewest words (the earlier on a tie). */
export const pickHeard = (line, hearings, misfit = missingWords) => hearings.reduce((best, heard) => (misfit(line, heard) < misfit(line, best) ? heard : best));

/**
 * Script words of one placed line, timed by the heard words. Matches exact words, words the
 * recogniser split or joined ("J-cut" heard as "J" "cut"), and phrases in `line.show` written in
 * either form; a region with as many heard words as units takes them in order; the rest is spread
 * over the time between its neighbours by length. Times stay inside the line.
 */
export const alignLine = (line, heard) => {
  const tokens = scriptTokens(line.text);
  const units = lineUnits(tokens, line.show, line.names);
  const pool = heard.filter((h) => h.end > line.start - 0.3 && h.start < line.end + 0.3);
  const b = pool.map((h) => normalizeWord(h.w));
  const unitTimes = Array.from({ length: units.length }, () => null);
  const matches = matchUnits(units, b);
  for (const [i, j1, j2] of matches) unitTimes[i] = [pool[j1].start, pool[j2].end];
  for (const [i1, i2, j1, j2] of gaps(matches, units.length, b.length)) {
    const open = Array.from({ length: i2 - i1 }, (_, k) => i1 + k).filter((i) => !unitTimes[i]);
    if (open.length && open.length === j2 - j1) open.forEach((i, k) => (unitTimes[i] = [pool[j1 + k].start, pool[j1 + k].end]));
  }
  for (let i = 0; i < units.length; i += 1) {
    if (unitTimes[i]) continue;
    let k = i;
    while (k < units.length && !unitTimes[k]) k += 1;
    const lo = i > 0 ? unitTimes[i - 1][1] : line.start;
    const hi = k < units.length ? unitTimes[k][0] : line.end;
    spread(lo, hi, units.slice(i, k).map((u) => tokens.slice(u.from, u.to).reduce((s, t) => s + weight(t), 0))).forEach((span, r) => (unitTimes[i + r] = span));
  }
  const timed = units.flatMap((u, i) =>
    spread(unitTimes[i][0], unitTimes[i][1], tokens.slice(u.from, u.to).map(weight)).map(([a, z], k) => {
      const start = Math.min(Math.max(a, line.start), line.end);
      return { w: tokens[u.from + k], start: round(start), end: round(Math.min(Math.max(z, start), line.end)) };
    }),
  );
  return widen(timed, line);
};

/**
 * Compare a transcript with the script's timed words (`units` from lineUnits when phrases are shown
 * differently; one unit per word otherwise). Returns the stretches that differ and, for every matched
 * unit, script start minus heard start (ends, when the recogniser did not measure the start).
 */
export const compareWords = (script, heard, units = script.map((w, i) => ({ from: i, to: i + 1, forms: [normalizeWord(w.w)] }))) => {
  const b = heard.map((w) => normalizeWord(w.w));
  const matches = matchUnits(units, b);
  const words = (from, to) => script.slice(from, to).map((w) => w.w).join(" ");
  const differences = gaps(matches, units.length, b.length)
    .map(([i1, i2, j1, j2]) => ({ script: i2 > i1 ? words(units[i1].from, units[i2 - 1].to) : "", heard: heard.slice(j1, j2).map((w) => w.w).join(" ") }))
    .filter((d) => d.script || d.heard);
  const offsets = matches.map(([i, j1, j2]) => {
    const first = script[units[i].from];
    const last = script[units[i].to - 1];
    // A recogniser that starts each word where the one before ended (Parakeet) has not measured
    // that start; when the script word starts later, compare the ends, which it did measure.
    const abuts = j1 > 0 && Math.abs(heard[j1].start - heard[j1 - 1].end) < 0.005;
    // A line's first word starts where its trimmed audio starts, which is exact; a recogniser places
    // an onset after a pause loosely, so hearing it anywhere inside the word counts as in time.
    const inside = units[i].first && heard[j1].start >= first.start && heard[j1].start <= last.end;
    const offset = inside ? 0 : abuts && first.start > heard[j1].start ? last.end - heard[j2].end : first.start - heard[j1].start;
    return { w: first.w, at: first.start, offset: round(offset) };
  });
  return { differences, offsets };
};
