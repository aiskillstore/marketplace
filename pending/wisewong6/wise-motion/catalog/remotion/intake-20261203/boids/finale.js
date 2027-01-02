// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
// 终章（src/film-finale.js）：巨鸟-云-太阳与鲸鱼剪影的群体变形、星盘组织与节点交接、
// 肖像裂解成群鸟的告别。位置来自烘焙轨迹（sampleField）；轮廓为固定 Path2D，点位按
// 条带排序分配；微摆、太阳旋转与光点循环都是解析式。三连图标与告别文字按确认范围不收。
import {sampleField} from './tracks.js';
import {bird, text, mix, clamp} from './draw.js';

const TAU = Math.PI * 2;
const ink = '#090909';
const paper = '#ececea';
const signalOrange = '#df8c67';
const ease = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const frac = v => v - Math.floor(v);
const seed = n => frac(Math.sin(n * 71.47 + 0.36) * 76239.38);

const hex = [];
for (let row = -2; row <= 2; row++) {
  for (let col = -2; col <= 2; col++) {
    if (Math.abs(row + col) > 2) continue;
    hex.push({row, col, x: (col + row * 0.5) * 175, y: row * 152});
  }
}
export const center = hex.findIndex(n => !n.row && !n.col);
function line(g, x, y, xx, yy, color, width) {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(xx, yy);
  g.stroke();
}
function ellipse(g, x, y, rx, ry, color, thickness = 0) {
  if (rx <= 0 || ry <= 0) return;
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, TAU);
  if (thickness) {
    g.strokeStyle = color;
    g.lineWidth = thickness;
    g.stroke();
  } else {
    g.fillStyle = color;
    g.fill();
  }
}

export function machine(t) {
  const u = t - 185;
  const angle = -0.3 + Math.sin(u * 0.13) * 0.17;
  const tilt = 0.66 + 0.045 * Math.cos(u * 0.37);
  return hex.map((node, i) => {
    const x = node.x * Math.cos(angle) - node.y * Math.sin(angle);
    const z = node.x * Math.sin(angle) + node.y * Math.cos(angle);
    return {
      x: 537 + x * 1.08,
      y: 737 + z * tilt,
      z,
      h: i === center ? 28 : 18 + 7 * Math.sin(i * 0.7),
    };
  });
}

function cylinder(g, x, y, rx, ry, h, outline, face = ink) {
  g.fillStyle = ink;
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, Math.PI);
  g.lineTo(x - rx, y - h);
  g.ellipse(x, y - h, rx, ry, 0, Math.PI, 0, true);
  g.closePath();
  g.fill();
  g.strokeStyle = outline;
  g.lineWidth = rx > 60 ? 1.9 : 2.2;
  g.stroke();
  ellipse(g, x, y - h, rx, ry, face);
  ellipse(g, x, y - h, rx, ry, outline, g.lineWidth);
}

function travelDot(g, p, q, f, col, width) {
  const after = Math.min(1, f + 0.105);
  line(g, mix(p.x, q.x, f), mix(p.y, q.y, f), mix(p.x, q.x, after),
    mix(p.y, q.y, after), col, width);
}

export function organization(g, t, pts, arrival) {
  const hub = pts[center];
  const floorY = hub.y + 47;
  const platter = 412 * ease(208, 210.45, t);
  const rx = platter, ry = platter * 0.68;
  if (platter > 1) {
    cylinder(g, hub.x, floorY + 11, rx, ry, 12, '#a6a5a2');
    for (const factor of [0.4, 0.72, 0.97]) {
      ellipse(g, hub.x, floorY, rx * factor, ry * factor, '#555555', 1.2);
    }
    ellipse(g, hub.x, floorY, rx, ry, '#cfcfcd', 2.15);
    for (let i = 0; i < 60; i++) {
      const a = i / 60 * TAU + 0.03 * Math.sin(t * 0.5);
      const inner = i % 5 ? 0.972 : 0.948;
      line(g, hub.x + rx * Math.cos(a) * inner,
        floorY + ry * Math.sin(a) * inner,
        hub.x + rx * Math.cos(a), floorY + ry * Math.sin(a),
        i % 5 ? '#505050' : '#adadad', i % 5 ? 1 : 1.5);
    }
  }
  function spokeRim(dx, dy) {
    const ex = 0, ey = hub.y - floorY;
    const A = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry);
    const B = 2 * ex * dx / (rx * rx) + 2 * ey * dy / (ry * ry);
    const C = (ex * ex) / (rx * rx) + (ey * ey) / (ry * ry) - 1;
    const disc = B * B - 4 * A * C;
    if (rx < 2 || A < 1e-8 || disc < 0) return null;
    const s = Math.sqrt(disc);
    const t1 = (-B + s) / (2 * A), t2 = (-B - s) / (2 * A);
    const u = Math.max(t1, t2);
    if (!(u > 0)) return null;
    return {x: hub.x + u * dx, y: hub.y + u * dy};
  }
  g.lineCap = 'round';
  g.save();
  g.globalAlpha *= arrival;
  for (const [i, node] of pts.entries()) {
    if (i === center) continue;
    const delay = (i % 18) * 0.022;
    const grow = ease(209.40 + delay, 210.82, t);
    const dx = node.x - hub.x, dy = node.y - hub.y;
    const rim = platter > 1 ? spokeRim(dx, dy) : null;
    const end = rim || node;
    line(g, hub.x, hub.y, mix(hub.x, end.x, grow), mix(hub.y, end.y, grow), '#8c8c8c', 1.9);
    if (grow > 0.12) {
      const f = frac(t * (0.67 + i % 3 * 0.12) + i * 0.181);
      travelDot(g, {x: hub.x, y: hub.y}, end, f, signalOrange, 3);
    }
  }
  g.restore();
  const order = pts.map((_, i) => i).sort((a, b) => pts[a].z - pts[b].z);
  for (const i of order) {
    const q = pts[i];
    const r = (i === center ? 59 : 16) * arrival;
    if (r < 0.3) continue;
    cylinder(g, q.x, q.y, r, r * 0.57, q.h * arrival, paper);
    if (i === center) {
      for (let k = 0; k < 2; k++) {
        const top = q.y - q.h * arrival - (k + 1) * 11 * arrival;
        const rx2 = r * (0.88 - 0.009 * k);
        cylinder(g, q.x, top, rx2, rx2 * 0.51, 6.2 * arrival, paper);
        const ang = t * 2.7 + k * 1.45;
        line(g, q.x + rx2 * 0.22 * Math.cos(ang), top - 6.2 * arrival + rx2 * 0.11 * Math.sin(ang),
          q.x + rx2 * 0.8 * Math.cos(ang), top - 6.2 * arrival + rx2 * 0.4 * Math.sin(ang), paper, 1.7);
      }
    } else {
      ellipse(g, q.x, q.y - q.h * arrival, r * 0.32, r * 0.18, '#858585');
    }
  }
}

function lens(f, t) {
  let cx = 0, cy = 0;
  for (let i = 0; i < f.n; i++) { cx += f.x[i]; cy += f.y[i]; }
  const settle = ease(206.5, 209.6, t);
  cx = cx / f.n * mix(0.81, 1, settle);
  cy = cy / f.n * mix(0.81, 1, settle);
  const local = ease(191.18, 192.25, t) * (1 - ease(196.2, 197.4, t));
  if (f.focus >= 0) {
    cx = mix(cx, f.x[f.focus], local);
    cy = mix(cy, f.y[f.focus], local);
  }
  const z = mix(mix(2.22, 1.64, settle), 15.8, local);
  return {cx, cy, z, local, x: i => 540 + (f.x[i] - cx) * z,
    y: i => 632 + (f.y[i] - cy) * z};
}

function nearest(f, id, count) {
  const ids = new Int32Array(count).fill(-1);
  const distances = new Float64Array(count).fill(Infinity);
  for (let i = 0; i < f.n; i++) {
    if (i === id) continue;
    const dx = f.x[i] - f.x[id], dy = f.y[i] - f.y[id];
    const squared = dx * dx + dy * dy;
    if (squared >= distances[count - 1]) continue;
    let k = count - 1;
    while (k && squared < distances[k - 1]) {
      distances[k] = distances[k - 1]; ids[k] = ids[k - 1]; k--;
    }
    ids[k] = i; distances[k] = squared;
  }
  return ids;
}

function waveLinks(g, t, f, cam, opacity) {
  const show = opacity * ease(197.35, 198.35, t) * (1 - ease(205.35, 207.0, t));
  if (!show) return;
  g.save();
  for (let i = 0; i < f.n; i += 8) {
    const heat = f.wave[i];
    const x = cam.x(i), y = cam.y(i);
    const peers = nearest(f, i, 4);
    g.globalAlpha = show * (0.25 + 0.74 * heat);
    g.strokeStyle = heat > 0.10 ? signalOrange : '#adadad';
    g.lineWidth = 1.05 + heat * 2.7;
    g.beginPath();
    for (const j of peers) { g.moveTo(x, y); g.lineTo(cam.x(j), cam.y(j)); }
    g.stroke();
  }
  g.restore();
}

let stationBirds;
export function selectStations() {
  if (stationBirds) return stationBirds;
  const f = sampleField(209.6), cam = lens(f, 209.6);
  const selected = new Set();
  const frozenMachine = machine(211.6);
  const ids = frozenMachine.map(node => {
    const targetX = 540 + (node.x - 540) * 0.85;
    const targetY = 632 + (node.y - 737) * 1.1;
    let best = -1, minimum = Infinity;
    for (let i = 0; i < f.n; i++) {
      if (selected.has(i)) continue;
      const dx = cam.x(i) - targetX, dy = cam.y(i) - targetY;
      const distance = dx * dx + dy * dy;
      if (distance < minimum) { minimum = distance; best = i; }
    }
    selected.add(best);
    return best;
  });
  stationBirds = {ids, selected};
  return stationBirds;
}

// 剪影研究：巨鸟（185.15 起）→ 云（186.95）→ 十二道光芒的太阳（188.75）；鲸鱼（202.04 起）。
// Path2D 在首次绘制时构建（登记环境无需 DOM 绘图能力）；路径数据逐字取自原工程。
const STUDY_DEFS = [
  {
    start: 185.15, formed: 186.18,
    cloudStart: 186.95, cloudEnd: 187.92,
    sunStart: 188.75, sunEnd: 189.78,
    leave: 190.88, end: 191.26,
    path: 'M498 147 Q496 119 509 111 Q522 116 526 147 L540 183 Q588 183 653 149 Q788 98 976 34 Q938 78 853 128 L930 96 Q911 123 819 178 L891 150 Q844 197 763 228 L827 210 Q773 252 681 277 Q612 294 554 288 Q538 318 529 343 L549 420 L521 406 L511 431 L499 406 L471 423 L488 340 Q476 318 460 289 Q398 293 329 274 Q221 243 170 206 L238 227 Q147 187 104 144 L180 175 Q106 126 64 86 L143 126 Q69 77 29 32 Q184 86 336 141 Q417 180 475 183 Z',
    cloudPath: 'M215 395 L795 395 C875 395 925 340 915 272 C906 212 848 175 786 184 C764 106 680 62 595 88 C550 38 446 38 400 94 C318 76 236 124 222 204 C148 206 98 256 104 318 C110 368 156 395 215 395 Z',
  },
  {
    start: 202.04, formed: 203.84, leave: 206.31, end: 208.08,
    path: 'M967 232 Q976 218 956 205 C909 175 828 158 738 164 C650 170 593 190 544 196 Q516 182 490 173 Q509 193 499 210 C434 226 349 230 285 208 Q219 186 177 159 Q218 137 249 92 Q197 94 161 130 Q114 75 35 58 Q57 108 119 160 Q84 182 54 218 Q111 215 150 191 C196 251 241 299 307 329 C373 360 449 376 527 375 Q500 426 464 488 Q556 461 628 372 C722 367 809 341 884 302 Q940 272 967 232 Z M910 232 A9 9 0 1 1 891 232 A9 9 0 1 1 910 232 Z M773 301 Q882 287 946 246 Q898 296 788 312 Z',
  },
];
function buildSunPath() {
  const p = new Path2D();
  const cx = 500, cy = 260;
  p.moveTo(cx + 122, cy);
  p.arc(cx, cy, 122, 0, TAU);
  p.closePath();
  const rays = 12;
  for (let k = 0; k < rays; k++) {
    const a = (k / rays) * TAU - Math.PI / 2;
    const ca = Math.cos(a), sa = Math.sin(a);
    const px = -sa, py = ca;
    const rIn = 156, rOut = 268;
    const wIn = 21, wOut = 5.5;
    p.moveTo(cx + ca * rIn - px * wIn, cy + sa * rIn - py * wIn);
    p.lineTo(cx + ca * rIn + px * wIn, cy + sa * rIn + py * wIn);
    p.lineTo(cx + ca * rOut + px * wOut, cy + sa * rOut + py * wOut);
    p.lineTo(cx + ca * rOut - px * wOut, cy + sa * rOut - py * wOut);
    p.closePath();
  }
  return p;
}
let studies = null;
function getStudies() {
  if (!studies) {
    studies = STUDY_DEFS.map(def => ({...def, path: new Path2D(def.path)}));
    studies[0].sunPath = buildSunPath();
    if (studies[0].cloudPath) studies[0].cloudPath = new Path2D(studies[0].cloudPath);
  }
  return studies;
}
let shapeSampler = null;
function getSampler(doc) {
  if (!shapeSampler) shapeSampler = doc.createElement('canvas').getContext('2d');
  return shapeSampler;
}
function samplePathPoints(path, sample, count, sampler, boxW = 1000, boxH = 540) {
  const targets = [];
  for (let k = 1; targets.length < count; k++) {
    const x = frac(k * 0.754877666) * boxW;
    const y = frac(k * 0.569840296) * boxH;
    if (sampler.isPointInPath(path, x, y, 'evenodd')) targets.push({x, y});
  }
  targets.sort((a, b) => a.x - b.x);
  const indices = Array.from({length: count}, (_, i) => i).sort((a, b) => sample.x[a] - sample.x[b]);
  const assigned = Array(count);
  for (let s = 0; s < count; s += 44) {
    const origins = indices.slice(s, s + 44).sort((a, b) => sample.y[a] - sample.y[b]);
    const strip = targets.slice(s, s + 44).sort((a, b) => a.y - b.y);
    origins.forEach((id, i) => { assigned[id] = strip[i]; });
  }
  return assigned;
}
function shapeAssignment(study, count, sampler) {
  if (study.points?.length === count
    && (!study.cloudPath || study.cloudPoints?.length === count)
    && (!study.sunPath || study.sunPoints?.length === count)) {
    return study;
  }
  const sample = sampleField(study.start);
  study.points = samplePathPoints(study.path, sample, count, sampler, 1000, 520);
  if (study.cloudPath) study.cloudPoints = samplePathPoints(study.cloudPath, sample, count, sampler, 1000, 520);
  if (study.sunPath) study.sunPoints = samplePathPoints(study.sunPath, sample, count, sampler, 1000, 540);
  return study;
}
export function assignShapes(doc) {
  const n = sampleField(studies[0].start).n;
  const sampler = getSampler(doc);
  for (const s of getStudies()) shapeAssignment(s, n, sampler);
}

function collectiveShape(f, t, sampler) {
  const study = getStudies().find(s => t > s.start && t < s.end);
  if (!study) return null;
  const isFirst = study === getStudies()[0];
  shapeAssignment(study, f.n, sampler);
  const points = study.points;
  const travel = t - study.start;
  if (isFirst) {
    const w = ease(study.start, study.formed, t);
    const fadeOut = 1 - ease(study.leave, study.end, t);
    const cloudPoints = study.cloudPoints;
    const sunPoints = study.sunPoints;
    const cloudMorph = ease(study.cloudStart, study.cloudEnd, t);
    const sunMorph = ease(study.sunStart, study.sunEnd, t);
    const sunSpin = Math.max(0, t - study.sunStart) * 0.24;
    const sc = Math.cos(sunSpin), ss = Math.sin(sunSpin);
    return {w, fadeOut, sunMorph, point(i) {
      const q = points[i];
      const c = cloudPoints[i];
      const s = sunPoints[i];
      const uB = (q.x - 500) / 500, uC = (c.x - 500) / 500;
      const sway = Math.sin(travel * 1.65 + uB * 1.3);
      const microX = 4.2 * Math.sin(i * 1.9 + t * 1.35);
      const microY = 3.8 * Math.cos(i * 2.3 + t * 1.15);
      const bx = 540 + (q.x - 500) * 0.94 + 10 * Math.sin(travel * 0.88) + microX;
      const by = 620 + (q.y - 235) * 1.05 + 58 * Math.pow(Math.abs(uB), 1.48) * sway + microY;
      const cx = 540 + (c.x - 500) * 0.96 + 14 * Math.sin(travel * 0.72) + microX;
      const cloudDrift = 14 * Math.sin(travel * 0.95 + uC * 1.15);
      const cy = 635 + (c.y - 235) * 1.04 + cloudDrift + microY;
      const sdx = s.x - 500, sdy = s.y - 260;
      const pulse = 1 + 0.025 * Math.sin(travel * 2.1);
      const sx = 540 + (sdx * sc - sdy * ss) * 1.42 * pulse + microX * 0.65;
      const sy = 615 + (sdx * ss + sdy * sc) * 1.42 * pulse + microY * 0.65;
      const x1 = mix(bx, cx, cloudMorph), y1 = mix(by, cy, cloudMorph);
      return [mix(x1, sx, sunMorph), mix(y1, sy, sunMorph)];
    }};
  }
  const w = ease(study.start, study.formed, t) * (1 - ease(study.leave, study.end, t));
  return {w, fadeOut: 1, sunMorph: 0, point(i) {
    const q = points[i];
    const u = (q.x - 500) / 500;
    const sway = Math.sin(travel * 1.65 + u * 1.3);
    const x = 540 + (q.x - 500) * 0.94 + 12 * Math.sin(travel * 0.88) + 5 * Math.sin(i * 1.9 + t * 1.35);
    const gesture = 46 * Math.pow((1 - u) / 2, 2) * sway;
    const y = 630 + (q.y - 257) * 1.12 + gesture - u * 48 + 4.2 * Math.cos(i * 2.3 + t * 1.15);
    return [x, y];
  }};
}

const birdDepth = i => (i * 19 % 31) / 30;
let depthOrder = [];

// 群鸟层：镜头、深度排序绘制、剪影 morph 与暖色反应；stars 盘交接用 selectStations。
export function flock(g, t, p, mechanism, arrival, doc) {
  const f = sampleField(t), cam = lens(f, t);
  const handoff = t >= 208.6 ? selectStations() : null;
  const contacts = handoff ? mechanism.map((node, i) => {
    const id = handoff.ids[i];
    return {...node, x: mix(cam.x(id), node.x, arrival), y: mix(cam.y(id), node.y, arrival)};
  }) : mechanism;
  const shape = collectiveShape(f, t, getSampler(doc));
  const detail = ease(191.22, 191.90, t) * (1 - ease(196.1, 197.15, t));
  const postCutIn = t >= 191.22 ? ease(191.22, 191.62, t) : 1;
  if (depthOrder.length !== f.n) {
    depthOrder = Array.from({length: f.n}, (_, i) => i).sort((a, b) => birdDepth(a) - birdDepth(b));
  }
  const focus = f.focus;
  const peers = detail && focus >= 0 ? new Set(nearest(f, focus, 7)) : null;
  const turn = ease(196.96, 197.38, t) * (1 - ease(200.45, 201.18, t));
  const crowd = 1 - ease(208.9, 210.55, t);
  const revealContacts = ease(208.6, 209.65, t);

  g.save();
  if (shape && shape.sunMorph > 0.02 && shape.fadeOut > 0.01) {
    const sunGlow = shape.sunMorph * shape.w * shape.fadeOut;
    const halo = g.createRadialGradient(540, 615, 40, 540, 615, 420);
    halo.addColorStop(0, `rgba(223,140,103,${(0.20 * sunGlow).toFixed(3)})`);
    halo.addColorStop(0.55, `rgba(223,140,103,${(0.07 * sunGlow).toFixed(3)})`);
    halo.addColorStop(1, 'rgba(223,140,103,0)');
    g.fillStyle = halo;
    g.fillRect(0, 0, 1080, 1440);
  }
  waveLinks(g, t, f, cam, 1 - (shape?.w || 0));
  if (peers) {
    g.globalAlpha = detail * 0.88;
    for (const i of peers) {
      line(g, cam.x(focus), cam.y(focus), cam.x(i), cam.y(i), paper, 1.9);
    }
  }
  function draw(i, x, y, selected) {
    if (shape) {
      const [sx, sy] = shape.point(i);
      x = mix(x, sx, shape.w); y = mix(y, sy, shape.w);
    }
    if (x < -30 || x > 1110 || y < -30 || y > 1206) return;
    const central = peers && (i === focus || peers.has(i));
    const source = i === f.src && turn > 0.04;
    const depth = birdDepth(i);
    const heat = f.wave[i];
    const sunWarm = shape && shape.sunMorph > 0.35 && depth > 0.62;
    const grey = sunWarm ? '#f3dfc6' : (central || depth > 0.75 ? paper : depth > 0.43 ? '#c4c4c2' : '#a7a7a7');
    const active = (central && i === focus) || source || heat > 0.11 || (selected && revealContacts > 0.55)
      || (shape && shape.sunMorph > 0.55 && depth > 0.88);
    const color = active ? signalOrange : grey;
    let alpha = selected ? 1 - ease(0.33, 0.83, arrival) : crowd;
    if (shape) alpha *= shape.fadeOut;
    else alpha *= postCutIn;
    if (!central && !selected && !source) {
      const lightFloor = 0.19 + 0.26 * (shape?.w || 0);
      const lighting = lightFloor + (1 - lightFloor) * ease(0.56, 0.94, depth);
      alpha *= Math.max(lighting, heat * 0.88) * (1 - 0.91 * detail);
    }
    if (alpha < 0.002) return;
    g.globalAlpha = alpha;
    const wideWings = (1.35 + 2.95 * depth) * (1 - cam.local);
    const localScale = central ? (i === focus ? 1.12 : 0.86) : 1 - 0.23 * detail;
    const normalSize = cam.z * (1.18 + depth * 0.48) * localScale + wideWings + heat * 2;
    const scale = selected ? mix(normalSize, 10.6, revealContacts) : normalSize;
    bird(g, x, y, Math.atan2(f.vy[i], f.vx[i]), scale, color,
      Math.sin(t * (5.5 + i % 11 * 0.23) + i * 2.37), Math.sin(i * 0.8 + t) * 0.25);
  }
  if (crowd > 0.001) {
    for (const i of depthOrder) {
      if (handoff?.selected.has(i) || peers && (i === focus || peers.has(i))) continue;
      draw(i, cam.x(i), cam.y(i), false);
    }
  }
  if (peers) {
    const isolate = ease(191.46, 191.98, t) * (1 - ease(192.75, 193.58, t));
    if (isolate > 0) {
      g.globalAlpha = isolate * 0.72;
      ellipse(g, cam.x(focus), cam.y(focus), 30, 30, signalOrange, 1.5);
    }
    for (const i of peers) draw(i, cam.x(i), cam.y(i), false);
    draw(focus, cam.x(focus), cam.y(focus), false);
  }
  if (handoff) {
    for (const [i, id] of handoff.ids.entries()) draw(id, contacts[i].x, contacts[i].y, true);
  }
  if (f.src >= 0 && turn > 0) {
    const x = cam.x(f.src), y = cam.y(f.src);
    g.globalAlpha = turn;
    ellipse(g, x, y, 17, 17, signalOrange, 2.2);
    const pulse = ease(198.64, 199.5, t);
    if (pulse > 0 && pulse < 1) {
      g.globalAlpha *= 1 - pulse;
      ellipse(g, x, y, 17 + 48 * pulse, 17 + 48 * pulse, signalOrange, 2);
    }
  }
  g.restore();
  return contacts;
}

// 肖像告别：单张黑帽原画按三条波前裂解成带原色素的小鸟，列队飞离；起点与颜色取自原画。
export const portraitImages = ['wise-outro.webp'];
const portraitWidth = 480, portraitHeight = 516;
const spriteSide = 160, spriteWorld = 92, atlasColumns = 20;
const portraitX = 541, portraitY = 593;
let atRest = null;
function getAtRest() {
  return atRest ||= new Path2D('M1.28 -.045 L.89 -.14 Q.62 -.48 .35 -.24 Q.12 -.99 -.13 -1.19 L-.84 -1.72 Q-.60 -1.20 -.48 -.96 L-.58 -1.02 Q-.54 -.62 -.35 -.17 L-.98 -.18 L-.95 0 L-1 .16 L-.37 .15 Q-.54 .7 -.68 1.04 L-.56 .92 L-.91 1.59 Q-.01 1.20 .31 .28 Q.7 .27 .91 .045 Z');
}
// 采样表为构建期从原画提取的 5 字节/点（u、v、RGB）固定数据。
const portraitPoints = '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';
let atlas, flockPortrait, portraitReady = false;
let matte, mattePixels, releaseMap, remaining;
let firstRelease = Infinity, lastRelease = -Infinity;
let portraitImage = null;

function releaseTime(u, v) {
  const rimU = clamp(u, 0.22, 0.78);
  const brim = 0.18 + 0.13 * Math.pow((rimU - 0.52) / 0.30, 2);
  const fromBrim = 223.91 + 0.41 * (0.8 - rimU)
    + 2.86 * Math.hypot((u - rimU) * 0.91, v - brim);
  const fromEyes = 224.43 + 0.11 * (1 - ease(0.39, 0.57, u))
    + 1.77 * Math.hypot(Math.min(Math.abs(u - 0.39), Math.abs(u - 0.61)), v - 0.45);
  const slope = 0.65 + 0.38 * Math.abs(u - 0.5);
  const fromShoulder = 224.60 + 0.20 * (1 - u) + 1.5 * Math.abs(v - slope);
  const ripple = 0.024 * Math.sin(25 * u + 9 * v) + 0.018 * Math.sin(17 * v - 13 * u);
  return Math.min(fromBrim, fromEyes, fromShoulder) + 0.045 + ripple;
}
function buildReleaseMatte(doc) {
  matte = doc.createElement('canvas');
  matte.width = portraitWidth / 2; matte.height = portraitHeight / 2;
  const ctx = matte.getContext('2d');
  mattePixels = ctx.createImageData(matte.width, matte.height);
  mattePixels.data.fill(255);
  releaseMap = new Float32Array(matte.width * matte.height);
  for (let y = 0; y < matte.height; y++) {
    for (let x = 0; x < matte.width; x++) {
      const t = releaseTime((x + 0.5) / matte.width, (y + 0.5) / matte.height);
      releaseMap[y * matte.width + x] = t;
      firstRelease = Math.min(firstRelease, t);
      lastRelease = Math.max(lastRelease, t);
    }
  }
  remaining = doc.createElement('canvas');
  remaining.width = portraitImage.naturalWidth; remaining.height = portraitImage.naturalHeight;
}
export function buildPortrait(doc, image) {
  if (portraitReady) return;
  portraitImage = image;
  const bytes = Uint8Array.from(atob(portraitPoints), c => c.charCodeAt(0));
  const count = bytes.length / 5, pixelRatio = spriteSide / spriteWorld;
  atlas = doc.createElement('canvas');
  atlas.width = spriteSide * atlasColumns;
  atlas.height = spriteSide * Math.ceil(count / atlasColumns);
  const grid = atlas.getContext('2d');
  buildReleaseMatte(doc);
  flockPortrait = [];
  for (let i = 0; i < count; i++) {
    const u = bytes[5 * i] / 255, v = bytes[5 * i + 1] / 255;
    const x = u * portraitWidth, y = v * portraitHeight;
    const depth = seed(i + 34), phase = seed(i + 116);
    const size = 23 + 3.8 * depth;
    const angle = -0.48 + (phase - 0.5) * 1.32;
    const sx = (i % atlasColumns) * spriteSide, sy = Math.floor(i / atlasColumns) * spriteSide;
    grid.save();
    grid.translate(sx + spriteSide / 2, sy + spriteSide / 2);
    grid.scale(pixelRatio, pixelRatio);
    grid.rotate(angle); grid.scale(size, size);
    grid.clip(getAtRest());
    grid.setTransform(pixelRatio, 0, 0, pixelRatio, sx + spriteSide / 2 - x * pixelRatio, sy + spriteSide / 2 - y * pixelRatio);
    grid.drawImage(portraitImage, 0, 0, portraitWidth, portraitHeight);
    grid.restore();
    const rgb = [...bytes.slice(5 * i + 2, 5 * i + 5)];
    const light = Math.max(0, (116 - Math.max(...rgb)) / 255) * 0.52;
    const color = 'rgb(' + rgb.map(c => Math.round(c + (255 - c) * light)).join(',') + ')';
    flockPortrait.push({x, y, sx, sy, angle, size, depth, phase, color,
      launch: releaseTime(u, v) + (phase - 0.5) * 0.033, duration: 1.13 + depth * 0.31});
  }
  portraitReady = true;
}
export function portraitReadyState() { return portraitReady; }

function drawMember(g, b, t, p) {
  const u = clamp((t - b.launch) / b.duration);
  if (u <= 0 || u >= 1) return;
  const fromX = portraitX - portraitWidth / 2 + b.x, fromY = portraitY - portraitHeight / 2 + b.y;
  const progress = u * u * (1.6 - 0.6 * u);
  const fan = Math.sin(Math.PI * u) * ease(0, 0.24, u);
  const endX = 1196 + b.depth * 180, endY = 80 + b.phase * 126;
  const lane = (b.phase - 0.5) * 164;
  const x = mix(fromX, endX, progress) + fan * (33 + lane * 0.25);
  const y = mix(fromY, endY, progress) + fan * (-39 + lane);
  if (x > 1130 || y < -49) return;
  const aiming = ease(0, 0.31, u);
  const angle = mix(b.angle, Math.atan2(endY - fromY, endX - fromX), aiming);
  const shrink = mix(1, 0.39 + 0.21 * b.depth, ease(0.04, 0.68, u));
  const flapping = 1 + aiming * 0.20 * Math.sin(u * 23 + b.phase * 12);
  const feather = ease(0.10, 0.34, u);
  g.save();
  if (feather < 1) {
    g.save();
    g.translate(x, y); g.rotate(angle); g.scale(shrink, shrink * flapping); g.rotate(-b.angle);
    g.globalAlpha *= 1 - feather;
    g.drawImage(atlas, b.sx, b.sy, spriteSide, spriteSide,
      -spriteWorld / 2, -spriteWorld / 2, spriteWorld, spriteWorld);
    g.restore();
  }
  if (feather > 0) {
    g.globalAlpha *= feather;
    bird(g, x, y, angle, b.size * shrink, b.color,
      Math.sin(u * 23 + b.phase * 12), 0.22 * Math.sin(u * 7 + b.phase * 3));
  }
  g.restore();
}
function drawOriginal(g, t, reveal) {
  if (t >= lastRelease + 0.16) return;
  let image = portraitImage;
  if (t > firstRelease + 0.045) {
    for (let i = 0; i < releaseMap.length; i++) {
      const elapsed = t - releaseMap[i];
      mattePixels.data[4 * i + 3] = 255 * (1 - ease(0.045, 0.16, elapsed));
    }
    matte.getContext('2d').putImageData(mattePixels, 0, 0);
    const ctx = remaining.getContext('2d');
    ctx.globalCompositeOperation = 'copy';
    ctx.drawImage(portraitImage, 0, 0);
    ctx.globalCompositeOperation = 'destination-in';
    ctx.drawImage(matte, 0, 0, remaining.width, remaining.height);
    image = remaining;
  }
  g.drawImage(image, portraitX - portraitWidth / 2,
    portraitY - portraitHeight / 2 + (1 - reveal) * 17, portraitWidth, portraitHeight);
}
export function drawFarewell(g, t, p) {
  if (t <= 221.95) return;
  const reveal = ease(221.95, 222.54, t);
  g.save();
  g.globalAlpha *= reveal;
  if (t > firstRelease - 0.02) {
    for (const b of flockPortrait) if (t > b.launch) drawMember(g, b, t, p);
  }
  drawOriginal(g, t, reveal);
  g.restore();
}
