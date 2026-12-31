// Where a new sound begins: the model often writes a held vowel down late, so a word that seems to start after a hole is moved back to the strongest change of sound inside that hole.
const HOP = 160, SIZE = 1024, BANDS = 36, RATE = 16000;
const edges = Array.from({ length: BANDS + 2 }, (_, i) => { const [lo, hi] = [110, 7000].map((f) => 2595 * Math.log10(1 + f / 700)); return (700 * (10 ** ((lo + ((hi - lo) * i) / (BANDS + 1)) / 2595) - 1) * SIZE) / RATE; });
const power = (audio, at) => { // straightforward DFT by recursion on halves
  const re = new Float64Array(SIZE), im = new Float64Array(SIZE); for (let i = 0; i < SIZE; i += 1) re[i] = (audio[at + i] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / SIZE));
  for (let i = 1, j = 0; i < SIZE; i += 1) { let bit = SIZE >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) [re[i], re[j]] = [re[j], re[i]]; }
  for (let len = 2; len <= SIZE; len <<= 1) for (let i = 0; i < SIZE; i += len) for (let k = 0; k < len / 2; k += 1) { const a = (-2 * Math.PI * k) / len, c = Math.cos(a), s = Math.sin(a); const [p, q] = [i + k, i + k + len / 2]; const [x, y] = [re[q] * c - im[q] * s, re[q] * s + im[q] * c]; re[q] = re[p] - x; im[q] = im[p] - y; re[p] += x; im[p] += y; }
  return Float64Array.from({ length: SIZE / 2 }, (_, k) => re[k] ** 2 + im[k] ** 2);
};
export const changes = (audio) => {
  const frames = Math.floor(audio.length / HOP); const rows = [];
  for (let f = 0; f < frames; f += 1) { const p = power(audio, f * HOP - SIZE / 2); rows.push(Float64Array.from({ length: BANDS }, (_, b) => { let s = 0; for (let k = Math.ceil(edges[b]); k <= edges[b + 2]; k += 1) s += p[k] * Math.max(0, k < edges[b + 1] ? (k - edges[b]) / (edges[b + 1] - edges[b]) : (edges[b + 2] - k) / (edges[b + 2] - edges[b + 1])); return s; })); }
  const loud = rows.map((r) => r.reduce((a, b) => a + b, 0)); const top = [...loud].sort((a, b) => a - b)[Math.floor(frames * 0.95)]; const floor = top * 1e-3 / BANDS;
  const logs = rows.map((r) => r.map((v) => Math.log(v + floor)));
  return Float64Array.from({ length: frames }, (_, f) => { if (f < 3 || f > frames - 4) return 0; let s = 0; for (let b = 0; b < BANDS; b += 1) s += Math.max(0, logs[f + 2][b] + logs[f + 3][b] - logs[f - 2][b] - logs[f - 3][b]) / 2; return s / BANDS; });
};
/** A word can be put too early, on a breath or on the end of the word before. Then it begins on hardly any change, and a much stronger one follows: the seconds of that one, or null. until: where the next word begins. */
export const later = (flux, start, until) => {
  const top = (a, b) => { let [best, at] = [0, 0]; for (let f = Math.ceil(a * 100); f <= b * 100; f += 1) if (flux[f] > best) [best, at] = [flux[f], f / 100]; return { best, at }; };
  const here = top(start - 0.05, start + 0.07).best, next = top(start + 0.15, Math.min(start + 0.6, until - 0.06));
  return here < 0.8 && next.best > 1.3 * Math.max(here, 0.05) && next.best > 0.7 ? next.at : null;
};
export const settle = (words, flux, { hole = 0.15, least = 0.35 } = {}) => {
  let last = -1; return words.map((w, i) => { const before = words[i - 1]; const fresh = !before || before.line !== w.line; const from = Math.max(last + 0.06, fresh ? w.start - 0.12 : before.mark + 0.04); const to = w.start + 0.03; last = w.start;
    if (to - from < hole) return w; let [best, at] = [0, -1]; for (let f = Math.ceil(from * 100); f <= to * 100; f += 1) if (flux[f] > best) [best, at] = [flux[f], f]; if (best < least) return w; last = at / 100; return { ...w, start: at / 100, moved: w.start - at / 100 }; });
};
