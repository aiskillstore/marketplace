// Sound effects and scene ambiences, layered and shaped from seeded noise and oscillators.
import { SR, band, decay, highpass, hz, lowpass, mul, noise, normalize, scale, signal, sum } from "./audio.mjs";
import { bell, crash, kick, pluck } from "./instruments.mjs";
import { AMBIENCES, EFFECTS } from "./names.mjs";

/** Noise through a band whose centre moves from `from` to `to` Hz, under a rise-then-fall envelope. */
const sweep = (seconds, seed, from, to, peakAt = 0.65) => {
  const centre = (t) => from * (to / from) ** Math.min(1, t / seconds);
  const air = sum(
    mul(band(noise(seconds, seed), 200, 9000), signal(seconds, () => 0.25)),
    scale(lowpass(highpass(noise(seconds, seed + 1), (t) => centre(t) * 0.6), (t) => centre(t) * 1.6), 1.6),
  );
  const shape = signal(seconds, (t) => {
    const p = t / seconds;
    return p < peakAt ? Math.sin((Math.PI / 2) * (p / peakAt)) ** 2 : Math.exp(-(p - peakAt) * seconds / 0.06);
  });
  return normalize(mul(air, shape));
};

const tone = (seconds, f, tau) => mul(signal(seconds, (t) => Math.sin(2 * Math.PI * f * t)), decay(seconds, 0.001, tau));

/** Each effect returns { sound, gain }: gain is its level next to a voice at full scale. */
const MAKERS = {
  whoosh: (s) => ({ sound: sweep(0.45, s, 500, 5000), gain: 0.45 }),
  swipe: (s) => ({ sound: sweep(0.3, s, 900, 6500, 0.7), gain: 0.4 }),
  wipe: (s) => ({ sound: sweep(0.85, s, 300, 4000, 0.75), gain: 0.4 }),
  pop: (s) => {
    let phase = 0;
    const body = signal(0.1, (t) => {
      phase += (2 * Math.PI * (380 + 40 * (s % 7) + 900 * (t / 0.1))) / SR;
      return Math.sin(phase);
    });
    return { sound: normalize(sum(mul(body, decay(0.1, 0.002, 0.025)), scale(mul(highpass(noise(0.1, s), 3000), decay(0.1, 0.0005, 0.004)), 0.4))), gain: 0.3 };
  },
  click: (s) => {
    const r = 0.75 + 0.25 * Math.abs(Math.sin(s * 12.9898));
    const snap = mul(band(noise(0.035, s), 2000, 7000), decay(0.035, 0.0004, 0.004));
    const body = tone(0.035, 1100 + 500 * r, 0.006);
    const thock = tone(0.035, 240, 0.01);
    return { sound: normalize(sum(snap, scale(body, 0.35), scale(thock, 0.3))), gain: 0.22 * r };
  },
  backspace: (s) => ({ sound: normalize(sum(mul(band(noise(0.05, s), 600, 2400), decay(0.05, 0.0005, 0.008)), scale(tone(0.05, 180, 0.012), 0.5))), gain: 0.25 }),
  enter: (s) => ({ sound: normalize(sum(tone(0.15, 150, 0.035), scale(mul(band(noise(0.15, s), 1500, 6000), decay(0.15, 0.0005, 0.01)), 0.8))), gain: 0.4 }),
  riser: (s, { seconds = 1.5 } = {}) => {
    const len = Math.max(0.3, seconds);
    let phase = 0;
    const climb = signal(len, (t) => {
      phase += (2 * Math.PI * (180 + 700 * (t / len) ** 2)) / SR;
      return Math.sin(phase) + 0.3 * Math.sin(phase * 2.01);
    });
    const air = lowpass(highpass(noise(len, s), (t) => 300 + 5000 * (t / len) ** 2), (t) => 1200 + 9000 * (t / len) ** 2);
    const shape = signal(len, (t) => (t / len) ** 2.2);
    return { sound: normalize(mul(sum(scale(climb, 0.25), air), shape)), gain: 0.35, ends: true };
  },
  hit: (s) => {
    let phase = 0;
    const boom = signal(0.7, (t) => {
      phase += (2 * Math.PI * (48 + 120 * Math.exp(-t / 0.04))) / SR;
      return Math.sin(phase) * Math.exp(-t / 0.2);
    });
    return { sound: normalize(sum(boom, scale(mul(band(noise(0.7, s), 900, 5000), decay(0.7, 0.0005, 0.025)), 0.7), scale(crash(s, 0.7), 0.15))), gain: 0.7 };
  },
  drop: (s) => ({ sound: normalize(sum(scale(kick(0.5), 0.6), mul(signal(1.2, (t) => Math.sin(2 * Math.PI * (36 + 30 * Math.exp(-t / 0.1)) * t)), decay(1.2, 0.002, 0.4)), scale(crash(s, 1.2), 0.2))), gain: 0.75 }),
  ding: () => ({ sound: sum(bell(hz(88), 1.2), scale(bell(hz(95), 1.0), 0.5)), gain: 0.3 }),
  shutter: (s) => ({
    sound: normalize(sum(mul(band(noise(0.2, s), 1500, 8000), signal(0.2, (t) => Math.exp(-t / 0.006) + (t > 0.055 ? 0.7 * Math.exp(-(t - 0.055) / 0.008) : 0))), scale(tone(0.2, 95, 0.05), 0.4))),
    gain: 0.4,
  }),
  tick: () => ({ sound: normalize(tone(0.025, 2600, 0.004)), gain: 0.06 }),
  spray: (s) => ({ sound: normalize(mul(highpass(band(noise(0.9, s), 1500, 12000), 1800), signal(0.9, (t) => Math.min(1, t / 0.03) * Math.exp(-t / 0.25)))), gain: 0.38 }),
  snap: (s) => ({ sound: normalize(sum(mul(band(noise(0.08, s), 2500, 9000), decay(0.08, 0.0003, 0.003)), scale(tone(0.08, 320, 0.015), 0.6))), gain: 0.35 }),
  rewind: (s) => {
    let phase = 0;
    const warble = signal(0.6, (t) => {
      phase += (2 * Math.PI * (1800 - 1500 * (t / 0.6) + 120 * Math.sin(2 * Math.PI * 22 * t))) / SR;
      return Math.sin(phase) * 0.35;
    });
    return { sound: normalize(mul(sum(warble, sweep(0.6, s, 5000, 600, 0.4)), signal(0.6, (t) => Math.sin(Math.PI * (t / 0.6))))), gain: 0.4 };
  },
  land: (s, { chord = [69, 72, 76, 81].map(hz) } = {}) => {
    const stab = chord.reduce((acc, f, k) => sum(acc, pluck(f, 1.8, s + k, 0.8)), new Float32Array(1));
    return { sound: normalize(sum(stab, scale(crash(s, 1.8), 0.35), scale(kick(0.3), 0.5))), gain: 0.5 };
  },
};

/** An effect by name. opts: { seconds } for a riser, { chord } (Hz) for "land". */
export const makeEffect = (name, seed = 1, opts = {}) => {
  const maker = MAKERS[name];
  if (!maker) throw new Error(`unknown effect "${name}" (effects: ${Object.keys(EFFECTS).join(", ")})`);
  return maker(seed, opts);
};

/** A stretch of scene sound as two decorrelated channels, with fades at both ends. */
export const makeAmbience = (name, seconds, seed = 1, fade = 0.3) => {
  const layer = (sd) => {
    if (name === "room") return sum(scale(lowpass(noise(seconds, sd), 400), 0.6), scale(band(noise(seconds, sd + 9), 900, 3000), 0.04));
    if (name === "rain") return sum(scale(band(noise(seconds, sd), 2000, 9000), 0.5), mul(highpass(noise(seconds, sd + 3), 4000), signal(seconds, (t) => 0.25 + 0.25 * Math.max(0, Math.sin(t * 37.1 + sd) * Math.sin(t * 13.7)))));
    if (name === "wind") return mul(band(noise(seconds, sd), 150, 1200), signal(seconds, (t) => 0.5 + 0.4 * Math.sin(2 * Math.PI * 0.13 * t + sd) * Math.sin(2 * Math.PI * 0.07 * t)));
    if (name === "rumble") return sum(lowpass(noise(seconds, sd), 120), mul(lowpass(noise(seconds, sd + 5), 300), signal(seconds, (t) => 0.5 + 0.5 * Math.max(0, Math.sin(2 * Math.PI * 1.6 * t)) ** 8)));
    throw new Error(`unknown ambience "${name}" (ambiences: ${Object.keys(AMBIENCES).join(", ")})`);
  };
  const edges = signal(seconds, (t) => Math.min(1, t / fade, (seconds - t) / fade));
  return [normalize(mul(layer(seed), edges)), normalize(mul(layer(seed + 101), edges))];
};
