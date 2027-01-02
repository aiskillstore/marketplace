// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
// 共用绘制：椋鸟剪影（src/film.js bird()）、底色与文字（同文件 bg()/text()）、
// 固定种子随机数（video/src/sim.js mulberry32）。逐字保留原几何、颜色与字体栈。
export const ink = '#17191c', accent = '#ef744b', ivory = '#fff2df', silver = '#dededb';
export const tau = Math.PI * 2;
export const mix = (a, b, v) => a + (b - a) * v;
export const clamp = (value, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, value));
export function ramp(t, start, end) {
  const u = clamp((t - start) / (end - start));
  return u * u * (3 - 2 * u);
}
export const interval = (t, a, b, c, d) => ramp(t, a, b) * (1 - ramp(t, c, d));
export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function bg(g, top, bottom = top) {
  if (top === bottom) g.fillStyle = top;
  else {
    const gradient = g.createLinearGradient(0, 0, 0, 1440);
    gradient.addColorStop(0, top);
    gradient.addColorStop(1, bottom);
    g.fillStyle = gradient;
  }
  g.fillRect(0, 0, 1080, 1440);
}
export function text(g, str, x, y, size, opts = {}) {
  const fonts = {
    sans: '"Smiley Sans","Helvetica Neue",sans-serif',
    serif: '"Times New Roman","Smiley Sans",serif',
    mono: '"SF Mono",Menlo,"Smiley Sans",monospace',
  };
  g.save();
  g.textAlign = opts.align || 'left';
  g.textBaseline = 'middle';
  g.fillStyle = opts.color || '#eeedeb';
  g.font = `${opts.weight || 600} ${size}px ${fonts[opts.font] || fonts.sans}`;
  g.fillText(str, x, y);
  g.restore();
}
export function studio(g) {
  bg(g, '#f7f7f5', '#dfdfdf');
  const light = g.createRadialGradient(442, 521, 80, 491, 583, 804);
  light.addColorStop(0, 'rgba(255,255,255,.88)');
  light.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = light;
  g.fillRect(0, 0, 1080, 1440);
}
// 短尾椋鸟侧影：前后翼随侧倾以不同透比收缩，转弯与扑翼保持可读。
export function bird(g, x, y, angle, size, color, flap = 0, bank = 0, tilt = 0) {
  const wing = clamp((flap + 1) / 2);
  const roll = clamp(bank, -1, 1);
  let upper = (0.58 + 0.86 * wing) * (1 - 0.32 * roll);
  let lower = (0.58 + 0.86 * wing) * (1 + 0.32 * roll);
  const tipX = -0.76 - 0.19 * (1 - wing);
  let upperTip = tipX, lowerTip = tipX - 0.08;
  let side = 0;
  if (tilt) {
    const rad = clamp(tilt, -1, 1) * (76 * Math.PI / 180);
    const span = Math.cos(rad), signed = Math.sin(rad);
    side = Math.abs(signed);
    const arch = 0.22 + 0.12 * wing;
    upper = Math.max(0.18, upper * (span - signed * arch));
    lower = Math.max(0.18, lower * (span + signed * arch));
    upperTip += signed * 0.15;
    lowerTip -= signed * 0.15;
  }
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  g.scale(size, size);
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(1.28, -0.045 - 0.065 * side);
  g.lineTo(0.89, -0.14 - 0.050 * side);
  g.bezierCurveTo(0.78, -0.36 - 0.065 * side, 0.52, -0.38 - 0.036 * side, 0.35, -0.24);
  g.quadraticCurveTo(0.20, -upper * 0.72, -0.12, -upper * 0.91);
  g.lineTo(upperTip, -upper * 1.3);
  g.quadraticCurveTo(-0.59, -upper * 0.91, -0.48, -upper * 0.72);
  g.lineTo(-0.57, -upper * 0.75);
  g.quadraticCurveTo(-0.54, -upper * 0.51, -0.35, -0.17);
  g.lineTo(-0.98, -0.18 + 0.072 * side);
  g.quadraticCurveTo(-1.0, -0.07, -0.96, -0.015);
  g.lineTo(-1.0, 0.16 - 0.048 * side);
  g.lineTo(-0.37, 0.15);
  g.quadraticCurveTo(-0.53, lower * 0.54, -0.68, lower * 0.82);
  g.lineTo(-0.57, lower * 0.73);
  g.lineTo(lowerTip, lower * 1.24);
  g.quadraticCurveTo(-0.02, lower * 1.00, 0.31, 0.28);
  g.bezierCurveTo(0.63, 0.32 + 0.115 * side, 0.81, 0.19 + 0.055 * side, 0.91, 0.045);
  g.closePath();
  g.fill();
  if (size > 30) {
    g.clip();
    const detail = clamp((size - 30) / 60);
    const darkBird = ['#17191c', '#171717', '#090909'].includes(color);
    g.globalAlpha *= detail;
    g.shadowColor = 'transparent';
    const plumage = g.createLinearGradient(0, -upper, 0.45, lower);
    plumage.addColorStop(0, 'rgba(255,255,255,0.04)');
    plumage.addColorStop(0.46, darkBird ? 'rgba(225,225,225,0.27)' : 'rgba(55,55,55,0.18)');
    plumage.addColorStop(0.58, 'rgba(10,10,10,0.04)');
    plumage.addColorStop(1, 'rgba(12,12,12,0.27)');
    g.fillStyle = plumage;
    g.fillRect(-1.2, -2.6, 2.6, 5.2);
    const sideAmount = clamp(side * 2.15);
    const featherBlend = sideAmount * sideAmount * (3 - 2 * sideAmount);
    if (side > 0) {
      const sign = tilt > 0 ? 1 : -1;
      const reach = tilt > 0 ? lower : upper;
      const tip = tilt > 0 ? lowerTip : upperTip;
      g.save();
      g.globalAlpha *= side;
      const coverts = g.createRadialGradient(0.03, sign * 0.06, 0.01, -0.12, sign * 0.14, 0.74);
      coverts.addColorStop(0, darkBird ? 'rgba(166,175,180,.26)' : 'rgba(255,255,255,.27)');
      coverts.addColorStop(0.61, 'rgba(88,96,102,.14)');
      coverts.addColorStop(1, 'rgba(62,68,72,0)');
      g.fillStyle = coverts;
      g.beginPath();
      g.moveTo(0.29, -sign * 0.10);
      g.bezierCurveTo(0.21, sign * reach * 0.40, -0.29, sign * reach * 0.80, tip, sign * reach * 1.27);
      g.quadraticCurveTo(-0.57, sign * reach * 0.77, -0.35, sign * 0.14);
      g.quadraticCurveTo(-0.10, -sign * 0.10, 0.32, -sign * 0.12);
      g.fill();
      g.restore();
    }
    if (side) { g.save(); g.globalAlpha *= 1 - featherBlend; }
    g.strokeStyle = darkBird ? 'rgba(238,238,232,0.33)' : 'rgba(24,24,24,0.33)';
    g.lineWidth = 0.009;
    g.beginPath();
    for (const [sign, reach] of [[-1, upper], [1, lower]]) {
      const featherTip = side ? (sign < 0 ? upperTip : lowerTip + 0.08) : tipX;
      for (let k = 0; k < 8; k++) {
        const f = k / 8;
        g.moveTo(0.27 - 0.54 * f, sign * (0.19 + 0.12 * (1 - f)));
        g.quadraticCurveTo(-0.04 - 0.49 * f, sign * reach * (0.65 - 0.25 * f),
          featherTip + 0.34 * f, sign * reach * (1.29 - 0.82 * f));
      }
    }
    for (let k = 0; k < 5; k++) {
      g.moveTo(-0.28, (k - 2) * 0.03);
      g.lineTo(-1, (k - 2) * 0.068);
    }
    g.stroke();
    g.fillStyle = darkBird ? '#d1d0ca' : '#393939';
    g.beginPath();
    g.ellipse(0.74, -0.115 - 0.055 * side, 0.025, 0.022, 0, 0, 2 * Math.PI);
    g.fill();
    if (side) {
      g.restore();
      g.globalAlpha *= featherBlend;
      for (const sign of [-1, 1]) {
        const reach = sign < 0 ? upper : lower;
        const tip = sign < 0 ? upperTip : lowerTip;
        const near = (sign > 0) === (tilt > 0);
        const vanes = near ? [0.05, 0.23, 0.49, 0.79] : [0.13, 0.41, 0.72];
        for (const f of vanes) {
          const ex = tip + (0.36 + 0.075 * f) * f;
          const ey = sign * reach * (1.25 - 0.74 * f);
          const bx = -0.03 - 0.25 * f;
          const by = sign * reach * (0.39 - 0.10 * f);
          g.beginPath(); g.moveTo(bx, by);
          g.bezierCurveTo(bx - 0.12, ey * 0.57, ex + 0.18, ey * 0.87, ex, ey);
          g.quadraticCurveTo(ex + 0.19 + 0.12 * f, ey * 0.56, bx, by);
          g.fillStyle = darkBird ? (near ? 'rgba(190,199,199,.16)' : 'rgba(158,173,179,.09)')
            : (near ? 'rgba(56,55,55,.14)' : 'rgba(56,55,55,.08)');
          g.fill();
        }
      }
      g.lineWidth = 0.009;
      g.strokeStyle = darkBird ? 'rgba(170,180,181,.18)' : 'rgba(52,55,56,.18)';
      g.beginPath(); g.moveTo(-0.55, -0.055); g.quadraticCurveTo(-0.74, -0.08, -0.94, -0.095);
      g.moveTo(-0.63, 0.016); g.quadraticCurveTo(-0.85, 0.008, -0.97, 0.039); g.stroke();

      const eyeY = -0.134 - 0.067 * side;
      g.fillStyle = darkBird ? '#504c45' : 'rgba(59,50,43,.72)';
      g.beginPath(); g.ellipse(0.735, eyeY, 0.037, 0.028, -0.16, 0, 2 * Math.PI); g.fill();
      g.fillStyle = '#121517';
      g.beginPath(); g.ellipse(0.737, eyeY - 0.002, 0.027, 0.023, -0.16, 0, 2 * Math.PI); g.fill();
      g.fillStyle = 'rgba(224,226,222,.47)';
      g.beginPath(); g.ellipse(0.744, eyeY - 0.011, 0.009, 0.004, -0.20, 0, 2 * Math.PI); g.fill();
    }
  }
  g.restore();
}
export function stroke(g, x, y, xx, yy, color, width = 2) {
  g.beginPath(); g.moveTo(x, y); g.lineTo(xx, yy);
  g.strokeStyle = color; g.lineWidth = width; g.stroke();
}
export function ring(g, x, y, r, color, width = 2) {
  g.beginPath(); g.arc(x, y, r, 0, tau);
  g.lineWidth = width; g.strokeStyle = color; g.stroke();
}
export function flap(t, i) { return Math.sin(t * (5.5 + i % 11 * .23) + i * 2.37); }
export function wingBank(t, i) { return Math.sin(i * .8 + t * 1.1) * .32; }
