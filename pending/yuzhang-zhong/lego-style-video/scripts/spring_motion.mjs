/**
 * Bounce motion: pose to pose, fast, landing on a spring.
 *
 * The acting layer gives every joint a smooth curve over the shot. Smooth curves read as
 * floaty on a blocky rig. This module restyles a curve the way hand animators key it:
 *
 * 1. find the poses the curve passes through (its turning points);
 * 2. hold each pose, then travel to the next one in a few frames instead of easing all the way;
 * 3. let a damped spring chase that target, so the part flies a little past the pose, swings
 *    back once and is still.
 *
 * A slow move stays slow (travel time scales with the original move), so a sad sway does not
 * turn into ticks. A share of the original curve is kept under the holds, so a held pose still
 * breathes.
 *
 * Everything is a pure function of the sampled curve: the same shot gives the same track in
 * every process, so renders resume and shard exactly. No dependencies.
 */

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** Samples per second of a track. */
export const TRACK_HZ = 60;

/**
 * Spring classes. hz = natural frequency, zeta = damping ratio (1 = no overshoot).
 * "std" overshoots a fast move by about 15 % and is still about 0.17 s later.
 */
export const SPRING_CLASSES = {
  light: { hz: 6.5, zeta: 0.7 },
  std: { hz: 6, zeta: 0.45 },
  head: { hz: 6, zeta: 0.4 },
  body: { hz: 6, zeta: 0.5 },
  legs: { hz: 6, zeta: 0.55 },
  pop: { hz: 3.2, zeta: 0.55 }
};

/**
 * How each channel of a motion record is treated.
 * prominence: the smallest swing (same unit as the channel) that counts as a pose change;
 * spring: class name; lag: seconds this part trails the torso (overlap).
 */
export const BOUNCE_CHANNELS = {
  roll: { prominence: 0.035, spring: "body", lag: 0 },
  bodyPitch: { prominence: 0.04, spring: "body", lag: 0 },
  waistPitch: { prominence: 0.035, spring: "body", lag: 0 },
  headYaw: { prominence: 0.05, spring: "head", lag: 1 / 30 },
  headPitch: { prominence: 0.04, spring: "head", lag: 1 / 30 },
  headRoll: { prominence: 0.04, spring: "head", lag: 1 / 30 },
  armLPitch: { prominence: 0.1, spring: "std", lag: 1 / 30 },
  armRPitch: { prominence: 0.1, spring: "std", lag: 1 / 20 },
  armLRoll: { prominence: 0.07, spring: "std", lag: 1 / 30 },
  armRRoll: { prominence: 0.07, spring: "std", lag: 1 / 20 },
  legLPitch: { prominence: 0.08, spring: "legs", lag: 0 },
  legRPitch: { prominence: 0.08, spring: "legs", lag: 0 }
};

export const BOUNCE_DEFAULTS = {
  /** Shortest travel between two poses, seconds (about 2.5 frames at 30 fps). */
  minTravel: 0.07,
  /** Longest travel, seconds: slow moves are tightened but stay slow. */
  maxTravel: 0.24,
  /** Share of the original move's own travel time that is kept. */
  travelShare: 0.16,
  /** Share of the original curve kept under the stepped target (the moving hold). */
  hold: 0.2
};

/**
 * Turning points of a sampled curve. A point counts when the curve comes back from it by at
 * least `prominence`. The first and last samples are always included.
 * Returns [{ i, v }] in time order.
 */
export function findPoses(samples, prominence) {
  const n = samples.length;
  if (n === 0) return [];
  const poses = [{ i: 0, v: samples[0] }];
  if (n === 1) return poses;
  const th = Math.max(1e-9, Number(prominence) || 0);
  let dir = 0;
  let ext = 0;
  for (let i = 1; i < n; i += 1) {
    const v = samples[i];
    const last = poses[poses.length - 1];
    if (dir === 0) {
      // Before the first swing: follow the farthest point from the start on either side.
      if (Math.abs(v - last.v) > Math.abs(samples[ext] - last.v)) ext = i;
      if (Math.abs(samples[ext] - last.v) >= th) dir = Math.sign(samples[ext] - last.v);
      continue;
    }
    if ((v - samples[ext]) * dir > 0) ext = i;
    else if ((samples[ext] - v) * dir >= th) {
      poses.push({ i: ext, v: samples[ext] });
      dir = -dir;
      ext = i;
    }
  }
  const last = poses[poses.length - 1];
  if (dir !== 0 && ext !== last.i && Math.abs(samples[ext] - last.v) >= th) poses.push({ i: ext, v: samples[ext] });
  const end = poses[poses.length - 1];
  if (end.i !== n - 1) {
    // The tail after the last turning point: its own pose when it moved far enough, else a hold.
    if (Math.abs(samples[n - 1] - end.v) >= th) poses.push({ i: n - 1, v: samples[n - 1] });
    else poses.push({ i: n - 1, v: end.v, tail: true });
  }
  return poses;
}

/** First index in [i0, i1] where the curve has covered `share` of the way from a to b. */
function crossing(samples, i0, i1, a, b, share) {
  const level = a + (b - a) * share;
  const up = b >= a;
  for (let i = i0; i <= i1; i += 1) {
    if (up ? samples[i] >= level : samples[i] <= level) {
      if (i === i0) return i0;
      const p = samples[i - 1];
      const q = samples[i];
      const f = Math.abs(q - p) < 1e-12 ? 0 : clamp((level - p) / (q - p), 0, 1);
      return i - 1 + f;
    }
  }
  return i1;
}

/**
 * The stepped target for one channel: holds on each pose, a short linear travel between them,
 * centred where the original curve is half way (so the beat stays where the acting put it).
 */
export function poseTarget(samples, poses, opts = {}) {
  const o = { ...BOUNCE_DEFAULTS, ...opts };
  const hz = Number(o.hz) || TRACK_HZ;
  const n = samples.length;
  const out = new Float64Array(n);
  if (n === 0) return out;
  out.fill(poses.length ? poses[0].v : samples[0]);
  let prevEnd = 0;
  for (let k = 0; k + 1 < poses.length; k += 1) {
    const a = poses[k];
    const b = poses[k + 1];
    if (b.tail || a.v === b.v) {
      for (let i = Math.ceil(prevEnd); i <= b.i; i += 1) out[i] = a.v;
      prevEnd = b.i;
      continue;
    }
    const mid = crossing(samples, a.i, b.i, a.v, b.v, 0.5);
    const own = (crossing(samples, a.i, b.i, a.v, b.v, 0.9) - crossing(samples, a.i, b.i, a.v, b.v, 0.1)) / hz / 0.8;
    const travel = clamp(own * o.travelShare, Math.min(o.minTravel, own), o.maxTravel) * hz;
    const t0 = clamp(mid - travel / 2, Math.max(a.i, prevEnd), b.i);
    const t1 = clamp(mid + travel / 2, t0, b.i);
    for (let i = Math.ceil(prevEnd); i <= b.i; i += 1) {
      out[i] = i <= t0 ? a.v : i >= t1 ? b.v : a.v + ((b.v - a.v) * (i - t0)) / Math.max(1e-9, t1 - t0);
    }
    prevEnd = t1;
  }
  const keep = clamp(Number(o.hold) || 0, 0, 1);
  if (keep > 0) for (let i = 0; i < n; i += 1) out[i] = out[i] * (1 - keep) + samples[i] * keep;
  return out;
}

/**
 * A damped spring chasing a sampled target. Starts at rest on the first sample.
 * spring: class name or { hz, zeta }.
 */
export function springFollow(target, spring = "std", hz = TRACK_HZ) {
  const s = typeof spring === "string" ? SPRING_CLASSES[spring] || SPRING_CLASSES.std : spring;
  const n = target.length;
  const out = new Float64Array(n);
  if (n === 0) return out;
  const w = 2 * Math.PI * (Number(s.hz) || 6);
  const z = Number(s.zeta) || 0.45;
  const sub = 4;
  const dt = 1 / (hz * sub);
  let x = target[0];
  let v = 0;
  out[0] = x;
  for (let i = 1; i < n; i += 1) {
    for (let k = 1; k <= sub; k += 1) {
      const goal = target[i - 1] + ((target[i] - target[i - 1]) * k) / sub;
      v += (w * w * (goal - x) - 2 * z * w * v) * dt;
      x += v * dt;
    }
    out[i] = x;
  }
  return out;
}

/** One channel, start to finish: poses, stepped target, spring. */
export function bounceCurve(samples, channel = {}, opts = {}) {
  const poses = findPoses(samples, channel.prominence ?? 0.05);
  // Nothing happens on this channel: leave it exactly as it was.
  if (poses.length <= 2 && Math.abs(poses[poses.length - 1].v - poses[0].v) < (channel.prominence ?? 0.05)) return Float64Array.from(samples);
  const target = poseTarget(samples, poses, opts);
  return springFollow(target, channel.spring || "std", Number(opts.hz) || TRACK_HZ);
}

/**
 * Build a bounce track for a shot.
 *
 * sample(t): returns a flat record of numbers at t seconds ({ armLPitch: 0.3, headYaw: 0, ... }).
 * dur: shot seconds. opts.channels: which channels to restyle (default BOUNCE_CHANNELS),
 * opts.amount: 0-1 blend between the original curve and the bounce (default 1).
 *
 * Returns { dur, hz, channels, at(t) -> record with the restyled channels }.
 */
export function buildBounceTrack(sample, dur, opts = {}) {
  const hz = Number(opts.hz) || TRACK_HZ;
  const total = Math.max(0.05, Number(dur) || 0);
  const n = Math.max(2, Math.ceil(total * hz) + 1);
  const spec = opts.channels || BOUNCE_CHANNELS;
  const names = Object.keys(spec);
  const raw = Object.fromEntries(names.map((k) => [k, new Float64Array(n)]));
  for (let i = 0; i < n; i += 1) {
    const rec = sample(Math.min(total, i / hz)) || {};
    for (const k of names) raw[k][i] = Number(rec[k]) || 0;
  }
  const amount = clamp(opts.amount ?? 1, 0, 1);
  const curves = {};
  for (const k of names) {
    const c = bounceCurve(raw[k], spec[k], { ...opts, hz });
    if (amount < 1) for (let i = 0; i < n; i += 1) c[i] = raw[k][i] + (c[i] - raw[k][i]) * amount;
    curves[k] = c;
  }
  const read = (arr, t) => {
    const x = clamp(t, 0, total) * hz;
    const i = Math.min(n - 2, Math.floor(x));
    return arr[i] + (arr[i + 1] - arr[i]) * (x - i);
  };
  return {
    dur: total,
    hz,
    channels: names,
    raw,
    curves,
    at(t) {
      const out = {};
      for (const k of names) out[k] = read(curves[k], Number(t) - (spec[k].lag || 0));
      return out;
    }
  };
}

/** Largest overshoot of a restyled curve past its poses, as a share of the largest move (for tests and notes). */
export function overshootShare(samples, curve) {
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of samples) {
    lo = Math.min(lo, v);
    hi = Math.max(hi, v);
  }
  const span = hi - lo;
  if (!(span > 0)) return 0;
  let over = 0;
  for (const v of curve) over = Math.max(over, v - hi, lo - v);
  return over / span;
}
