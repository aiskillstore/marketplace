// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
// 负片胶卷（src/film-field.js negative()/cineFilm()/getGrainOverlay()）：
// 每格是同一群鸟不同瞬间的高速连拍，颗粒为固定 LCG 种子的离屏缓存。
import {sampleField} from './tracks.js';
import {bird, stroke, ink, accent, tau, flap, wingBank} from './draw.js';

const negatives = new Map(), cellW = 400, cellH = 355, pitch = 419;
let grainOverlay = null;
function getGrainOverlay(doc) {
  if (grainOverlay) return grainOverlay;
  const c = doc.createElement('canvas');
  c.width = cellW; c.height = cellH;
  const gg = c.getContext('2d');
  // 固定 LCG 种子 9327（原工程一致），颗粒可复现。
  let seed = 9327;
  const next = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  gg.fillStyle = 'rgba(33,36,38,.095)';
  for (let j = 0; j < 3900; j++) gg.fillRect(next() * cellW, next() * cellH, 1.2, 1);
  grainOverlay = c;
  return c;
}
const photographed = i => i % 11 < 4;
let filmLead = -1;
function negative(frame, doc) {
  if (negatives.has(frame)) return negatives.get(frame);
  const shot = 10.55 + frame * .78;
  const f = sampleField(shot), roll = -.65, cs = Math.cos(roll), sn = Math.sin(roll);
  const ids = [];
  if (filmLead < 0) {
    const enter = sampleField(11.805);
    let evx = 0, evy = 0, enterFront = -1, enterAhead = -Infinity;
    for (let i = 0; i < enter.n; i++) if (photographed(i)) { evx += enter.vx[i]; evy += enter.vy[i]; }
    for (let i = 0; i < enter.n; i++) if (photographed(i)) {
      const s = enter.x[i] * evx + enter.y[i] * evy;
      if (s > enterAhead) { enterAhead = s; enterFront = i; }
    }
    filmLead = enterFront;
  }
  for (let i = 0; i < f.n; i++) if (photographed(i)) ids.push(i);
  const star = filmLead >= 0 ? filmLead : ids[0];
  const distance = i => (f.x[i] - f.x[star]) ** 2 + (f.y[i] - f.y[star]) ** 2;
  ids.sort((a, b) => distance(a) - distance(b));
  const canvas = doc.createElement('canvas');
  canvas.width = cellW; canvas.height = cellH;
  const g = canvas.getContext('2d');
  const emulsion = g.createLinearGradient(55, 0, 310, cellH);
  emulsion.addColorStop(0, '#e5e6e4'); emulsion.addColorStop(.50, '#c5c8c8'); emulsion.addColorStop(1, '#95999d');
  g.fillStyle = emulsion; g.fillRect(0, 0, cellW, cellH);
  const nearest = ids.slice(0, 22);
  let svx = 0, svy = 0, front = -1, ahead = -Infinity;
  for (const i of nearest) { svx += f.vx[i]; svy += f.vy[i]; }
  for (const i of nearest) {
    const s = f.x[i] * svx + f.y[i] * svy;
    if (s > ahead) { ahead = s; front = i; }
  }
  nearest.reverse();
  const zoom = 4.4;
  for (const i of nearest) {
    const dx = f.x[i] - f.x[star], dy = f.y[i] - f.y[star];
    const x = 308 + (dx * cs - dy * sn) * zoom, y = 151 + (dx * sn + dy * cs) * zoom;
    bird(g, x, y, Math.atan2(f.vy[i], f.vx[i]) + roll, i === front ? 24 : 15 + (i % 7) * .9, i === front ? accent : ink, flap(shot, i), wingBank(shot, i));
  }
  g.save();
  if (frame & 1) { g.translate(cellW, 0); g.scale(-1, 1); }
  if (frame & 2) { g.translate(0, cellH); g.scale(1, -1); }
  g.drawImage(getGrainOverlay(doc), 0, 0);
  g.restore();
  negatives.set(frame, canvas);
  return canvas;
}
export function cineFilm(g, t, doc) {
  const u = t - 11.805;
  const ramp = v => { const k = Math.min(1, Math.max(0, v)); return k * k * (3 - 2 * k); };
  const enterS = ramp(u / .32), exitS = ramp((t - 16.22) / .62);
  if (enterS === 0 || exitS === 1) return;
  g.save(); g.globalAlpha = enterS * (1 - exitS);
  const stage = g.createRadialGradient(500, 550, 80, 510, 590, 900);
  stage.addColorStop(0, '#404449'); stage.addColorStop(.53, '#23262a'); stage.addColorStop(1, '#101216');
  g.fillStyle = stage; g.fillRect(0, 0, 1080, 1440);
  g.restore();
  const scroll = 102 + u * 560 + 520 * ramp((t - 14.0) / 2.6);
  const angle = -.199 + .015 * Math.sin(.83 * u);
  g.save(); g.translate(540, 601 + (1 - enterS) * 850 - exitS * 1030); g.rotate(angle);
  const lo = Math.floor((scroll - 830) / pitch), hi = Math.ceil((scroll + 830) / pitch);
  const top = -243, bottom = 243, start = lo * pitch - scroll, end = (hi + 1) * pitch - scroll;
  g.save(); g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 29; g.shadowOffsetY = 20;
  g.beginPath(); g.rect(start, top, end - start, bottom - top);
  for (let j = lo; j <= hi; j++) {
    const x = j * pitch - scroll;
    for (let h = 0; h < 7; h++) for (const yy of [top + 13, bottom - 39]) g.roundRect(x + h * pitch / 7 + 14, yy, 28, 25, 3);
  }
  g.fillStyle = '#303438'; g.fill('evenodd'); g.restore();
  stroke(g, start, top + 1, end, top + 1, '#8a8e91', 2);
  stroke(g, start, bottom - 1, end, bottom - 1, '#545a5e', 2);
  for (let k = lo; k <= hi; k++) {
    const x = k * pitch - scroll;
    if (x > 830 || x + pitch < -830) continue;
    g.fillStyle = '#171a1d'; g.fillRect(x + 5, -188, cellW + 8, 376);
    g.drawImage(negative(k, doc), x + 9, -cellH / 2, cellW, cellH);
    if (k > 0 && k % 2 === 1) {
      stroke(g, x + 25, 191, x + 60, 191, accent, 3.2);
    }
  }
  g.restore();
}
export function cineReset() { negatives.clear(); filmLead = -1; grainOverlay = null; }
