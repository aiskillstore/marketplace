// Lift the voice out of a finished mix with Spleeter's two small networks: a soft mask over the spectrum, frame by frame.
import { decode } from "./audio.mjs";
export const RATE = 44100;
const SIZE = 4096, HOP = 1024, BINS = 1024, BLOCK = 512;
const window_ = Float32Array.from({ length: SIZE }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / SIZE));
const turn = Array.from({ length: SIZE / 2 }, (_, i) => [Math.cos((-2 * Math.PI * i) / SIZE), Math.sin((-2 * Math.PI * i) / SIZE)]);
const [COS, SIN] = [Float64Array.from(turn, (x) => x[0]), Float64Array.from(turn, (x) => x[1])];
/** In-place FFT; run it on (im, re) for the inverse. */
const fft = (re, im) => {
  for (let i = 1, j = 0; i < SIZE; i += 1) { let bit = SIZE >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= SIZE; len <<= 1) { const half = len >> 1, step = SIZE / len; for (let i = 0; i < SIZE; i += len) for (let k = 0; k < half; k += 1) { const [c, s] = [COS[k * step], SIN[k * step]]; const [a, b] = [i + k, i + k + half]; const [xr, xi] = [re[b] * c - im[b] * s, re[b] * s + im[b] * c]; re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi; } }
};
/** Mono samples of the voice alone, at 44.1 kHz. `ort` is ONNX Runtime, `nets` the two network files as bytes. */
export const liftVoice = async (ort, song, nets) => {
  const both = decode(song, { rate: RATE, channels: 2 }); const n = both.length / 2;
  const frames = Math.ceil(n / HOP) + 3, blocks = Math.ceil(frames / BLOCK);
  const spectra = [0, 1].map((side) => { const [R, I] = [new Float32Array(frames * (SIZE / 2 + 1)), new Float32Array(frames * (SIZE / 2 + 1))]; for (let f = 0; f < frames; f += 1) { const [re, im] = [new Float64Array(SIZE), new Float64Array(SIZE)]; const at = f * HOP - SIZE + HOP; for (let i = 0; i < SIZE; i += 1) { const k = at + i; re[i] = k >= 0 && k < n ? both[k * 2 + side] * window_[i] : 0; } fft(re, im); for (let b = 0; b <= SIZE / 2; b += 1) { R[f * (SIZE / 2 + 1) + b] = re[b]; I[f * (SIZE / 2 + 1) + b] = im[b]; } } return [R, I]; });
  const sessions = []; for (const net of nets) sessions.push(await ort.InferenceSession.create(net));
  const out = new Float32Array(n + SIZE), sum = new Float32Array(n + SIZE);
  for (let block = 0; block < blocks; block += 1) {
    const x = new Float32Array(2 * BLOCK * BINS);
    for (let s = 0; s < 2; s += 1) for (let f = 0; f < BLOCK; f += 1) { const g = block * BLOCK + f; if (g >= frames) break; for (let b = 0; b < BINS; b += 1) { const k = g * (SIZE / 2 + 1) + b; x[(s * BLOCK + f) * BINS + b] = Math.hypot(spectra[s][0][k], spectra[s][1][k]); } }
    const input = new ort.Tensor("float32", x, [2, 1, BLOCK, BINS]);
    const outs = []; for (const net of sessions) outs.push((await net.run({ [net.inputNames[0]]: input }))[net.outputNames[0]].data);
    for (let f = 0; f < BLOCK; f += 1) { const g = block * BLOCK + f; if (g >= frames) break; const [re, im] = [new Float64Array(SIZE), new Float64Array(SIZE)];
      for (let s = 0; s < 2; s += 1) for (let b = 1; b < BINS; b += 1) { const at = (s * BLOCK + f) * BINS + b; const [v, a] = [outs[0][at] ** 2, outs[1][at] ** 2]; const mask = (v + 5e-11) / (v + a + 1e-10); const k = g * (SIZE / 2 + 1) + b; re[b] += spectra[s][0][k] * mask * 0.5; im[b] += spectra[s][1][k] * mask * 0.5; }
      for (let b = 1; b < SIZE / 2; b += 1) { re[SIZE - b] = re[b]; im[SIZE - b] = -im[b]; }
      fft(im, re); const at = g * HOP - SIZE + HOP; for (let i = 0; i < SIZE; i += 1) { const k = at + i; if (k >= 0 && k < n) { out[k] += (re[i] / SIZE) * window_[i]; sum[k] += window_[i] ** 2; } } }
  }
  for (let i = 0; i < n; i += 1) out[i] /= Math.max(sum[i], 1e-3);
  return out.slice(0, n);
};
