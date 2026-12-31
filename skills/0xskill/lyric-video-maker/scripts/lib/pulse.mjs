// The song's beat and loudness over time, so that pictures can move with the music.
const RATE = 11025, HOP = 128;
/** samples: mono at 11 025 Hz. Returns { beat (seconds), first (second of a beat), level (0-1 every 0.05 s) }. */
export const feel = (samples) => {
  const n = Math.floor(samples.length / HOP); const power = new Float64Array(n);
  let low = 0; const bass = new Float64Array(n);
  for (let f = 0; f < n; f += 1) { let [all, deep] = [0, 0]; for (let i = f * HOP; i < (f + 1) * HOP; i += 1) { low += 0.08 * (samples[i] - low); all += samples[i] ** 2; deep += low ** 2; } power[f] = Math.log(1e-6 + all / HOP); bass[f] = Math.log(1e-6 + deep / HOP); }
  const rise = Float64Array.from(power, (v, f) => (f < 2 ? 0 : Math.max(0, v - power[f - 2]) + 1.5 * Math.max(0, bass[f] - bass[f - 2])));
  const mean = rise.reduce((s, v) => s + v, 0) / n; const flat = rise.map((v) => v - mean);
  const step = HOP / RATE; let best = { score: -Infinity };
  for (let bpm = 66; bpm <= 176; bpm += 0.25) {
    const lag = 60 / bpm / step; let score = 0;
    for (const [k, weight] of [[1, 1], [2, 0.6], [4, 0.4]]) { let sum = 0; for (let f = 0; f + lag * k + 1 < n; f += 1) { const at = f + lag * k, i = Math.floor(at); sum += flat[f] * (flat[i] + (flat[i + 1] - flat[i]) * (at - i)); } score += (weight * sum) / (n - lag * k); }
    score *= Math.exp(-0.5 * (Math.log2(bpm / 112) / 0.7) ** 2); // people tap at 80-150
    if (score > best.score) best = { score, lag };
  }
  let first = { sum: -Infinity, at: 0 };
  for (let at = 0; at < best.lag; at += 0.5) { let sum = 0; for (let f = at; f < n; f += best.lag) sum += rise[Math.floor(f)]; if (sum > first.sum) first = { sum, at }; }
  const slots = Math.ceil((samples.length / RATE) / 0.05); const raw = Array.from({ length: slots }, (_, i) => { let [sum, count] = [0, 0]; for (let k = Math.floor(i * 0.05 * RATE); k < Math.min(samples.length, (i + 1) * 0.05 * RATE); k += 1) { sum += samples[k] ** 2; count += 1; } return Math.sqrt(sum / Math.max(1, count)); });
  const smooth = raw.map((_, i) => { const near = raw.slice(Math.max(0, i - 2), i + 3); return near.reduce((s, v) => s + v, 0) / near.length; }); const top = [...smooth].sort((a, b) => a - b)[Math.floor(slots * 0.97)] || 1;
  return { beat: Number((best.lag * step).toFixed(4)), first: Number((first.at * step).toFixed(3)), level: smooth.map((v) => Number(Math.min(1, v / top).toFixed(2))) };
};
export const PULSE_RATE = RATE;
