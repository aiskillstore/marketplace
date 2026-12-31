// Instruments for the music beds: each returns a mono buffer, shaped so it does not sound like a test tone.
import { SR, band, decay, highpass, lowpass, mul, noise, normalize, rng, samples, scale, signal, sum } from "./audio.mjs";

/** Plucked string (Karplus-Strong) with a little body: synth plucks and guitar-like arpeggios. */
export const pluck = (f, seconds = 0.6, seed = 1, brightness = 0.5) => {
  const n = samples(seconds);
  const period = Math.max(2, Math.round(SR / f));
  const next = rng(seed);
  const ring = Float32Array.from({ length: period }, () => next());
  const out = new Float32Array(n);
  const damp = 0.5 + 0.49 * brightness;
  for (let i = 0; i < n; i += 1) {
    const k = i % period;
    const v = ring[k];
    out[i] = v;
    ring[k] = damp * v + (1 - damp) * ring[(k + 1) % period];
    ring[k] *= 0.996;
  }
  return mul(lowpass(out, 2200 + 3000 * brightness), decay(seconds, 0.002, seconds / 3));
};

/** Marimba: fundamental plus the bar's 4x and 9.9x partials, and a soft mallet knock. */
export const marimba = (f, seconds = 0.7, seed = 1) => {
  const body = signal(seconds, (t) => Math.sin(2 * Math.PI * f * t) * Math.exp(-t / 0.35) + 0.25 * Math.sin(2 * Math.PI * f * 4 * t) * Math.exp(-t / 0.05) + 0.08 * Math.sin(2 * Math.PI * f * 9.9 * t) * Math.exp(-t / 0.015));
  const knock = mul(band(noise(0.03, seed), 800, 3000), decay(0.03, 0.001, 0.004));
  return sum(body, scale(knock, 0.3));
};

/** Electric piano (two-operator FM) with slow tremolo: warm chords for calm beds. */
export const epiano = (f, seconds = 1.6) =>
  signal(seconds, (t) => {
    const index = 1.6 * Math.exp(-t / 0.25) + 0.2;
    const tone = Math.sin(2 * Math.PI * f * t + index * Math.sin(2 * Math.PI * f * t)) + 0.15 * Math.sin(2 * Math.PI * f * 14 * t) * Math.exp(-t / 0.02);
    return tone * Math.min(1, t / 0.004) * Math.exp(-t / (seconds / 2.2)) * (1 + 0.12 * Math.sin(2 * Math.PI * 5 * t));
  });

/** Detuned saw pad, low-passed, with a slow swell: chords under everything. */
export const pad = (freqs, seconds, cutoff = 1400) => {
  const raw = signal(seconds, (t) => {
    let v = 0;
    for (const f of freqs) for (const d of [0.995, 1, 1.006]) v += 2 * ((f * d * t) % 1) - 1;
    const fade = Math.min(1, t / 0.35) * Math.min(1, (seconds - t) / 0.3);
    return (v / (freqs.length * 3)) * fade;
  });
  return lowpass(lowpass(raw, cutoff), cutoff * 1.5);
};

/** Round bass note: sine plus filtered saw, plucked envelope. */
export const bass = (f, seconds = 0.4) => {
  const tone = signal(seconds, (t) => 0.7 * Math.sin(2 * Math.PI * f * t) + 0.4 * (2 * ((f * t) % 1) - 1));
  return mul(lowpass(tone, 380), decay(seconds, 0.004, seconds / 2.5));
};

export const kick = (punch = 1) => {
  let phase = 0;
  const body = signal(0.35, (t) => {
    phase += (2 * Math.PI * (44 + 110 * Math.exp(-t / 0.035))) / SR;
    return Math.sin(phase) * Math.exp(-t / 0.13);
  });
  const click = mul(highpass(noise(0.01, 7), 2500), decay(0.01, 0.0005, 0.002));
  return sum(body, scale(click, 0.25 * punch));
};

export const clap = (seed) => {
  const burst = band(noise(0.25, seed), 900, 3500);
  const env = signal(0.25, (t) => [0, 0.011, 0.022].reduce((m, d) => Math.max(m, t >= d ? Math.exp(-(t - d) / (d === 0.022 ? 0.06 : 0.006)) : 0), 0));
  return mul(burst, env);
};

export const hat = (seed, open = false) => {
  const length = open ? 0.25 : 0.05;
  return mul(highpass(band(noise(length, seed), 6000, 14000), 7000), decay(length, 0.0008, open ? 0.07 : 0.012));
};

export const shaker = (seed) => mul(band(noise(0.09, seed), 4000, 10000), signal(0.09, (t) => Math.sin(Math.PI * Math.min(1, t / 0.09)) ** 2));

/** Brushed snare: a soft swish with a short body. */
export const brush = (seed) => sum(mul(band(noise(0.3, seed), 1500, 7000), decay(0.3, 0.02, 0.08)), scale(mul(signal(0.3, (t) => Math.sin(2 * Math.PI * 190 * t)), decay(0.3, 0.001, 0.03)), 0.3));

export const crash = (seed, seconds = 1.8) => mul(highpass(band(noise(seconds, seed), 3000, 15000), 3500), decay(seconds, 0.002, seconds / 4));

/** Bell: inharmonic partials with long decays (a ding, or a top note). */
export const bell = (f, seconds = 1.4) =>
  normalize(
    signal(seconds, (t) =>
      [
        [1, 1, 0.9],
        [2.76, 0.5, 0.45],
        [5.4, 0.25, 0.2],
        [8.93, 0.12, 0.1],
      ].reduce((v, [ratio, amp, tau]) => v + amp * Math.sin(2 * Math.PI * f * ratio * t) * Math.exp(-t / tau), 0) * Math.min(1, t / 0.002),
    ),
  );
