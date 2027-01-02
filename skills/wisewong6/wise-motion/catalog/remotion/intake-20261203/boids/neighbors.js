// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
// 挤紧-迸散-逐条连线（src/film-research.js neighborsShot）：85 个布点由固定种子
// mulberry32(5) 生成，压缩、迸散、呼吸三段全为解析式；最近七只按实时距离挑选。
import {mulberry32, bird, ring, stroke, text, silver, mix, clamp} from './draw.js';

const black = '#090909', orange = '#df8c67';
const step = (a, b, t) => {
  const f = Math.max(0, Math.min(1, (t - a) / (b - a)));
  return f * f * (3 - 2 * f);
};
const during = (t, a, b, c, d) => step(a, b, t) * (1 - step(c, d, t));
const diagramPoints = (() => {
  const random = mulberry32(5), pts = [];
  while (pts.length < 85) {
    const angle = random() * 6.2832, d = 34 + Math.sqrt(random()) * 250;
    const x = Math.cos(angle) * d, y = Math.sin(angle) * d;
    if (pts.every(p => Math.hypot(p.x - x, p.y - y) > 33)) {
      const burstAng = angle + (random() - .5) * .75;
      const burstMag = 0.72 + random() * 0.95;
      const swirl = (random() - .5) * 1.15;
      pts.push({x, y, d, h: -.45 + (random() - .5) * .5, phase: random() * 6.28, burstAng, burstMag, swirl});
    }
  }
  return pts.sort((a, b) => a.d - b.d);
})();
export function neighborsShot(g, p, t) {
  const cx = 530 + 18 * Math.sin((t - 147) * .49), cy = 595 + 20 * Math.cos((t - 147) * .53);
  const baseHeading = -.45 + .05 * (t - 147);

  function birdPosAt(q, time) {
    const a = .05 * (time - 147), ca = Math.cos(a), sa = Math.sin(a);
    const rx = q.x * ca - q.y * sa, ry = q.x * sa + q.y * ca;
    const r0 = Math.hypot(rx, ry) || 1, ux = rx / r0, uy = ry / r0;
    const compress = during(time, 151.30, 152.75, 153.00, 153.55);
    const scatter = step(153.02, 154.55, time);
    const breathe = 1 - 0.22 * during(time, 156.25, 157.25, 157.75, 158.45);
    const baseScale = 2.35;
    const radialScale = baseScale * (1 - 0.54 * compress) * breathe;
    const burstDist = scatter * (48 + r0 * 1.45) * q.burstMag * breathe;
    const bAng = q.burstAng + a + q.swirl * 0.32 * scatter;
    const swirlArc = Math.sin(scatter * Math.PI) * q.swirl * 26;
    const px = -uy, py = ux;
    const x = cx + rx * radialScale + Math.cos(bAng) * burstDist + px * swirlArc + 4.5 * Math.sin(time * 1.3 + q.phase);
    const y = cy + ry * radialScale + Math.sin(bAng) * burstDist + py * swirlArc + 4.5 * Math.cos(time * 1.1 + q.phase);
    return {x, y, scatter, compress};
  }

  const burstStreak = during(t, 153.08, 153.45, 154.15, 154.62);
  const pts = diagramPoints.map((q, i) => {
    const now = birdPosAt(q, t);
    const prev = birdPosAt(q, t - 0.06);
    const vx = now.x - prev.x, vy = now.y - prev.y, spd = Math.hypot(vx, vy);
    const moveWeight = Math.min(1, Math.max(0, (spd - 1.2) / 9.0));
    const moveAng = spd > 0.01 ? Math.atan2(vy, vx) : q.h + .05 * (t - 147);
    const cruiseAng = q.h + .05 * (t - 147);
    let da = moveAng - cruiseAng;
    while (da > Math.PI) da -= Math.PI * 2;
    while (da < -Math.PI) da += Math.PI * 2;
    const angle = cruiseAng + da * moveWeight;
    const dist = Math.hypot(now.x - cx, now.y - cy);
    return {x: now.x, y: now.y, px: prev.x, py: prev.y, angle, i, dist, spd};
  });

  const nearest7 = pts.slice().sort((a, b) => a.dist - b.dist).slice(0, 7);
  const nearestRank = new Map(nearest7.map((q, idx) => [q.i, idx]));

  g.fillStyle = black; g.fillRect(0, 0, 1080, 1440);
  g.save(); g.beginPath(); g.rect(0, 0, 1080, 1150); g.clip();
  const fixed = during(t, 148.35, 149.0, 150.8, 151.45);
  if (fixed > 0.001) {
    g.save(); g.globalAlpha *= fixed;
    ring(g, cx, cy, 142, '#bcbcb9', 2);
    stroke(g, cx, cy, cx + 142, cy, '#999995', 1.4);
    text(g, 'R', cx + 86, cy + 22, 24, {color: silver, font: 'mono'});
    g.restore();
  }
  if (burstStreak > 0.01) {
    g.lineCap = 'round';
    for (const q of pts) {
      if (q.spd < 2.5 || q.x < -60 || q.x > 1080 + 60 || q.y < -60 || q.y > 1180) continue;
      const dx = q.x - q.px, dy = q.y - q.py, dLen = Math.hypot(dx, dy) || 1;
      const trail = Math.min(54, dLen * 2.6);
      const tailX = q.x - (dx / dLen) * trail, tailY = q.y - (dy / dLen) * trail;
      g.save(); g.globalAlpha *= burstStreak * Math.min(0.32, q.spd / 28);
      stroke(g, tailX, tailY, q.x, q.y, '#8b8b87', 1.3);
      g.restore();
    }
  }
  for (let k = 0; k < nearest7.length; k++) {
    const amt = step(154.25 + k * .27, 154.65 + k * .27, t), q = nearest7[k];
    if (amt) stroke(g, cx, cy, mix(cx, q.x, amt), mix(cy, q.y, amt), '#dededbe5', 2.5);
  }
  for (const q of pts) {
    if (q.x < -40 || q.x > 1080 + 40 || q.y < -40 || q.y > 1155) continue;
    const rank = nearestRank.get(q.i);
    const selected = rank !== undefined && t > 154.4 + rank * .27;
    bird(g, q.x, q.y, q.angle, (selected ? 14 : 10.5) * (1 + .1 * Math.sin(q.i)), selected ? silver : '#a9a9a5', Math.sin(t * 12 + q.i * 2.399));
    if (selected) text(g, String(rank + 1), q.x + 17, q.y - 23, 22, {color: silver, font: 'mono'});
  }
  bird(g, cx, cy, baseHeading, 22, orange, Math.sin(t * 14));
  g.restore();
}
