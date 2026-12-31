// Lay known lyrics over a voice: letter probabilities from HuBERT, then the single best path that says exactly these words.
// Three listens decide together: the lifted voice alone, and with some of the band left in, because lifting also takes away held notes.
import { changes, later, settle } from "./onsets.mjs";

const RATE = 16000;
const STEP = 320; // the model gives one frame per 320 samples (20 ms)
const LATE = 0.03; // it writes a letter down about 30 ms after its sound begins
const LISTENS = [{ band: 0, own: false }, { band: 0.2, own: true }, { band: 0.5, own: false }]; // own: judge loudness and changes on this blend, not on the bare voice
const DOUBT = 0.12; // seconds between the listens from which a word is called doubtful
const CALL = /^(O+H*|A+H*|U+H*|H*E+Y+|M+H*|LA|NA|YEAH)$/; // a line of nothing but these can be any of the calls a singer throws in
const LETTERS = ["<pad>", "<s>", "</s>", "<unk>", "|", "E", "T", "A", "O", "N", "I", "H", "S", "R", "D", "L", "U", "M", "W", "C", "F", "G", "Y", "P", "B", "V", "K", "'", "X", "J", "Q", "Z"];

/** Log probabilities, one row per 20 ms. Long songs go through in windows whose edges are thrown away. */
export const letterOdds = async (ort, session, audio, { window = 20, margin = 2 } = {}) => {
  const size = LETTERS.length;
  const total = Math.floor(audio.length / STEP);
  const rows = new Float32Array(total * size);
  const hop = (window - 2 * margin) * RATE;
  for (let from = 0; from < audio.length; from += hop) {
    const lo = Math.max(0, from - margin * RATE);
    const hi = Math.min(audio.length, from + hop + margin * RATE);
    if (hi - lo < 800) break;
    const part = audio.slice(lo, hi);
    const mean = part.reduce((s, v) => s + v, 0) / part.length;
    const spread = Math.sqrt(part.reduce((s, v) => s + (v - mean) ** 2, 0) / part.length + 1e-7);
    const { logits } = await session.run({ input_values: new ort.Tensor("float32", part.map((v) => (v - mean) / spread), [1, part.length]) });
    const n = logits.dims[1];
    for (let k = 0; k < n; k += 1) {
      const frame = lo / STEP + k;
      if (frame < from / STEP || frame >= Math.min(total, (from + hop) / STEP)) continue;
      const row = logits.data.subarray(k * size, (k + 1) * size);
      const top = Math.max(...row);
      const log = Math.log(row.reduce((s, v) => s + Math.exp(v - top), 0)) + top;
      for (let c = 0; c < size; c += 1) rows[frame * size + c] = row[c] - log;
    }
  }
  return { rows, total, size };
};

/** How loud the voice is in every frame (0 silent, 1 singing), and how much it has just come up (0-1). */
export const listenLoud = (voice, total) => {
  const db = Float64Array.from({ length: total }, (_, t) => { let sum = 0; for (let i = t * STEP; i < Math.min(voice.length, (t + 1) * STEP); i += 1) sum += voice[i] ** 2; return 10 * Math.log10(sum / STEP + 1e-10); });
  const top = [...db].sort((a, b) => a - b)[Math.floor(total * 0.95)]; const loud = db.map((v) => Math.min(1, Math.max(0, (v - top + 36) / 14)));
  const mean = (a, b) => { let [sum, n] = [0, 0]; for (let t = Math.max(0, a); t < Math.min(total, b); t += 1) { sum += loud[t]; n += 1; } return n ? sum / n : 0; };
  return { loud, rise: Float64Array.from({ length: total }, (_, t) => Math.max(0, mean(t, t + 5) - mean(t - 9, t - 1))) };
};
/** Best path through: (gap) W O R D (gap) W O R D ... Between lines the voice may also sing something that is not on the sheet. */
export const layOver = ({ rows, total, size }, { loud, rise }, words, { stray = -2.2, pause = 0.2, mute = 3, hole = 0.3, line = 12, word = 3 } = {}) => {
  const states = [];
  const gap = (word) => states.push({ kind: "gap", word, open: word === 0 || word === words.length || words[word].line !== words[word - 1].line });
  words.forEach((w, i) => { gap(i); [...w.letters].forEach((c, k) => { if (k) states.push({ kind: "rest", word: i }); states.push({ kind: "letter", word: i, k, code: LETTERS.indexOf(c) }); }); });
  gap(words.length);
  const n = states.length;
  const at = (t, c) => rows[t * size + c];
  const best = Array.from({ length: total }, (_, t) => { let m = -1e9; for (let c = 4; c < size; c += 1) m = Math.max(m, at(t, c)); return m; });
  const odds = (t, s) => {
    const st = states[s];
    if (st.kind === "letter") return at(t, st.code) - mute * (1 - loud[t]); // nobody sings in silence
    if (st.kind === "rest") return at(t, 0) - hole * (1 - loud[t]); // nor is a word broken by one
    const silent = Math.max(at(t, 0), at(t, 4));
    return st.open ? Math.max(silent, best[t] + stray) : silent - pause; // inside a line one word follows the other
  };
  const far = (t, given) => (given === undefined ? 0 : 20 * Math.max(0, Math.abs((t * STEP) / RATE - given) - 0.5)); // a timed file says where the line is
  let prev = new Float64Array(n).fill(-Infinity);
  const from = Array.from({ length: total }, () => new Uint8Array(n));
  prev[0] = odds(0, 0); prev[1] = odds(0, 1);
  for (let t = 1; t < total; t += 1) {
    const next = new Float64Array(n).fill(-Infinity);
    for (let s = 0; s < n; s += 1) {
      let [m, b] = [prev[s], 0];
      if (s > 0 && prev[s - 1] > m) [m, b] = [prev[s - 1], 1];
      // a "rest" or a gap between two different sounds may be skipped
      if (s > 1 && states[s].kind === "letter" && states[s - 2].code !== states[s].code && prev[s - 2] > m) [m, b] = [prev[s - 2], 2];
      const st = states[s]; const enter = b && st.kind === "letter" && st.k === 0 ? (states[s - 1].open ? line * rise[t] - far(t, words[st.word].given) : word * rise[t]) : 0; // a line begins where the voice comes in
      next[s] = m + enter + odds(t, s);
      from[t][s] = b;
    }
    prev = next;
  }
  let s = prev[n - 1] >= prev[n - 2] ? n - 1 : n - 2;
  const path = new Int32Array(total);
  for (let t = total - 1; t >= 0; t -= 1) { path[t] = s; s -= from[t][s]; }
  return words.map((w, i) => {
    const frames = [];
    for (let t = 0; t < total; t += 1) if (states[path[t]].word === i && states[path[t]].kind !== "gap") frames.push(t);
    const own = frames.filter((t) => states[path[t]].kind === "letter");
    const sure = own.reduce((a, t) => a + at(t, states[path[t]].code), 0) / own.length;
    return { ...w, start: (own[0] * STEP) / RATE, mark: (own.at(-1) * STEP) / RATE, end: ((frames.at(-1) + 1) * STEP) / RATE, sure: Math.exp(sure) };
  });
};
const middle = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];
/** words: [{ w, line, letters }] in the order they are sung; voice and mix: 16 kHz samples. Adds start, end, and for doubtful words the other places heard. */
export const listen = async (ort, session, voice, mix, words) => {
  const bare = { audio: voice }; const views = [];
  for (const { band, own } of LISTENS) {
    const audio = band ? voice.map((v, i) => v * (1 - band) + (mix[i] ?? 0) * band) : voice; const odds = await letterOdds(ort, session, audio); const from = own ? { audio } : bare;
    from.loud ??= listenLoud(from.audio, odds.total); from.flux ??= changes(from.audio);
    views.push(settle(layOver(odds, from.loud, words).map((w) => ({ ...w, start: Math.max(0, w.start - LATE) })), from.flux));
  }
  const starts = words.map((_, i) => views.map((v) => v[i].start)); const start = starts.map(middle); const flux = changes(mix); const after = start.map((t, i) => later(flux, t, start[i + 1] ?? Infinity));
  const spoken = new Set(words.filter((w) => !CALL.test(w.letters)).map((w) => w.line));
  return words.map(({ w, line }, i) => { const others = [...new Set([...starts[i], ...(after[i] ? [after[i]] : [])].map((t) => Math.round(t * 100) / 100))].filter((t) => Math.abs(t - start[i]) > 0.05); const spread = Math.max(...starts[i]) - Math.min(...starts[i]); return { w, line, start: start[i], end: Math.min(Math.max(middle(views.map((v) => v[i].end)), start[i] + 0.08), start[i + 1] ?? Infinity), ...(spread > DOUBT || after[i] || !spoken.has(line) ? { doubt: others } : {}) }; });
};
