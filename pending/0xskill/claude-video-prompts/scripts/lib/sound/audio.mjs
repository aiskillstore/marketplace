// Audio basics: 48 kHz float buffers, FFmpeg in and out, filters, noise and envelopes.
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";

export const SR = 48000;

/** Run a program; throw with its last output lines when it fails. */
export const run = (cmd, args, { input, maxBuffer = 1 << 30, env } = {}) => {
  const result = spawnSync(cmd, args, { input, maxBuffer, env: env ? { ...process.env, ...env } : process.env });
  if (result.error) throw new Error(`${cmd} could not start: ${result.error.message}`);
  if (result.status !== 0) {
    const tail = String(result.stderr ?? "").trim().split("\n").slice(-6).join("\n");
    throw new Error(`${cmd} ${args.slice(0, 3).join(" ")} … failed (exit ${result.status}):\n${tail}`);
  }
  return result;
};

/** Any audio or video file as float channels at 48 kHz (mono unless channels = 2). */
export const decode = (file, channels = 1) => {
  const { stdout } = run("ffmpeg", ["-v", "error", "-i", file, "-vn", "-f", "f32le", "-ac", String(channels), "-ar", String(SR), "-"]);
  const all = new Float32Array(stdout.buffer, stdout.byteOffset, Math.floor(stdout.byteLength / 4));
  if (channels === 1) return [Float32Array.from(all)];
  const n = all.length / channels;
  return Array.from({ length: channels }, (_, c) => Float32Array.from({ length: n }, (_, i) => all[i * channels + c]));
};

/** Write channels as a 32-bit float WAV (lossless, for intermediate files). */
export const writeWav = (file, channels) => {
  const n = channels[0].length;
  const c = channels.length;
  const data = Buffer.alloc(n * c * 4);
  for (let i = 0; i < n; i += 1) for (let k = 0; k < c; k += 1) data.writeFloatLE(channels[k][i], (i * c + k) * 4);
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write("WAVEfmt ", 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(3, 20);
  header.writeUInt16LE(c, 22);
  header.writeUInt32LE(SR, 24);
  header.writeUInt32LE(SR * c * 4, 28);
  header.writeUInt16LE(c * 4, 32);
  header.writeUInt16LE(32, 34);
  header.write("data", 36);
  header.writeUInt32LE(data.length, 40);
  writeFileSync(file, Buffer.concat([header, data]));
};

/** Integrated loudness (LUFS), true peak (dBTP) and loudness range (LU) of a file, by EBU R128. */
export const loudness = (file) => {
  const { stderr } = run("ffmpeg", ["-hide_banner", "-nostats", "-i", file, "-vn", "-af", "ebur128=peak=true", "-f", "null", "-"]);
  const text = String(stderr);
  const summary = text.slice(text.lastIndexOf("Summary:"));
  const grab = (re) => Number((summary.match(re) ?? [])[1]);
  return { lufs: grab(/I:\s+(-?[\d.]+|-inf) LUFS/), truePeak: grab(/Peak:\s+(-?[\d.]+|-inf) dBFS/), range: grab(/LRA:\s+(-?[\d.]+) LU/) };
};

/** Seeded noise in [-1, 1): the same seed always gives the same sound. */
export const rng = (seed) => {
  let a = (seed * 2654435761) >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 2147483648 - 1;
  };
};

export const samples = (seconds) => Math.max(1, Math.round(seconds * SR));
export const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);
export const dbToGain = (db) => 10 ** (db / 20);

export const noise = (seconds, seed) => {
  const next = rng(seed);
  return Float32Array.from({ length: samples(seconds) }, () => next());
};

/** Build a buffer from f(t) for t in seconds. */
export const signal = (seconds, f) => Float32Array.from({ length: samples(seconds) }, (_, i) => f(i / SR, i));

/** Exponential decay envelope with a linear attack. */
export const decay = (seconds, attack, tau) => signal(seconds, (t) => Math.min(1, t / Math.max(attack, 1e-4)) * Math.exp(-Math.max(0, t - attack) / tau));

export const mul = (a, b) => Float32Array.from(a, (x, i) => x * (b[i] ?? 0));
export const scale = (a, g) => Float32Array.from(a, (x) => x * g);
export const sum = (...parts) => {
  const out = new Float32Array(Math.max(...parts.map((p) => p.length)));
  for (const p of parts) for (let i = 0; i < p.length; i += 1) out[i] += p[i];
  return out;
};

/** RBJ biquad. type: lowpass | highpass | bandpass. `freq` may be a function of time for sweeps. */
export const biquad = (x, type, freq, q = 0.707) => {
  const out = new Float32Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  const coeffs = (f) => {
    const w = (2 * Math.PI * Math.min(Math.max(f, 10), SR * 0.45)) / SR;
    const alpha = Math.sin(w) / (2 * q);
    const cos = Math.cos(w);
    const b = type === "lowpass" ? [(1 - cos) / 2, 1 - cos, (1 - cos) / 2] : type === "highpass" ? [(1 + cos) / 2, -(1 + cos), (1 + cos) / 2] : [alpha, 0, -alpha];
    const a0 = 1 + alpha;
    return [b[0] / a0, b[1] / a0, b[2] / a0, (-2 * cos) / a0, (1 - alpha) / a0];
  };
  const sweep = typeof freq === "function";
  let current = sweep ? coeffs(freq(0)) : coeffs(freq);
  for (let i = 0; i < x.length; i += 1) {
    if (sweep && i % 32 === 0) current = coeffs(freq(i / SR));
    const [b0, b1, b2, a1, a2] = current;
    const y = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1;
    x1 = x[i];
    y2 = y1;
    y1 = y;
    out[i] = y;
  }
  return out;
};

export const lowpass = (x, f, q) => biquad(x, "lowpass", f, q);
export const highpass = (x, f, q) => biquad(x, "highpass", f, q);
/** Band between lo and hi (two passes for a steeper skirt). */
export const band = (x, lo, hi) => {
  const centre = Math.sqrt(lo * hi);
  const q = centre / Math.max(hi - lo, 1);
  return biquad(biquad(x, "bandpass", centre, q), "bandpass", centre, q);
};

export const peak = (x) => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
export const normalize = (x, to = 1) => {
  const p = peak(x);
  return p > 0 ? scale(x, to / p) : x;
};

/** A stereo bus of a given length that sounds are added into (pan -1 left … 1 right). */
export const bus = (seconds) => {
  const n = samples(seconds);
  const l = new Float32Array(n);
  const r = new Float32Array(n);
  const add = (at, sound, gain = 1, pan = 0) => {
    const start = Math.round(at * SR);
    const gl = gain * Math.cos(((pan + 1) * Math.PI) / 4) * Math.SQRT2;
    const gr = gain * Math.sin(((pan + 1) * Math.PI) / 4) * Math.SQRT2;
    for (let i = Math.max(0, -start); i < sound.length && start + i < n; i += 1) {
      l[start + i] += sound[i] * gl;
      r[start + i] += sound[i] * gr;
    }
  };
  return { l, r, add, length: n };
};
