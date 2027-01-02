// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
const TAU = Math.PI * 2;

function mulberry32(seed) {
  let a = seed >>> 0;
  const r = function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.getState = () => a;
  r.setState = (s) => { a = s; };
  return r;
}

// ───────────────────────── shared sampler (ants AND tokens) ─────────────────────────
// Public version: returns { index, probs, kept } so renderers can draw fans / bars.
function sampleNext(scores, opts, rng) {
  const T = opts.temperature ?? 0;
  const topP = opts.topP ?? 1;
  const n = scores.length;
  if (T <= 1e-6) {
    let bi = 0;
    for (let i = 1; i < n; i++) if (scores[i] > scores[bi]) bi = i;
    const probs = new Float32Array(n); probs[bi] = 1;
    return { index: bi, probs, kept: [bi] };
  }
  let mx = -Infinity;
  for (let i = 0; i < n; i++) if (scores[i] > mx) mx = scores[i];
  const probs = new Float32Array(n);
  let sum = 0;
  const invT = 1 / T;
  for (let i = 0; i < n; i++) { const v = Math.exp((scores[i] - mx) * invT); probs[i] = v; sum += v; }
  const invS = 1 / sum;
  for (let i = 0; i < n; i++) probs[i] *= invS;
  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => probs[b] - probs[a] || a - b);
  const kept = [];
  let cum = 0;
  for (const i of order) { kept.push(i); cum += probs[i]; if (cum >= topP) break; }
  let r = rng() * cum, index = kept[kept.length - 1];
  for (const i of kept) { r -= probs[i]; if (r <= 0) { index = i; break; } }
  return { index, probs, kept };
}
function createField(worldW, worldH, cell) {
  const gw = Math.ceil(worldW / cell), gh = Math.ceil(worldH / cell);
  return { gw, gh, cell, invCell: 1 / cell, a: new Float32Array(gw * gh), b: new Float32Array(gw * gh) };
}
function fieldAt(f, x, y) {
  const fx = x * f.invCell - 0.5, fy = y * f.invCell - 0.5;
  const x0 = Math.floor(fx), y0 = Math.floor(fy);
  const tx = fx - x0, ty = fy - y0;
  const gw = f.gw, gh = f.gh, a = f.a;
  if (x0 >= 0 && y0 >= 0 && x0 + 1 < gw && y0 + 1 < gh) {
    const k = y0 * gw + x0;
    return (a[k] * (1 - tx) + a[k + 1] * tx) * (1 - ty) + (a[k + gw] * (1 - tx) + a[k + gw + 1] * tx) * ty;
  }
  const g = (i, j) => (i < 0 || j < 0 || i >= gw || j >= gh ? 0 : a[j * gw + i]);
  return (g(x0, y0) * (1 - tx) + g(x0 + 1, y0) * tx) * (1 - ty) + (g(x0, y0 + 1) * (1 - tx) + g(x0 + 1, y0 + 1) * tx) * ty;
}
function deposit(f, x, y, q) {
  const i = Math.floor(x * f.invCell), j = Math.floor(y * f.invCell);
  if (i < 0 || j < 0 || i >= f.gw || j >= f.gh) return;
  f.a[j * f.gw + i] += q;
}
function evaporate(f, rho, diffuse) {
  const gw = f.gw, gh = f.gh, a = f.a, b = f.b;
  const keep = 1 - rho;
  if (diffuse <= 0) {
    for (let k = 0, len = a.length; k < len; k++) b[k] = a[k] * keep;
  } else {
    const selfW = (1 - diffuse + diffuse * 0.2) * keep;
    const nbW = (diffuse * 0.2) * keep;
    // Fast interior loop (no boundary branches)
    for (let j = 1; j < gh - 1; j++) {
      const row = j * gw;
      for (let i = 1; i < gw - 1; i++) {
        const k = row + i;
        b[k] = a[k] * selfW + (a[k - 1] + a[k + 1] + a[k - gw] + a[k + gw]) * nbW;
      }
    }
    // Borders
    for (let i = 0; i < gw; i++) {
      for (const j of [0, gh - 1]) {
        const k = j * gw + i;
        let s = a[k], c = 1;
        if (i > 0) { s += a[k - 1]; c++; }
        if (i < gw - 1) { s += a[k + 1]; c++; }
        if (j > 0) { s += a[k - gw]; c++; }
        if (j < gh - 1) { s += a[k + gw]; c++; }
        b[k] = (a[k] * (1 - diffuse) + (s / c) * diffuse) * keep;
      }
    }
    for (let j = 1; j < gh - 1; j++) {
      for (const i of [0, gw - 1]) {
        const k = j * gw + i;
        let s = a[k] + a[k - gw] + a[k + gw], c = 3;
        if (i > 0) { s += a[k - 1]; c++; }
        if (i < gw - 1) { s += a[k + 1]; c++; }
        b[k] = (a[k] * (1 - diffuse) + (s / c) * diffuse) * keep;
      }
    }
  }
  f.a = b; f.b = a;
}

function snapshot(col) {
  const s = { frame: col.frame, rng: col.rng.getState(), ants: {} };
  for (const k in col.ants) s.ants[k] = col.ants[k].slice();
  if (col.forage) { s.home = col.home.a.slice(); s.food = col.food.a.slice(); }
  else if (col.field) s.field = col.field.a.slice();
  if (col.extra) {
    s.extra = {};
    for (const k in col.extra) {
      const v = col.extra[k];
      s.extra[k] = ArrayBuffer.isView(v) ? v.slice() : v;
    }
  }
  return s;
}
function restore(col, s) {
  for (const k in col.ants) col.ants[k].set(s.ants[k]);
  if (col.forage) { col.home.a.set(s.home); col.food.a.set(s.food); col.field = col.food; }
  else if (col.field) col.field.a.set(s.field);
  if (col.extra && s.extra) {
    for (const k in s.extra) {
      const v = s.extra[k];
      if (ArrayBuffer.isView(v)) col.extra[k].set(v);
      else col.extra[k] = v;
    }
  }
  col.rng.setState(s.rng); col.frame = s.frame;
}

// Lazy-by-default incremental checkpointing:
//   - 0 ms mount time for untouched scenes
//   - Bit-for-bit identical under ANY random seek order
//   - Pass eager=true if you explicitly want pre-bake in createTrack()
function createTrack(cfg, totalFrames, every = 15, eager = false) {
  const col = cfg.create(cfg);
  const step = cfg.step;
  const cps = [snapshot(col)];

  function stepAndCache(targetFrame) {
    while (col.frame < targetFrame) {
      step(col);
      if (col.frame % every === 0 && col.frame === cps.length * every) {
        cps.push(snapshot(col));
      }
    }
  }

  if (eager) {
    stepAndCache(totalFrames);
    restore(col, cps[0]);
  }

  return {
    col,
    totalFrames,
    bakeAll() { stepAndCache(totalFrames); return this; },
    stateAt(frame) {
      frame = Math.max(0, Math.min(totalFrames, Math.round(frame)));
      if (col.frame === frame) return col;
      const maxCpFrame = (cps.length - 1) * every;
      if (frame > maxCpFrame) {
        if (col.frame < maxCpFrame || col.frame > frame) restore(col, cps[cps.length - 1]);
        stepAndCache(frame);
      } else {
        const cpIdx = Math.floor(frame / every);
        if (!(col.frame <= frame && frame - col.frame < every)) restore(col, cps[cpIdx]);
        stepAndCache(frame);
      }
      return col;
    },
  };
}

function createLM(vocab, bigram, alpha = 1.0) {
  return {
    vocab,
    decode(steps, opts, seed) {
      const rng = mulberry32(seed);
      let prev = -1, run = 0;
      const trace = [];
      for (let s = 0; s < steps; s++) {
        const lg = Float32Array.from(bigram(prev).map(Math.log));
        if (prev >= 0) lg[prev] += alpha * run;
        const shown = sampleNext(lg, { temperature: 1, topP: 1 }, () => 0.5).probs;
        const r = sampleNext(lg, opts, rng);
        run = r.index === prev ? run + 1 : 1;
        prev = r.index;
        trace.push({ token: r.index, word: vocab[r.index], p: shown[r.index], probs: shown, logits: lg, kept: r.kept });
      }
      return trace;
    },
  };
}

function paintField(field, imgData, rgb, gain = 0.25, gamma = 0.6) {
  const d = imgData.data, a = field.a;
  const r = rgb[0], g = rgb[1], b = rgb[2];
  for (let k = 0, len = a.length; k < len; k++) {
    const val = a[k] * gain;
    if (val <= 0.001) { d[k * 4 + 3] = 0; continue; }
    const v = val >= 1 ? 1 : Math.pow(val, gamma);
    const p = k << 2;
    d[p] = r; d[p + 1] = g; d[p + 2] = b; d[p + 3] = (v * 255) | 0;
  }
  return imgData;
}

export { mulberry32, sampleNext, createField, fieldAt, deposit, evaporate, createTrack, createLM, paintField };
