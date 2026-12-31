// What a word looks like to a machine: the pixels that change when it is taken away, and how they stand out from what is around them.
const LINEAR = Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const middleOf = (list) => { const s = Float32Array.from(list).sort(); return s.length ? s[s.length >> 1] : 0; };
export const ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
const grow = (mask, w, h, r) => { const pass = (from, step, count, line, lines) => { const to = new Uint8Array(from.length); for (let j = 0; j < lines; j += 1) { let last = -1e6; for (let i = 0; i < count; i += 1) { const at = j * line + i * step; if (from[at]) last = i; if (i - last <= r) to[at] = 1; } last = 1e6; for (let i = count - 1; i >= 0; i -= 1) { const at = j * line + i * step; if (from[at]) last = i; if (last - i <= r) to[at] = 1; } } return to; }; return pass(pass(mask, 1, w, w, h), w, h, 1, w); };
const less = (mask, w, h, r) => grow(mask.map((v) => 1 - v), w, h, r).map((v) => 1 - v);
/** Where 64 bins fall best into two groups. */
const cutOf = (bins, total) => {
  let sum = 0; bins.forEach((n, i) => { sum += n * i; }); let [n0, s0, best, cut] = [0, 0, -1, 0];
  for (let i = 0; i < 63; i += 1) { n0 += bins[i]; s0 += bins[i] * i; const n1 = total - n0; if (!n0 || !n1) continue; const d = s0 / n0 - (sum - s0) / n1; const v = n0 * n1 * d * d; if (v > best) [best, cut] = [v, i]; }
  return cut;
};
/** The letters (middle brightness) and the band 3-10 pixels of a full-size picture around them. */
const against = (letters, light, w, h, px) => {
  const near = grow(letters, w, h, Math.max(1, Math.round(3 * px))), wide = grow(letters, w, h, Math.max(3, Math.round(10 * px))); const [inside, ring] = [[], []];
  for (let i = 0; i < letters.length; i += 1) { if (letters[i]) inside.push(light(i)); else if (wide[i] && !near[i]) ring.push(light(i)); }
  const [letter, ground] = [middleOf(inside), middleOf(ring)]; return { letter, ground, contrast: ratio(letter, ground) };
};
/** a: with the word, b: without; RGBA from the bottom row up. px: size against the finished film. box is a part of the picture, from the top left. */
export const compare = (a, b, w, h, px) => {
  const diff = new Float32Array(w * h), touched = new Uint8Array(w * h); const strong = [];
  for (let i = 0; i < diff.length; i += 1) for (let c = 0; c < 3; c += 1) { const [p, q] = [a[i * 4 + c], b[i * 4 + c]]; if (Math.abs(p - q) > 20) touched[i] = 1; diff[i] = Math.max(diff[i], Math.abs(LINEAR[p] - LINEAR[q])); }
  for (let i = 0; i < diff.length; i += 1) if (touched[i]) strong.push(diff[i]);
  if (strong.length < w * h * 0.0002) return { area: 0, box: null, contrast: 0, mask: null, field: null };
  // a word also lights its surroundings, but far more weakly than itself: in linear light the two fall into two groups
  strong.sort((x, y) => x - y); const top = strong[Math.floor(strong.length * 0.97)]; const bins = new Float64Array(64); for (const d of strong) bins[Math.min(63, Math.floor((d / top) * 63))] += 1; const least = (Math.min(cutOf(bins, strong.length) + 1, 36) / 63) * top;
  const mask = new Uint8Array(w * h); const [xs, ys] = [new Uint32Array(w), new Uint32Array(h)]; let area = 0;
  for (let i = 0; i < mask.length; i += 1) if (touched[i] && diff[i] >= least) { mask[i] = 1; area += 1; xs[i % w] += 1; ys[Math.floor(i / w)] += 1; }
  const edge = (list, share) => { let sum = 0; for (let i = 0; i < list.length; i += 1) { sum += list[i]; if (sum >= area * share) return i; } return list.length - 1; };
  const box = [edge(xs, 0.01) / w, 1 - (edge(ys, 0.99) + 1) / h, (edge(xs, 0.99) + 1) / w, 1 - edge(ys, 0.01) / h];
  const light = (i) => 0.2126 * LINEAR[a[i * 4]] + 0.7152 * LINEAR[a[i * 4 + 1]] + 0.0722 * LINEAR[a[i * 4 + 2]];
  const plain = against(mask, light, w, h, px);
  // a letter that comes with its own card (a flap, a flag, a label) is read against the card: in the word with its holes filled, the smaller of two groups of brightness, if it belongs to the word and is as thick as a stroke, not a thin edge
  const tall = (box[3] - box[1]) * h, field = less(grow(mask, w, h, Math.ceil(tall * 0.12)), w, h, Math.ceil(tall * 0.12)); const tones = new Float64Array(64); const bin = (i) => Math.min(63, Math.floor(Math.sqrt(light(i)) * 64)); let all = 0; for (let i = 0; i < field.length; i += 1) if (field[i]) { tones[bin(i)] += 1; all += 1; }
  const cut = cutOf(tones, all); let dark = 0; for (let i = 0; i <= cut; i += 1) dark += tones[i];
  const letters = new Uint8Array(w * h); let [count, own] = [0, 0]; for (let i = 0; i < field.length; i += 1) if (field[i] && bin(i) <= cut === dark <= all - dark) { letters[i] = 1; count += 1; if (touched[i]) own += 1; }
  const left = less(letters, w, h, Math.max(1, Math.round(tall * 0.03))).reduce((sum, v) => sum + v, 0);
  const card = count > all * 0.05 && own > count * 0.7 && left > count * 0.15 ? against(letters, light, w, h, px) : null;
  return { area: area / (w * h), box, mask, field, ...(card?.contrast > plain.contrast ? card : plain) };
};
/** The gentlest local curve light → pivot · (light / pivot) ^ power that brings letter and ground `goal` apart: rather the letter moves than the ground. Null if they are too alike to be pulled apart without damage. */
export const pullApart = (letter, ground, goal, most = 1.9) => {
  const [l, g] = [Math.max(0.003, letter), Math.max(0.003, ground)]; const bend = (v, p, n) => Math.min(1, p * (v / p) ** n); let best = null;
  for (let n = 1.05; n <= most; n += 0.05) for (let k = 0; k <= 1.001; k += 0.1) { const p = g * (l / g) ** k, under = bend(g, p, n); const cost = n - 1 + 1.5 * Math.abs(Math.log(under / g)); if (ratio(bend(l, p, n), under) >= goal && cost < (best?.cost ?? Infinity)) best = { cost, curve: [p, n] }; }
  return best?.curve ?? null;
};
/** The picture in grey, small: 90 pixels on the short side for movement, 40 × 40 for the composition. */
const small = (canvas, w, h) => { const c = new OffscreenCanvas(w, h).getContext("2d", { willReadFrequently: true }); c.imageSmoothingQuality = "high"; c.drawImage(canvas, 0, 0, w, h); const { data } = c.getImageData(0, 0, w, h); return Float32Array.from({ length: w * h }, (_, i) => 0.2126 * data[i * 4] + 0.7152 * data[i * 4 + 1] + 0.0722 * data[i * 4 + 2]); };
export const greys = (canvas) => { const k = 90 / Math.min(canvas.width, canvas.height); return small(canvas, Math.round(canvas.width * k), Math.round(canvas.height * k)); };
export const thumb = (canvas) => Array.from(small(canvas, 40, 40), Math.round);
export const apart = (a, b) => a.reduce((sum, v, i) => sum + Math.abs(v - b[i]), 0) / a.length;
