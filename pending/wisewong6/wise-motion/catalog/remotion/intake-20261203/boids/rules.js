// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
// 同源三泳道对照（src/film-field.js L660–960）：三条泳道跑同一个 300 只初始群、
// 只差规则开关的真实 2D Boids 仿真（固定种子 7，mulberry32），加两鸟半圆避让、
// 五鸟对齐、质心虚线三个解析小剧场。相机跟各自群心，飞出泳道的鸟真的离开。
import {mulberry32, bird, stroke, ring, text, studio, ink, accent, tau, mix, clamp, ramp, interval, flap, wingBank} from './draw.js';

const actors = [132, 815, 533, 347, 962];
const switchName = ['sep', 'ali', 'coh'];
const ruleStart = [35, 48.5, 62.5], detailEnd = [40.16, 54.17, 68.4], resultEnd = [48.49, 62.49, 77.77];
function integralBlend(t, start, end) {
  const duration = end - start, u = Math.min(1, Math.max(0, (t - start) / duration));
  return duration * (u * u * u - .5 * u * u * u * u) + Math.max(0, t - end);
}
// 两鸟迎面接近，沿相反半圆绕开，再分开。
function separation(t, i) {
  const speed = 95, turn = 2.64, turnTime = 1.06;
  const phase = Math.min(1, Math.max(0, (t - turn) / turnTime)) * Math.PI, r = speed * turnTime / Math.PI;
  const x = 204 + speed * Math.min(t, turn) + r * Math.sin(phase) - speed * Math.max(0, t - turn - turnTime);
  const y = 610 - r * (1 - Math.cos(phase));
  return i === 0 ? [x, y] : [1080 - x, 1234 - y];
}
const alignStart = [separation(4.78, 0), separation(4.78, 1), [410, 754], [541, 435], [587, 740]];
const initialVelocity = [[-59, 0], [48, 0], [16, -60], [-46, 36], [38, -33]];
function alignment(t, i) {
  const [x, y] = alignStart[i], [vx, vy] = initialVelocity[i], blend = integralBlend(t, .95, 4.0);
  return [x + vx * t + (49 - vx) * blend, y + vy * t + (-19 - vy) * blend];
}
const aligned = actors.map((_, i) => alignment(5.5, i));
const cluster = aligned.map(([x, y]) => [335 + (x - 350) * .59, 584 + (y - 584) * .83]);
const nearbyCenter = cluster.slice(1).reduce((acc, point) => [acc[0] + point[0] / 4, acc[1] + point[1] / 4], [0, 0]);
function cohesion(t, i) {
  const dx = 36 * t, dy = -9 * t + 8 * Math.sin(t * .64);
  if (i !== 0) return [cluster[i][0] + dx, cluster[i][1] + dy];
  const catchUp = ramp(t, 2.32, 5.68);
  const lag = 112 + integralBlend(t, -.1, .6) * 32 - integralBlend(t, 2.05, 2.45) * 32;
  return [nearbyCenter[0] + dx - mix(lag, 28, catchUp), nearbyCenter[1] + dy + mix(144, 17, catchUp)];
}
const positions = [separation, alignment, cohesion];
function arrow(g, x, y, angle, length, color) {
  g.save(); g.translate(x, y); g.rotate(angle);
  stroke(g, 0, 0, length, 0, color, 3);
  g.beginPath(); g.moveTo(length - 10, -5); g.lineTo(length, 0); g.lineTo(length - 10, 5); g.stroke();
  g.restore();
}
function centroid(f) {
  let x = 0, y = 0;
  for (let i = 0; i < f.n; i++) { x += f.x[i]; y += f.y[i]; }
  return [x / f.n, y / f.n];
}
function drawStudy(g, p, k, time) {
  const pos = positions[k], count = k === 0 ? 2 : actors.length;
  const points = actors.slice(0, count).map((_, i) => pos(time, i));
  const size = k === 0 ? 43 : 34;
  if (k === 0) {
    const closeness = interval(time, 1.35, 2.55, 3.78, 4.66);
    g.save(); g.globalAlpha *= closeness * .70;
    for (const [x, y] of points) ring(g, x, y, 78, '#929698', 1.8);
    g.restore();
  }
  if (k === 2) {
    const [cx, cy] = points.slice(1).reduce(([x, y], b) => [x + b[0] / 4, y + b[1] / 4], [0, 0]);
    const cue = interval(time, 1.1, 2.2, 5.01, 5.88);
    g.save(); g.globalAlpha *= cue;
    g.setLineDash([7, 9]); stroke(g, points[0][0], points[0][1], cx, cy, '#a5a8ab', 2); g.setLineDash([]);
    ring(g, cx, cy, 15, '#ca6946', 2.5);
    stroke(g, cx - 6, cy, cx + 6, cy, '#ca6946', 2);
    stroke(g, cx, cy - 6, cx, cy + 6, '#ca6946', 2);
    g.restore();
  }
  for (let i = 0; i < count; i++) {
    const [x, y] = points[i];
    const before = pos(time - .006, i), after = pos(time + .006, i);
    const a = Math.atan2(after[1] - before[1], after[0] - before[0]);
    g.beginPath();
    const tail = Math.max(0, time - (k === 0 ? 1.30 : 1.63));
    for (let j = 0; j <= 21; j++) {
      const [tx, ty] = pos(mix(tail, time, j / 21), i);
      if (j === 0) g.moveTo(tx, ty); else g.lineTo(tx, ty);
    }
    g.strokeStyle = i === 0 ? 'rgba(203,99,65,.62)' : 'rgba(51,56,60,.38)';
    g.lineWidth = i === 0 ? 3.3 : 2.2; g.stroke();
    const cue = k === 0 ? ramp(time, 2.6, 3.37) : k === 1 ? .83 : i === 0 ? interval(time, 2.15, 2.95, 5.0, 5.59) : 0;
    if (cue > 0) {
      g.save(); g.globalAlpha *= cue;
      arrow(g, x + Math.cos(a) * size * 1.54, y + Math.sin(a) * size * 1.54, a, k === 0 ? 51 : 37, i === 0 ? '#ca6846' : '#74797d');
      g.restore();
    }
    g.save(); g.shadowColor = 'rgba(20,23,26,.16)'; g.shadowBlur = 9; g.shadowOffsetY = 9;
    bird(g, x, y, a, size, i === 0 ? accent : ink, flap(time, actors[i]), wingBank(time, actors[i]));
    g.restore();
  }
}
function ruleDetail(g, p, t, k) {
  const u = t - ruleStart[k];
  drawStudy(g, p, k, u);
  const show = interval(u, 0, .42, 2.12, 2.89);
  if (show > 0) {
    g.save(); g.globalAlpha *= show;
    text(g, 'fl.p.' + switchName[k] + ' = true', 540, 942, 36, {font: 'mono', weight: 500, align: 'center', color: ink});
    g.restore();
  }
}

// 三个规则泳道共用的真实 2D Boids 引擎：无墙、无回拉，仅规则开关不同。
const RULE_CFG = {
  N: 300, seed: 7, initW: 760, initH: 430, viewW: 1120, viewH: 620,
  R: 115, sepR: 28, fovDeg: 210,
  wSep: 3.4, maxSepF: 0.80, wAli: 0.16, wCoh: 0.68, maxF: 0.34,
  vmin: 1.4, vCruise: 2.1, vmax: 3.1, damp: 0.045, noise: 0.115,
};
const RULE_FLAGS = [
  {sep: true, ali: false, coh: false},
  {sep: true, ali: true, coh: false},
  {sep: true, ali: true, coh: true},
];
const RULE_FPS = 28, RULE_FRAMES = Math.ceil(11.5 * RULE_FPS) + 2;
let ruleLanes = null, ruleLanesPromise = null;
function capVec2(ax, ay, lim) {
  const m = Math.hypot(ax, ay);
  if (m <= lim || m < 1e-8) return [ax, ay, m];
  const s = lim / m;
  return [ax * s, ay * s, lim];
}
function makeRuleFlock(flags) {
  const c = RULE_CFG, N = c.N, g = mulberry32(c.seed);
  const x = new Float32Array(N), y = new Float32Array(N);
  const vx = new Float32Array(N), vy = new Float32Array(N);
  const fx = new Float32Array(N), fy = new Float32Array(N);
  const angVel = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    x[i] = (g() - 0.5) * c.initW;
    y[i] = (g() - 0.5) * c.initH;
    const h = g() * tau, sp0 = c.vCruise * (0.75 + 0.5 * g());
    vx[i] = Math.cos(h) * sp0;
    vy[i] = Math.sin(h) * sp0;
  }
  const R = c.R, R2 = R * R, sepR = c.sepR, sepR2 = sepR * sepR;
  const cosFov = Math.cos((c.fovDeg * Math.PI / 180) * 0.5);
  const {sep, ali, coh} = flags;
  return {
    n: N, x, y, vx, vy, angVel,
    step() {
      for (let i = 0; i < N; i++) {
        const xi = x[i], yi = y[i], vxi = vx[i], vyi = vy[i];
        const sp = Math.hypot(vxi, vyi) || 1, hx = vxi / sp, hy = vyi / sp;
        let sx = 0, sy = 0, sc = 0, ax = 0, ay = 0, cx = 0, cy = 0, cnt = 0;
        for (let j = 0; j < N; j++) {
          if (j === i) continue;
          const dx = x[j] - xi, dy = y[j] - yi, d2 = dx * dx + dy * dy;
          if (d2 >= R2 || d2 < 1e-8) continue;
          const d = Math.sqrt(d2);
          if (d2 < sepR2) {
            const push = (1 - d / sepR) / d;
            sx -= dx * push; sy -= dy * push; sc++;
          }
          if ((dx * hx + dy * hy) / d >= cosFov) {
            cnt++; ax += vx[j]; ay += vy[j]; cx += dx; cy += dy;
          }
        }
        let tfx = 0, tfy = 0;
        if (sep && sc > 0) {
          const [ux, uy] = capVec2(sx * c.wSep, sy * c.wSep, c.maxSepF);
          tfx += ux; tfy += uy;
        }
        let sfx = 0, sfy = 0;
        if (ali && cnt > 0) { sfx += (ax / cnt - vxi) * c.wAli; sfy += (ay / cnt - vyi) * c.wAli; }
        if (coh && cnt > 0) { sfx += (cx / cnt / R) * c.wCoh; sfy += (cy / cnt / R) * c.wCoh; }
        const [ux, uy] = capVec2(sfx, sfy, c.maxF);
        fx[i] = tfx + ux; fy[i] = tfy + uy;
      }
      for (let i = 0; i < N; i++) {
        const oldAng = Math.atan2(vy[i], vx[i]);
        let ux = vx[i] + fx[i], uy = vy[i] + fy[i];
        if (c.noise > 0) {
          const a = (g() - 0.5) * 2 * c.noise, ca = Math.cos(a), sa = Math.sin(a);
          const tx = ux * ca - uy * sa; uy = ux * sa + uy * ca; ux = tx;
        }
        const sp = Math.hypot(ux, uy) || 1;
        let nsp = sp + (c.vCruise - sp) * c.damp;
        nsp = Math.max(c.vmin, Math.min(c.vmax, nsp));
        vx[i] = (ux / sp) * nsp; vy[i] = (uy / sp) * nsp;
        x[i] += vx[i]; y[i] += vy[i];
        let da = Math.atan2(vy[i], vx[i]) - oldAng;
        if (da > Math.PI) da -= tau; else if (da < -Math.PI) da += tau;
        angVel[i] = angVel[i] * 0.86 + da * 0.14;
      }
    },
  };
}
function ensureRuleLanes() {
  if (ruleLanes) return ruleLanes;
  ruleLanes = RULE_FLAGS.map(flags => {
    const f = makeRuleFlock(flags), frames = [];
    for (let i = 0; i < RULE_FRAMES; i++) {
      frames.push({
        n: f.n,
        x: Float32Array.from(f.x),
        y: Float32Array.from(f.y),
        vx: Float32Array.from(f.vx),
        vy: Float32Array.from(f.vy),
        angVel: Float32Array.from(f.angVel),
      });
      f.step();
    }
    return frames;
  });
  return ruleLanes;
}
export function rulesReady() {
  if (!ruleLanesPromise) ruleLanesPromise = new Promise(done => { ensureRuleLanes(); done(); });
  return ruleLanesPromise;
}
function sampleRule(k, elapsed) {
  const frames = ensureRuleLanes()[k];
  const frame = Math.min(frames.length - 1, Math.max(0, elapsed * RULE_FPS));
  const lo = Math.floor(frame), hi = Math.min(lo + 1, frames.length - 1), u = frame - lo;
  const a = frames[lo];
  if (u <= 1e-9) return a;
  const b = frames[hi], n = a.n;
  const x = new Float32Array(n), y = new Float32Array(n), vx = new Float32Array(n), vy = new Float32Array(n), angVel = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    x[i] = a.x[i] + (b.x[i] - a.x[i]) * u;
    y[i] = a.y[i] + (b.y[i] - a.y[i]) * u;
    vx[i] = a.vx[i] + (b.vx[i] - a.vx[i]) * u;
    vy[i] = a.vy[i] + (b.vy[i] - a.vy[i]) * u;
    angVel[i] = a.angVel[i] + (b.angVel[i] - a.angVel[i]) * u;
  }
  return {n, x, y, vx, vy, angVel};
}
function resultFlock(g, p, k, elapsed, age, left, right, center, height, solo = false, t = 0) {
  const w = right - left, halfW = w / 2;
  g.save(); g.beginPath(); g.rect(left, center - height / 2, w, height); g.clip();
  const simElapsed = solo ? elapsed * 0.72 : elapsed;
  const f = sampleRule(k, simElapsed);
  const sc = solo ? w / 860 : Math.min(w / RULE_CFG.viewW, height / RULE_CFG.viewH);
  const [mx, my] = centroid(f);
  const ox = left + halfW - mx * sc;
  const oy = center - my * sc;
  if (simElapsed > 0.04) {
    const lags = [0.06, 0.13, 0.21];
    const past = lags.map(dt => sampleRule(k, Math.max(0, simElapsed - dt)));
    g.save();
    g.lineCap = 'round';
    g.lineWidth = solo ? 1.15 : 0.9;
    g.strokeStyle = 'rgba(75,80,84,.14)';
    g.beginPath();
    for (let i = 0; i < f.n; i++) {
      const x0 = ox + f.x[i] * sc, y0 = oy + f.y[i] * sc;
      if (x0 < left - 30 || y0 < center - height / 2 - 30 || x0 > right + 30 || y0 > center + height / 2 + 30) continue;
      g.moveTo(x0, y0);
      for (let s = 0; s < past.length; s++) g.lineTo(ox + past[s].x[i] * sc, oy + past[s].y[i] * sc);
    }
    g.stroke();
    g.restore();
  }
  for (let i = 0; i < f.n; i++) {
    const x = ox + f.x[i] * sc, y = oy + f.y[i] * sc;
    if (x < left - 26 || y < center - height / 2 - 26 || x > right + 26 || y > center + height / 2 + 26) continue;
    const a = Math.atan2(f.vy[i], f.vx[i]);
    const depth = (i * 53 % 31) / 30;
    const bSize = solo ? 5.6 + 2.2 * depth : 3.4 + 1.5 * depth;
    const tilt = Math.max(-0.75, Math.min(0.75, f.angVel[i] * 10));
    bird(g, x, y, a, bSize, depth < .32 ? '#6c7176' : ink, flap(simElapsed, i), wingBank(simElapsed, i), tilt);
  }
  g.restore();
}
function comparisons(g, t, p, last) {
  const n = last + 1, top = n === 1 ? 275 : 154, bottom = n === 1 ? 977 : 1130, band = (bottom - top) / n;
  const age = Math.min(1, Math.max(0, (t - detailEnd[last]) / (resultEnd[last] - detailEnd[last])));
  const elapsed = Math.max(0, t - detailEnd[last]);
  if (n === 1) {
    resultFlock(g, p, 0, elapsed, age, 0, 1080, 615, 1230, true, t);
    return;
  }
  for (let k = 0; k < n; k++) {
    const y = top + band * (k + .5);
    if (k > 0) stroke(g, 63, top + k * band, 1016, top + k * band, '#bfc2c2', 1.35);
    const demoTime = mix(.12, detailEnd[k] - ruleStart[k] - .15, age);
    g.save(); g.beginPath(); g.rect(44, y - band * .5 + 10, 417, band - 20); g.clip();
    const scale = .399;
    g.translate(45, y - 10); g.scale(scale, scale); g.translate(0, -593);
    drawStudy(g, p, k, demoTime);
    g.restore();
    const code = switchName.slice(0, k + 1).join(' + ');
    text(g, code, 256, y + Math.min(111, band * .31), 29, {font: 'mono', weight: 500, align: 'center', color: '#51565a'});
    resultFlock(g, p, k, elapsed, age, 485, 1041, y, Math.min(band - 18, 552));
  }
}
// experiment 段（不含终端卡片；本批窗口从对照本身开始）。
export function experiment(g, p, t, k) {
  studio(g);
  const studyIn = k === 0 ? ramp(t, 35.32, 35.65) : 1;
  const turn = ramp(t, detailEnd[k] - .32, detailEnd[k] + .32);
  if (turn < 1) {
    g.save(); g.globalAlpha *= (1 - turn) * studyIn; ruleDetail(g, p, t, k); g.restore();
  }
  if (turn > 0) {
    g.save(); g.globalAlpha *= turn; comparisons(g, t, p, k); g.restore();
  }
}
