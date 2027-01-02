// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
// 开场夕阳鸟群（src/film-field.js sunsetFlight）：转向编队波、边缘鸟闪光与描线、
// 假想飞散，全部按原公式逐帧求值；位置来自烘焙的 30Hz 轨迹（tracks.js）。
import {sampleField} from './tracks.js';
import {openingVisualTime} from './clock.js';
import {bird, bg, stroke, ring, ink, ivory, tau, mix, clamp, ramp, interval, flap, wingBank} from './draw.js';

// 夕阳海面照片：Sebastian Voortman 摄（Pexels，#189349），竖幅裁切与调色为原工程处理。
export const fieldImages = ['sunset-ocean.webp'];

const waveTints = Array.from({length: 25}, (_, i) => {
  const v = i / 24;
  return 'rgb(' + Math.round(mix(23, 255, v)) + ',' + Math.round(mix(25, 242, v)) + ',' + Math.round(mix(28, 223, v)) + ')';
});

// 所有入镜的鸟属于固定深度切片。
const photographed = i => i % 11 < 4;
const openingBird = 132;

// 水平面内的整体转弯：每只鸟携带同一弧线的平移副本，航向变化沿鸟群错峰传递。
const flightStep = 1 / 120, flightStart = -2, flightSpeed = 240;
function bearing(t) {
  return 2.30 - 2.66 * ramp(t, 1.52, 4.26) + 3.20 * ramp(t, 5.18, 7.16);
}
const course = [{x: 0, z: 0}];
for (let i = 1; i <= Math.ceil((11 - flightStart) / flightStep); i++) {
  const theta = bearing(flightStart + (i - .5) * flightStep), last = course[i - 1];
  course.push({x: last.x + flightSpeed * flightStep * Math.cos(theta),
    z: last.z + flightSpeed * flightStep * Math.sin(theta)});
}
function flightAt(t) {
  const n = Math.max(0, Math.min(course.length - 2, (t - flightStart) / flightStep));
  const k = Math.floor(n), f = n - k;
  return {x: mix(course[k].x, course[k + 1].x, f), z: mix(course[k].z, course[k + 1].z, f)};
}
function turningCloud(t, f, mx, my) {
  const middle = flightAt(t);
  return i => {
    const dx = f.x[i] - mx, dy = f.y[i] - my, u = dx / 167, v = dy / 164;
    const depth = .70 * Math.sin(i * 197.31 + 3.4) + .30 * Math.sin(i * 811.53 + .82);
    const phase = t + .63 * u + .10 * v + .035 * depth;
    const path = flightAt(phase), theta = bearing(phase);
    const yawRate = (bearing(phase + .035) - bearing(phase - .035)) / .070;
    const tilt = Math.atan(1.12 * yawRate) / 1.326;
    const side = Math.sin(theta);
    const ridge = 89 * Math.sin(2.82 * u + .64 * t - 1.0);
    const bankWave = Math.sin(Math.PI * ramp(phase, 5.18, 7.16))
      - .64 * Math.sin(Math.PI * ramp(phase, 1.52, 4.26));
    const offset = (u - .22) / .68;
    const shoulder = bankWave * Math.exp(-offset * offset);
    const crossSection = .88 - .29 * Math.abs(tilt);
    const relief = depth * (25 + 18 * Math.abs(side));
    const x = 605 + .36 * middle.x + 2.28 * dx + path.x - middle.x + .13 * dy - 47 * shoulder
      - 76 * ramp(t, 6.12, 7.47);
    const y = 397 - .27 * (middle.z - 1012) + dy * crossSection - .23 * dx + ridge - 91 * shoulder
      - .62 * (path.z - middle.z) + relief;
    return {x, y, tilt, light: clamp(.60 + .30 * depth - .10 * side), depth,
      heading: Math.atan2(-.62 * side, Math.cos(theta))};
  };
}

// 边缘鸟真实路径的短曝光描线（模拟坐标，推拉镜头下保持贴合）。
let turnTrace;
function edgeTrail(g, t, source, screenX, screenY, zoom, offsetX, offsetY) {
  const opacity = interval(t, 17.48, 17.91, 20.07, 20.62);
  if (!opacity || source < 0) return;
  if (!turnTrace) {
    turnTrace = [];
    for (let frame = 501; frame <= 621; frame += 3) {
      const time = frame / 30, sample = sampleField(time);
      turnTrace.push({time, x: sample.x[source], y: sample.y[source]});
    }
  }
  const length = mix(.38, 1.16, ramp(t, 18.18, 19.39));
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath();
  const start = t - length;
  for (let k = 1; k < turnTrace.length; k++) {
    const a = turnTrace[k - 1], b = turnTrace[k];
    if (b.time <= start || a.time >= t) continue;
    if (a.time <= start) {
      const u = clamp((start - a.time) / (b.time - a.time));
      g.moveTo(offsetX + zoom * mix(a.x, b.x, u), offsetY + zoom * mix(a.y, b.y, u));
    }
    if (b.time < t) g.lineTo(offsetX + b.x * zoom, offsetY + b.y * zoom);
  }
  g.lineTo(screenX, screenY);
  g.globalAlpha = opacity * .62; g.strokeStyle = ink; g.lineWidth = 5; g.stroke();
  g.globalAlpha = opacity * .94; g.strokeStyle = ivory; g.lineWidth = 2.5; g.stroke();
  g.restore();
}

// 假想飞散：固定鸟号按排练好的参数曲线演绎「撞开—冲击环—弧线飞散」。
const escapeFlights = [
  {angle: -2.78, reach: 780, lag: .01, curve: .33}, {angle: -.68, reach: 840, lag: 0, curve: -.44},
  {angle: 2.44, reach: 690, lag: .10, curve: -.31}, {angle: .32, reach: 720, lag: .14, curve: .36},
  {angle: -1.53, reach: 510, lag: .18, curve: .27}, {angle: 1.12, reach: 520, lag: .21, curve: -.28},
];
let questionCast;
function questionBirds() {
  if (questionCast) return questionCast;
  const f = sampleField(27.765), focus = f.focus;
  const used = new Set([focus]), cast = [];
  for (let row = 0; row < 9; row++) for (const side of [-1, 1]) {
    const targetX = side * (258 + (row % 3) * 75) + 34 * Math.sin(row * 2.6);
    const targetY = (Math.floor(row / 3) - 1) * 116 + side * 69 + 32 * Math.cos(row * 1.8);
    let id = -1, best = Infinity;
    for (let i = 0; i < f.n; i++) {
      if (used.has(i) || i % 11 >= 9) continue;
      const dx = (f.x[i] - f.x[focus]) * 5.05 - targetX;
      const dy = (f.y[i] - f.y[focus]) * 5.05 - targetY;
      const error = dx * dx + dy * dy;
      if (error < best) { best = error; id = i; }
    }
    used.add(id);
    const flight = escapeFlights[cast.length % escapeFlights.length];
    const speed = Math.hypot(f.vx[id], f.vy[id]) || 1;
    cast.push({id, side, row, x: (f.x[id] - f.x[focus]) * 5.05, y: (f.y[id] - f.y[focus]) * 5.05,
      vx: f.vx[id] / speed, vy: f.vy[id] / speed, angle: flight.angle + .21 * Math.sin(id * .42),
      reach: flight.reach * (.68 + .35 * (id % 13) / 12), lag: flight.lag, curve: flight.curve,
      delay: (row % 3) * .045 + (side > 0 ? .028 : 0), depth: (id * 17 % 31) / 30});
  }
  questionCast = cast;
  return cast;
}
function imaginedFlight(b, t) {
  const squeeze = ramp(t, 27.68 + b.delay, 28.49 + b.delay);
  const rebound = ramp(t, 28.60 + b.delay, 29.20 + b.delay * .3);
  const out = Math.max(0, (t - 29.19 - b.lag - b.delay * .4) / (1.15 + .10 * b.depth));
  const u = clamp(out), tangent = u * u * (1.8 - .8 * u) + 1.2 * Math.max(0, out - 1);
  const arc = Math.sin(squeeze * Math.PI);
  const radius = (32 + 6 * (b.row % 3)) * rebound + b.reach * tangent;
  const angle = b.angle + b.curve * (1 - u);
  const hitX = b.side * (11 + 16 * (b.row % 3));
  const hitY = 34 + 24 * (Math.floor(b.row / 3) - 1) + b.side * 7;
  const glide = t - 27.765;
  return {
    x: mix(b.x + glide * 31 * b.vx, hitX, squeeze) + b.side * (13 + 7 * b.depth) * arc
      + Math.cos(angle) * radius,
    y: mix(b.y + glide * 31 * b.vy, hitY, squeeze) + (b.side * 63 + 14 * (b.row % 3)) * arc
      + Math.sin(angle) * radius * .89,
  };
}
function questionFlights(g, p, t, fx, fy, opacity) {
  const cast = questionBirds();
  g.save(); g.translate(fx, fy); g.lineCap = 'round';
  for (const b of cast) {
    const here = imaginedFlight(b, t);
    const back = imaginedFlight(b, t - .12), speed = Math.hypot(here.x - back.x, here.y - back.y);
    if (speed < 4) continue;
    g.globalAlpha = opacity * (.25 + .45 * b.depth) * clamp(speed / 58);
    g.beginPath();
    for (let j = 0; j <= 7; j++) {
      const q = imaginedFlight(b, t - .155 + .145 * j / 7);
      if (j === 0) g.moveTo(q.x, q.y); else g.lineTo(q.x, q.y);
    }
    g.strokeStyle = b.row % 3 === 0 ? ivory : ink; g.lineWidth = 1.8 + 1.1 * b.depth; g.stroke();
  }
  const impact = ramp(t, 28.47, 28.82);
  if (impact > 0 && impact < 1) {
    g.globalAlpha = opacity * .85 * Math.sin(impact * Math.PI);
    const r = 38 + 107 * impact;
    g.strokeStyle = ivory; g.lineWidth = 3 * (1 - impact) + 1;
    for (const a of [-1.27, 1.95]) {
      g.beginPath(); g.ellipse(0, 31, r, r * .69, -.17, a, a + .77); g.stroke();
    }
  }
  for (const b of cast) {
    const q = imaginedFlight(b, t), past = imaginedFlight(b, t - .035), next = imaginedFlight(b, t + .035);
    const dx = next.x - past.x, dy = next.y - past.y;
    const heading = Math.hypot(dx, dy) > .08 ? Math.atan2(dy, dx) : (t < 28.7 ? Math.atan2(-b.y, -b.x) : b.angle);
    const bank = b.side * (.47 * interval(t, 27.83, 28.2, 28.5, 28.76) + .67 * interval(t, 29.20, 29.55, 29.96, 30.39));
    g.globalAlpha = opacity * (.78 + .22 * b.depth);
    bird(g, q.x, q.y, heading, 14 + 7 * b.depth, ink, flap(t, b.id), wingBank(t, b.id), bank);
  }
  g.restore();
}

function ringBird(g, f, index, point, alpha) {
  if (index < 0 || alpha <= 0) return;
  const [x, y] = point(index);
  g.save(); g.globalAlpha = alpha;
  ring(g, x, y, 24, '#25272a', 8);
  ring(g, x, y, 24, ivory, 3.8);
  g.restore();
}
function centroid(f) {
  let x = 0, y = 0;
  for (let i = 0; i < f.n; i++) { x += f.x[i]; y += f.y[i]; }
  return [x / f.n, y / f.n];
}
function sky(g, t, sunset) {
  const zoom = Math.max(1.012, 1.04 + .045 * Math.cos(t * .11));
  const w = 1080 * zoom, h = 1440 * zoom;
  g.drawImage(sunset, (1080 - w) * .53 + 5 * Math.sin(t * .17), (1440 - h) * .55, w, h);
  const shade = g.createLinearGradient(0, 935, 0, 1440);
  shade.addColorStop(0, 'rgba(13,15,20,0)');
  shade.addColorStop(1, 'rgba(13,15,20,.49)');
  g.fillStyle = shade; g.fillRect(0, 935, 1080, 505);
}

// 主绘制：与原工程 sunsetFlight 相同的相机、曝光与波峰响应；只去掉终端卡片、
// 工作室底与胶卷段（另由 cine.js 承担），字幕不搬。
export function sunsetFlight(g, p, t, sunset) {
  const visT = openingVisualTime(t);
  const f = sampleField(visT), [mx, my] = centroid(f);
  const pull = ramp(visT, .08, 2.55), local = ramp(t, 22.9, 26);
  const focus = f.focus < 0 ? openingBird : f.focus;
  const tracking = interval(visT, 7.63, 8.78, 12.05, 12.7);
  const edge = interval(t, 16.84, 17.62, 21.6, 22.85);
  const roll = mix(.12 * Math.sin(visT * .9) * interval(visT, 1.3, 3, 7.5, 8.0), -.65, tracking);
  const cs = Math.cos(roll), sn = Math.sin(roll);
  const rx = i => f.x[i] * cs - f.y[i] * sn, ry = i => f.x[i] * sn + f.y[i] * cs;
  let vx = mx * .74, vy = my * .70;
  if (f.src >= 0) { vx = mix(vx, f.x[f.src], edge * .39); vy = mix(vy, f.y[f.src], edge * .38); }
  vx = mix(vx, f.x[focus], local); vy = mix(vy, f.y[focus], local);
  const far = 2.48 - 1.13 * ramp(visT, 8.65, 12.1);
  const standardZoom = far + 3.7 * local;
  const followTurn = interval(t, 16.84, 17.48, 19.10, 20.82);
  const z = Math.exp(mix(Math.log(62), Math.log(standardZoom), pull)) * (1 + .98 * followTurn);
  const centerX = 515 - (vx * cs - vy * sn) * z, centerY = 484 - (vx * sn + vy * cs) * z;
  let ox = mix(471, 515 + (rx(openingBird) - (vx * cs - vy * sn)) * standardZoom, pull) - rx(openingBird) * z;
  let oy = mix(487, 484 + (ry(openingBird) - (vx * sn + vy * cs)) * standardZoom, pull) - ry(openingBird) * z;
  let front = -1, frontX = -Infinity;
  if (tracking > 0) {
    for (let i = 0; i < f.n; i++) if (photographed(i) && rx(i) > frontX) { front = i; frontX = rx(i); }
    let wSum = 0, axSum = 0, aySum = 0;
    for (let i = 0; i < f.n; i++) if (photographed(i)) {
      const rxi = rx(i), d = frontX - rxi;
      if (d < 45) { const w = Math.exp(-d / 8.5); wSum += w; axSum += w * rxi; aySum += w * ry(i); }
    }
    const anchorX = wSum > 0 ? axSum / wSum : rx(front), anchorY = wSum > 0 ? aySum / wSum : ry(front);
    ox = mix(centerX, 901 - anchorX * z, tracking);
    oy = mix(centerY, 377 - anchorY * z, tracking);
  }
  if (followTurn > 0 && f.src >= 0) {
    ox = mix(ox, 279 - rx(f.src) * z, followTurn);
    oy = mix(oy, 561 - ry(f.src) * z, followTurn);
  }
  const turnView = interval(visT, 1.10, 2.62, 7.59, 8.78);
  const farLayer = turnView * ramp(visT, 2.04, 3.22);
  const approach = 1 - ramp(visT, 1.12, 2.48);
  const projected = turnView > 0 ? turningCloud(visT, f, mx, my) : null;
  const point = i => [ox + rx(i) * z, oy + ry(i) * z];
  sky(g, visT, sunset);
  g.save(); g.beginPath(); g.rect(0, 0, 1080, 1145); g.clip();
  const peers = local > .01 ? visibleNeighbors(f, focus) : new Set();
  if (edge > 0 && f.src >= 0) {
    const [sourceX, sourceY] = point(f.src);
    edgeTrail(g, t, f.src, sourceX, sourceY, z, ox, oy);
  }
  const [fx, fy] = point(focus);
  const question = interval(t, 27.25, 27.89, 30.50, 31.14);
  const [openingX, openingY] = point(openingBird);
  const extraDepth = ramp(t, 23.02, 25.59);
  function birdAt(i) {
    const nearby = local > .01 && (i === focus || peers.has(i));
    const depthExposure = photographed(i) || nearby || (edge > 0 && i === f.src) ? 1 :
      Math.max(i % 11 === 4 ? .29 * farLayer : 0, i % 11 < 9 ? extraDepth : 0);
    if (depthExposure === 0) return;
    let [x, y] = point(i);
    let perspective = 1, exposure = 1;
    if (approach > 0 && i !== openingBird) {
      const close = i === 815 || i === 1070 || i === 794;
      const layer = (i * 17 % 31) / 30;
      perspective = 1 - approach * (.32 + .22 * layer);
      x = openingX + (x - openingX) * perspective; y = openingY + (y - openingY) * perspective;
      exposure = close ? ramp(visT, .58, .98) : ramp(visT, 1.03 + .60 * layer, 1.67 + .62 * layer);
    }
    if (exposure === 0) return;
    let heading = Math.atan2(f.vy[i], f.vx[i]) + roll;
    let bank = wingBank(visT, i), atmosphere = 1;
    let tilt = i === openingBird ? -.35 * interval(visT, -.20, .08, 1.2, 2.3) : 0;
    let farSize = 1;
    if (projected) {
      const pose = projected(i);
      x = mix(x, pose.x, turnView); y = mix(y, pose.y, turnView);
      const turn = pose.heading - heading;
      heading += turnView * Math.atan2(Math.sin(turn), Math.cos(turn));
      tilt = mix(tilt, pose.tilt, turnView);
      bank *= 1 - turnView;
      atmosphere = mix(1, .65 + .35 * pose.light, turnView);
      farSize = mix(1, .82 + .19 * (pose.depth + 1) / 2, turnView);
    }
    const depth = (i * 17 % 31) / 30;
    const sizeWide = 5.15 + 2.15 * depth;
    let size = sizeWide * z / standardZoom * farSize * perspective;
    const wave = f.wave[i];
    const crest = edge * ramp(wave, .37, .82);
    if (edge > 0) {
      tilt += edge * interval(wave, .20, .55, .88, 1) * .80;
      size *= 1 + .21 * crest + (i === f.src ? .72 * followTurn : 0);
    }
    if (local > 0) size = mix(size, nearby ? (i === focus ? 21 : 13.5) : 7.8 + 2.1 * depth, local);
    if (x < -size * 2 || y < -size * 2 || x > 1080 + size * 2 || y > 1145 + size * 2) return;
    const distance = Math.hypot(f.x[i] - f.x[focus], f.y[i] - f.y[focus]);
    const atmospheric = mix(.66, .41, clamp(distance / 97));
    g.globalAlpha = exposure * depthExposure * atmosphere * mix(.86 + .14 * depth, nearby ? 1 : atmospheric, local);
    if (question && i !== focus) g.globalAlpha *= 1 - question * (nearby ? .73 : .89);
    const flashTint = mix(wave > .15 ? 1 : 0, ramp(wave, .37, .82), edge);
    const color = edge > 0 ? waveTints[Math.round(flashTint * 24)] :
      wave > .15 ? ivory : local > .52 && i === focus ? ivory : ink;
    bird(g, x, y, heading, size, color, flap(visT, i), bank, tilt);
  }
  if (local > .01) {
    for (let i = 0; i < f.n; i++) if (i !== focus && !peers.has(i)) birdAt(i);
    g.globalAlpha = 1; links(g, point, peers, fx, fy, z, local, question);
    for (const i of peers) birdAt(i);
    if (question > 0) questionFlights(g, p, t, fx, fy, question);
    birdAt(focus);
  } else if (followTurn > 0 && f.src >= 0) {
    for (let i = 0; i < f.n; i++) if (i !== f.src) birdAt(i);
    birdAt(f.src);
  } else {
    for (let i = 0; i < f.n; i++) birdAt(i);
  }
  g.globalAlpha = 1;
  ringBird(g, f, front, point, interval(t, 8.918, 9.11, 11.66, 11.805));
  ringBird(g, f, f.src, point, interval(t, 16.96, 17.40, 18.28, 18.78));
  g.restore();
}
function links(g, point, peers, fx, fy, z, local, question) {
  g.save(); g.globalAlpha = local * .94 * (1 - question * .92);
  for (const i of peers) { const [x, y] = point(i); stroke(g, fx, fy, x, y, ivory, 2.4); }
  ring(g, fx, fy, 48 * z, 'rgba(255,245,230,.51)', 1.5);
  g.restore();
}
// 从焦点鸟的真实邻域里按扇区挑出可见示例（原工程 visibleNeighbors）。
function visibleNeighbors(f, focus) {
  const sectors = 6, best = new Array(sectors).fill(Infinity), indices = new Array(sectors).fill(-1);
  for (let j = 0; j < f.n; j++) {
    if (j === focus) continue;
    const dx = f.x[j] - f.x[focus], dy = f.y[j] - f.y[focus], r = Math.hypot(dx, dy);
    if (r < 20 || r > 64) continue;
    const theta = (Math.atan2(dy, dx) + tau) % tau, sector = Math.min(5, Math.floor(theta * sectors / tau));
    const target = (sector + .5) * tau / sectors;
    const score = (r - 42) ** 2 + 950 * (theta - target) ** 2;
    if (score < best[sector]) { best[sector] = score; indices[sector] = j; }
  }
  return new Set(indices.filter(i => i >= 0));
}
export function fieldBackground(g) { bg(g, '#050505'); }
