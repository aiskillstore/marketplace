// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
// 半径研究台（src/film-research.js）：鹰穿群的因果避让扇形与残影、放大镜逐条点亮、
// 视锥快门装置与 PNAS 结论卡。位置与朝向来自烘焙的 30Hz 录制帧（tracks.js captureResearch）。
// 本批按确认范围裁剪：鹰片段不带固定半径圈与「N 个邻居」读数；放大镜与视锥片段
// 不带镜头外的鹰；两处都不带罗马椋鸟论文照片（许可未核实）与字幕。
import {captureResearch} from './tracks.js';
import {bird, text, studio, stroke, mix, clamp} from './draw.js';

const black = '#090909', silver = '#dededb', orange = '#df8c67';
const W = 1080, H = 1440, N = 300, radius = 36;
const step = (a, b, t) => {
  const f = Math.max(0, Math.min(1, (t - a) / (b - a)));
  return f * f * (3 - 2 * f);
};
const during = (t, a, b, c, d) => step(a, b, t) * (1 - step(c, d, t));
const key = (t, pairs) => {
  for (let i = 1; i < pairs.length; i++) {
    const [a, x] = pairs[i - 1], [b, y] = pairs[i];
    if (t < b) return mix(x, y, step(a, b, t));
  }
  return pairs[pairs.length - 1][1];
};
function ring2(g, x, y, r, color, width = 2, amount = 1, dash = false) {
  if (amount <= 0 || r <= 0) return;
  g.save();
  if (dash) g.setLineDash([6.5, 7.5]);
  g.beginPath(); g.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + amount * Math.PI * 2);
  g.lineWidth = width; g.strokeStyle = color; g.stroke();
  g.restore();
}
function dot(g, x, y, r, color) {
  g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fillStyle = color; g.fill();
}
function tint(g, opacity, draw) {
  if (opacity <= 0.001) return;
  g.save(); g.globalAlpha *= opacity; draw(); g.restore();
}

function hawkBank(t) {
  const a0 = captureResearch(t - 0.14), a1 = captureResearch(t + 0.14);
  if (!a0.hawk || !a1.hawk) return 0;
  let d = a1.ha - a0.ha;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return Math.max(-0.55, Math.min(0.55, (d / 0.28) * 0.30));
}
// 工笔鹰：正 x 为喙方向，与录制朝向同一坐标轴；金色雕翼、五枚分叉 primaries、钩喙。
function hawk(g, x, y, a, size, t) {
  const phase = t * 4.2;
  const beat = Math.sin(phase) + 0.16 * Math.sin(2 * phase - 0.55);
  const baseSpan = 1.00 + 0.08 * beat;
  const sweep = -0.078 * beat;
  const wristFwd = 0.040 * beat;
  const detail = Math.max(0, Math.min(1, (size - 24) / 48));
  const bk = hawkBank(t);
  const splay = 1 + 0.055 * beat;

  const wingSpec = (side) => {
    const sp = baseSpan * (1 - 0.15 * side * bk);
    const sw = sweep + 0.05 * side * bk;
    const wf = wristFwd - 0.02 * side * bk;
    const tipDefs = [
      { tx:  0.16 - sw * 0.80, ty: 1.26, tw: 0.015 },
      { tx:  0.03 - sw * 0.96, ty: 1.41, tw: 0.016 },
      { tx: -0.11 - sw * 1.02, ty: 1.43, tw: 0.016 },
      { tx: -0.24 - sw * 0.92, ty: 1.32, tw: 0.016 },
      { tx: -0.34 - sw * 0.74, ty: 1.14, tw: 0.017 },
    ];
    const handArc = [
      [ 0.255 + wf * 0.35 - sw * 0.32, 0.94],
      [ 0.145 - sw * 0.46,             1.05],
      [ 0.035 - sw * 0.50,             1.09],
      [-0.075 - sw * 0.49,             1.07],
      [-0.180 - sw * 0.43,             1.00],
      [-0.335 - sw * 0.30,             0.87],
    ].map(([px, py]) => [px, side * sp * py]);

    const fingers = tipDefs.map((d, i) => {
      const spread = (2 - i) * 0.012 * (splay - 1);
      const tx = d.tx + spread, ty = side * sp * d.ty;
      const bL = handArc[i], bT = handArc[i + 1];
      const bx = (bL[0] + bT[0]) * 0.5, by = (bL[1] + bT[1]) * 0.5;
      const dx = tx - bx, dy = ty - by;
      const len = Math.hypot(dx, dy) || 1;
      const ux = dx / len, uy = dy / len;
      const lx = side * uy, ly = -side * ux;
      const tLeadX = tx + lx * d.tw - ux * d.tw * 1.1;
      const tLeadY = ty + ly * d.tw - uy * d.tw * 1.1;
      const tTrailX = tx - lx * d.tw - ux * d.tw * 1.1;
      const tTrailY = ty - ly * d.tw - uy * d.tw * 1.1;
      const apexX = tx + ux * d.tw * 0.5;
      const apexY = ty + uy * d.tw * 0.5;
      const cLeadX = bL[0] + (tLeadX - bL[0]) * 0.48 + lx * 0.011;
      const cLeadY = bL[1] + (tLeadY - bL[1]) * 0.48 + ly * 0.011;
      const cTrailX = bT[0] + (tTrailX - bT[0]) * 0.48 - lx * 0.005;
      const cTrailY = bT[1] + (tTrailY - bT[1]) * 0.48 - ly * 0.005;
      return {
        bx, by, tx, ty, ux, uy, bL, bT,
        tLeadX, tLeadY, tTrailX, tTrailY, apexX, apexY,
        cLeadX, cLeadY, cTrailX, cTrailY,
      };
    });
    return {
      side, sp, sw, wf, fingers, handArc,
      shoulder: [0.27, side * 0.145],
      wrist: [0.32 + wf, side * sp * 0.54],
      handLead: handArc[0],
      secOuter: handArc[5],
      secBulge: [-0.365 - sw * 0.12, side * sp * 0.50],
      axilla: [-0.23, side * 0.128],
    };
  };

  const L = wingSpec(-1), R = wingSpec(1);
  const tailShift = -0.028 * bk;
  const tailFan = 0.325 + 0.018 * (-beat);

  const traceWingForward = (w) => {
    const s = w.side;
    g.bezierCurveTo(
      0.305 + w.wf * 0.55, s * w.sp * 0.28,
      w.wrist[0] + 0.020, w.wrist[1] - s * w.sp * 0.15,
      w.wrist[0], w.wrist[1]
    );
    g.bezierCurveTo(
      w.wrist[0] - 0.014, w.wrist[1] + s * w.sp * 0.18,
      w.handLead[0] + 0.022, w.handLead[1] - s * w.sp * 0.07,
      w.handLead[0], w.handLead[1]
    );
    for (const f of w.fingers) {
      g.quadraticCurveTo(f.cLeadX, f.cLeadY, f.tLeadX, f.tLeadY);
      g.quadraticCurveTo(f.apexX, f.apexY, f.tTrailX, f.tTrailY);
      g.quadraticCurveTo(f.cTrailX, f.cTrailY, f.bT[0], f.bT[1]);
    }
    g.bezierCurveTo(
      w.secOuter[0] - 0.025, w.secOuter[1] - s * w.sp * 0.14,
      w.secBulge[0] - 0.022, w.secBulge[1] + s * w.sp * 0.15,
      w.secBulge[0], w.secBulge[1]
    );
    g.bezierCurveTo(
      w.secBulge[0] + 0.045, w.secBulge[1] - s * w.sp * 0.22,
      w.axilla[0] - 0.085, w.axilla[1] + s * 0.125,
      w.axilla[0], w.axilla[1]
    );
  };

  const traceWingBackward = (w) => {
    const s = w.side;
    g.bezierCurveTo(
      w.axilla[0] - 0.085, w.axilla[1] + s * 0.125,
      w.secBulge[0] + 0.045, w.secBulge[1] - s * w.sp * 0.22,
      w.secBulge[0], w.secBulge[1]
    );
    g.bezierCurveTo(
      w.secBulge[0] - 0.022, w.secBulge[1] + s * w.sp * 0.15,
      w.secOuter[0] - 0.025, w.secOuter[1] - s * w.sp * 0.14,
      w.secOuter[0], w.secOuter[1]
    );
    for (let i = w.fingers.length - 1; i >= 0; i--) {
      const f = w.fingers[i];
      g.quadraticCurveTo(f.cTrailX, f.cTrailY, f.tTrailX, f.tTrailY);
      g.quadraticCurveTo(f.apexX, f.apexY, f.tLeadX, f.tLeadY);
      g.quadraticCurveTo(f.cLeadX, f.cLeadY, f.bL[0], f.bL[1]);
    }
    g.bezierCurveTo(
      w.handLead[0] + 0.022, w.handLead[1] - s * w.sp * 0.07,
      w.wrist[0] - 0.014, w.wrist[1] + s * w.sp * 0.18,
      w.wrist[0], w.wrist[1]
    );
    g.bezierCurveTo(
      w.wrist[0] + 0.020, w.wrist[1] - s * w.sp * 0.15,
      0.305 + w.wf * 0.55, s * w.sp * 0.28,
      w.shoulder[0], w.shoulder[1]
    );
  };

  const traceSilhouette = () => {
    g.beginPath();
    g.moveTo(0.655, 0);
    g.quadraticCurveTo(0.598, -0.031, 0.522, -0.052);
    g.bezierCurveTo(0.478, -0.097, 0.418, -0.104, 0.362, -0.098);
    g.quadraticCurveTo(0.312, -0.104, L.shoulder[0], L.shoulder[1]);
    traceWingForward(L);
    g.quadraticCurveTo(-0.42, -0.215 + tailShift * 0.5, -0.60, -tailFan + tailShift);
    g.bezierCurveTo(-0.70, -tailFan * 0.62 + tailShift, -0.74, -0.12 + tailShift, -0.74, tailShift);
    g.bezierCurveTo(-0.74, 0.12 + tailShift, -0.70, tailFan * 0.62 + tailShift, -0.60, tailFan + tailShift);
    g.quadraticCurveTo(-0.42, 0.215 + tailShift * 0.5, R.axilla[0], R.axilla[1]);
    traceWingBackward(R);
    g.quadraticCurveTo(0.312, 0.104, 0.362, 0.098);
    g.bezierCurveTo(0.418, 0.104, 0.478, 0.097, 0.522, 0.052);
    g.quadraticCurveTo(0.598, 0.031, 0.655, 0);
    g.closePath();
  };

  g.save(); g.translate(x, y); g.rotate(a); g.scale(size, size);

  g.save();
  g.shadowColor = 'rgba(0,0,0,0.68)';
  g.shadowBlur = size * 0.16;
  g.shadowOffsetY = size * 0.05;
  traceSilhouette();
  const baseGrad = g.createRadialGradient(0.05, 0, 0.12, -0.08, 0, 1.50);
  baseGrad.addColorStop(0, '#4c4a44');
  baseGrad.addColorStop(0.42, '#3a3935');
  baseGrad.addColorStop(0.76, '#2b2a27');
  baseGrad.addColorStop(1, '#22211e');
  g.fillStyle = baseGrad;
  g.fill();
  g.restore();

  g.save();
  traceSilhouette();
  g.clip();

  const tailGrad = g.createLinearGradient(-0.22, 0, -0.75, 0);
  tailGrad.addColorStop(0, 'rgba(90,88,82,0.26)');
  tailGrad.addColorStop(0.50, 'rgba(78,76,70,0.20)');
  tailGrad.addColorStop(0.68, 'rgba(14,14,12,0.52)');
  tailGrad.addColorStop(0.93, 'rgba(14,14,12,0.56)');
  tailGrad.addColorStop(1, 'rgba(198,196,190,0.24)');
  g.fillStyle = tailGrad;
  g.fillRect(-0.80, -0.42, 0.60, 0.84);

  if (detail > 0.05) {
    g.save();
    g.globalAlpha *= detail;
    g.lineCap = 'round';
    g.strokeStyle = 'rgba(10,10,8,0.36)';
    g.lineWidth = 0.0105;
    g.beginPath();
    for (const w of [L, R]) {
      const s = w.side;
      for (let i = 1; i <= 4; i++) {
        const sl = w.handArc[i];
        const rx = 0.14 - (i - 1) * 0.052 - w.sw * 0.22;
        const ry = s * w.sp * (0.83 - (i - 1) * 0.025);
        g.moveTo(rx, ry);
        g.quadraticCurveTo((rx + sl[0]) * 0.5, (ry + sl[1]) * 0.5, sl[0], sl[1]);
      }
      for (let k = 0; k < 6; k++) {
        const u = k / 5;
        const y0 = s * w.sp * (0.19 + 0.50 * u);
        const x0 = -0.05 + 0.09 * u - w.sw * 0.14 * u;
        const y1 = s * w.sp * (0.16 + 0.55 * u);
        const x1 = -0.34 - 0.035 * Math.sin(u * Math.PI) - w.sw * 0.20 * u;
        g.moveTo(x0, y0);
        g.quadraticCurveTo((x0 + x1) * 0.5 - 0.008, (y0 + y1) * 0.5 + s * 0.012, x1, y1);
      }
    }
    for (let k = -3; k <= 3; k++) {
      const frac = k / 3.3;
      g.moveTo(-0.22, frac * 0.08);
      g.lineTo(-0.71 + Math.abs(frac) * 0.085, frac * (tailFan * 0.90) + tailShift);
    }
    g.stroke();

    g.strokeStyle = 'rgba(222,222,219,0.17)';
    g.lineWidth = 0.0062;
    g.beginPath();
    for (const w of [L, R]) {
      const s = w.side;
      for (let i = 0; i < w.fingers.length; i++) {
        const f = w.fingers[i];
        const rx = 0.15 - i * 0.048 - w.sw * 0.22;
        const ry = s * w.sp * (0.84 - i * 0.024);
        g.moveTo(rx, ry);
        g.quadraticCurveTo(f.bx, f.by, f.tx - f.ux * 0.03, f.ty - f.uy * 0.03);
      }
      for (let k = 0; k < 6; k++) {
        const u = k / 5;
        const y0 = s * w.sp * (0.20 + 0.50 * u);
        const x0 = -0.05 + 0.09 * u - w.sw * 0.14 * u;
        const y1 = s * w.sp * (0.17 + 0.55 * u);
        const x1 = -0.33 - 0.035 * Math.sin(u * Math.PI) - w.sw * 0.20 * u;
        g.moveTo(x0, y0);
        g.quadraticCurveTo((x0 + x1) * 0.5 - 0.008, (y0 + y1) * 0.5 + s * 0.012, x1, y1);
      }
    }
    for (let k = -3; k <= 3; k++) {
      const frac = k / 3.3;
      g.moveTo(-0.23, frac * 0.08 + 0.005);
      g.lineTo(-0.70 + Math.abs(frac) * 0.085, frac * (tailFan * 0.90) + tailShift + 0.007);
    }
    g.stroke();
    g.restore();
  }

  g.save();
  const covGrad = g.createLinearGradient(0.34, 0, -0.18, 0);
  covGrad.addColorStop(0, '#5e5b54');
  covGrad.addColorStop(0.55, '#4b4943');
  covGrad.addColorStop(1, '#3b3a35');
  g.beginPath();
  g.moveTo(0.42, 0);
  g.lineTo(0.32, -0.14);
  g.bezierCurveTo(0.32 + L.wf, -L.sp * 0.30, L.wrist[0] + 0.03, L.wrist[1], L.wrist[0], L.wrist[1]);
  g.quadraticCurveTo(L.handLead[0] + 0.02, L.handLead[1] + 0.04, L.handLead[0] - 0.04, L.handLead[1] - 0.01);
  g.bezierCurveTo(0.06 - L.sw * 0.30, -L.sp * 0.78, -0.06 - L.sw * 0.14, -L.sp * 0.46, -0.13, -0.15);
  g.quadraticCurveTo(-0.175, 0, -0.13, 0.15);
  g.bezierCurveTo(-0.06 - R.sw * 0.14, R.sp * 0.46, 0.06 - R.sw * 0.30, R.sp * 0.78, R.handLead[0] - 0.04, R.handLead[1] + 0.01);
  g.quadraticCurveTo(R.handLead[0] + 0.02, R.handLead[1] - 0.04, R.wrist[0], R.wrist[1]);
  g.bezierCurveTo(R.wrist[0] + 0.03, R.wrist[1], 0.32 + R.wf, R.sp * 0.30, 0.32, 0.14);
  g.closePath();
  g.strokeStyle = 'rgba(0,0,0,0.34)';
  g.lineWidth = 0.032;
  g.stroke();
  g.fillStyle = covGrad;
  g.fill();
  g.restore();

  const armGrad = g.createLinearGradient(0.35, 0, 0.02, 0);
  armGrad.addColorStop(0, 'rgba(130,124,114,0.38)');
  armGrad.addColorStop(1, 'rgba(72,70,64,0)');
  g.fillStyle = armGrad;
  g.beginPath();
  g.moveTo(0.36, 0);
  g.quadraticCurveTo(0.32 + L.wf, -L.sp * 0.32, L.wrist[0], L.wrist[1]);
  g.quadraticCurveTo(0.15 + L.wf * 0.3, -L.sp * 0.48, 0.03, -0.14);
  g.quadraticCurveTo(0.00, 0, 0.03, 0.14);
  g.quadraticCurveTo(0.15 + R.wf * 0.3, R.sp * 0.48, R.wrist[0], R.wrist[1]);
  g.quadraticCurveTo(0.32 + R.wf, R.sp * 0.32, 0.36, 0);
  g.closePath();
  g.fill();

  g.beginPath();
  g.moveTo(L.handLead[0] - 0.04, L.handLead[1] - 0.01);
  g.bezierCurveTo(0.06 - L.sw * 0.30, -L.sp * 0.78, -0.06 - L.sw * 0.14, -L.sp * 0.46, -0.13, -0.15);
  g.quadraticCurveTo(-0.175, 0, -0.13, 0.15);
  g.bezierCurveTo(-0.06 - R.sw * 0.14, R.sp * 0.46, 0.06 - R.sw * 0.30, R.sp * 0.78, R.handLead[0] - 0.04, R.handLead[1] + 0.01);
  g.strokeStyle = 'rgba(222,220,212,0.22)';
  g.lineWidth = 0.011;
  g.stroke();

  const mantleGrad = g.createRadialGradient(0.07, 0, 0.02, 0.03, 0, 0.28);
  mantleGrad.addColorStop(0, 'rgba(122,118,110,0.30)');
  mantleGrad.addColorStop(1, 'rgba(60,58,54,0)');
  g.fillStyle = mantleGrad;
  g.beginPath(); g.ellipse(0.03, 0, 0.30, 0.15, 0, 0, Math.PI * 2); g.fill();

  const napeGrad = g.createRadialGradient(0.41, 0, 0.01, 0.37, 0, 0.20);
  napeGrad.addColorStop(0, 'rgba(188,162,130,0.40)');
  napeGrad.addColorStop(0.58, 'rgba(128,118,104,0.16)');
  napeGrad.addColorStop(1, 'rgba(80,78,72,0)');
  g.fillStyle = napeGrad;
  g.beginPath(); g.ellipse(0.36, 0, 0.23, 0.115, 0, 0, Math.PI * 2); g.fill();

  if (Math.abs(bk) > 0.02) {
    const rollGrad = g.createLinearGradient(0, -1.4, 0, 1.4);
    rollGrad.addColorStop(0, bk > 0 ? 'rgba(235,235,230,0.14)' : 'rgba(0,0,0,0.22)');
    rollGrad.addColorStop(0.5, 'rgba(0,0,0,0)');
    rollGrad.addColorStop(1, bk > 0 ? 'rgba(0,0,0,0.22)' : 'rgba(235,235,230,0.14)');
    g.fillStyle = rollGrad;
    g.fillRect(-1, -1.7, 2, 3.4);
  }
  g.restore();

  const rimWidth = Math.max(0.011, Math.min(0.036, 1.12 / size));
  const rimGrad = g.createLinearGradient(0.55, 0, -0.72, 0);
  rimGrad.addColorStop(0, 'rgba(236,236,232,0.82)');
  rimGrad.addColorStop(0.45, 'rgba(222,222,219,0.66)');
  rimGrad.addColorStop(1, 'rgba(195,195,190,0.44)');
  traceSilhouette();
  g.strokeStyle = rimGrad;
  g.lineWidth = rimWidth;
  g.lineJoin = 'round'; g.lineCap = 'round';
  g.stroke();

  g.beginPath();
  g.moveTo(0.518, -0.041);
  g.quadraticCurveTo(0.596, -0.029, 0.662, 0);
  g.quadraticCurveTo(0.596, 0.029, 0.518, 0.041);
  g.quadraticCurveTo(0.550, 0, 0.518, -0.041);
  g.closePath();
  const beakGrad = g.createLinearGradient(0.518, 0, 0.662, 0);
  beakGrad.addColorStop(0, orange);
  beakGrad.addColorStop(0.56, '#d4825a');
  beakGrad.addColorStop(0.84, '#7d5542');
  beakGrad.addColorStop(1, '#523c32');
  g.fillStyle = beakGrad;
  g.fill();
  g.beginPath();
  g.moveTo(0.546, 0); g.lineTo(0.638, 0);
  g.strokeStyle = 'rgba(244,218,200,0.48)';
  g.lineWidth = Math.max(0.0055, rimWidth * 0.45);
  g.stroke();

  g.restore();
}

function view(data, z, cx, cy, ox = 0, oy = 0) {
  return {data, z, cx, cy, ox, oy, X: i => cx + (data.x(i) - ox) * z, Y: i => cy + (data.y(i) - oy) * z,
    hx: cx + (data.hx - ox) * z, hy: cy + (data.hy - oy) * z};
}
function flock(g, p, v, t, {links = 1, bright = false, size = 7, top = -40, bottom = 1110, labels = false, wake = 0, history = null, raptorSize = 66 * (.55 + .45 * v.z), withHawk = true} = {}) {
  const {data: d, X, Y} = v, i = d.focus, fx = X(i), fy = Y(i), dense = d.count > 30;
  const ux = Math.cos(d.ha), uy = Math.sin(d.ha), nx = -uy, ny = ux;
  const mapX = (sample, id) => v.cx + (sample.x(id) - v.ox) * v.z;
  const mapY = (sample, id) => v.cy + (sample.y(id) - v.oy) * v.z;
  tint(g, links, () => {
    for (let j = 0; j < N; j++) if (d.rank(j)) {
      stroke(g, fx, fy, X(j), Y(j), dense ? '#aaaaa87c' : '#dededbc4', dense ? 1.3 : 2.3);
    }
  });
  g.lineCap = 'round';
  for (let j = 0; j < N; j++) {
    if (j === i) continue;
    const x = X(j), y = Y(j);
    if (x < -28 || x > W + 28 || y < top || y > bottom) continue;
    let evade = 0;
    if (wake > 0.01 && d.hawk) {
      const dx = d.x(j) - d.hx, dy = d.y(j) - d.hy;
      const s = dx * ux + dy * uy, absPerp = Math.abs(dx * nx + dy * ny);
      if (s <= 8 && s > -115 && absPerp < 94) {
        const wAlong = s > -4 ? step(8, -4, s) : step(-115, -18, s);
        const wCross = step(94, 16, absPerp);
        evade = wake * wAlong * wCross;
      }
    }
    if (evade > 0.04 && history) {
      for (let k = history.length - 1; k > 0; k--) {
        const age = 1 - k / history.length;
        tint(g, evade * age * .86, () => stroke(g, mapX(history[k], j), mapY(history[k], j),
          mapX(history[k - 1], j), mapY(history[k - 1], j), silver, 1.1 + 2.2 * age));
      }
    }
    const n = d.rank(j), light = (n && links > .15) || evade > .22;
    const fill = light ? silver : bright ? '#b3b3b0' : '#898987';
    const depth = 0.5 + 0.5 * Math.tanh((0.41 * (d.x(j) - d.x(i)) - 0.18 * (d.y(j) - d.y(i))) / 90);
    const scale = size * (0.72 + 0.50 * depth) * (light ? 1.05 : 1) * (1 + .22 * evade);
    bird(g, x, y, d.angle(j), scale, fill, Math.sin(t * 14.5 + j * 2.399));
    if (labels && n > 0) text(g, String(n), x + 13, y - 17, 17, {color: silver, font: 'mono'});
  }
  bird(g, fx, fy, d.angle(i), size * 1.60, orange, Math.sin(t * 15 + i * 2.399));
  if (withHawk && d.hawk) {
    const margin = 40 + raptorSize, fadeX = v.hx < margin ? step(-raptorSize, margin, v.hx) : v.hx > W - margin ? step(W + raptorSize, W - margin, v.hx) : 1;
    const fadeY = v.hy < margin ? step(-raptorSize, margin, v.hy) : v.hy > 1115 - margin ? step(1115 + raptorSize, 1115 - margin, v.hy) : 1;
    const hawkFade = Math.max(0, Math.min(1, fadeX * fadeY));
    if (wake > 0.02 && history && hawkFade > 0.02) {
      for (let k = Math.min(6, history.length - 1); k > 0; k--) {
        const a = history[k], b = history[k - 1];
        tint(g, hawkFade * wake * (7 - k) / 7 * .52, () => stroke(g, v.cx + (a.hx - v.ox) * v.z, v.cy + (a.hy - v.oy) * v.z,
          v.cx + (b.hx - v.ox) * v.z, v.cy + (b.hy - v.oy) * v.z, orange, 2.6));
      }
    }
    if (hawkFade > 0.02) tint(g, hawkFade, () => hawk(g, v.hx, v.hy, d.ha, raptorSize, t));
  }
}

const normalCases = [60, 21, 225, 36, 148];
const denseCases = [96, 281, 289];
function showCases(g, p, v, t, ids, alpha, readout = false) {
  const {data: d, X, Y, z} = v;
  ids.forEach((i, k) => {
    const opacity = alpha * (.58 + .42 * (k === 0));
    const x = X(i), y = Y(i), r = radius * z;
    if (x < -r || x > W + r || y < 45 || y > 1015) return;
    tint(g, opacity, () => {
      ring2(g, x, y, r, '#d1d1ce', 1.7);
      dot(g, x, y, 3.1, silver);
      if (readout && k < 2 && x > 60 && x < 965 && y > 105 && y < 940) {
        const side = k === 0 ? -1 : 1, ex = x + side * (r + 14);
        stroke(g, x + side * r * .71, y - r * .71, ex, y - r - 10, '#bcbcb9', 1.5);
        text(g, String(d.neighbors(i)), ex + side * 6, y - r - 14, 26, {color: silver, font: 'mono', align: side < 0 ? 'right' : 'left'});
      }
    });
  });
}
function magnifiedNeighborhood(g, p, d, v, t, amount) {
  const f = d.focus, sx = v.X(f), sy = v.Y(f);
  const cx = mix(sx, 510, amount), cy = mix(sy, 806, amount);
  const zoom = mix(v.z, 7.75, amount), r = radius * zoom, sourceR = radius * v.z;
  const members = [];
  for (let j = 0; j < N; j++) if (d.rank(j)) members.push(j);

  g.save();
  g.globalAlpha *= amount;
  for (const side of [-1, 1]) {
    stroke(g, sx + side * sourceR * .78, sy + sourceR * .62,
      cx + side * r * .86, cy - r * .51, '#484846', 1.35);
  }
  g.save();
  g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.clip();
  g.fillStyle = '#0e0e0e'; g.fillRect(cx - r, cy - r, r * 2, r * 2);
  members.sort((a, b) => d.rank(a) - d.rank(b));
  const positions = members.map(j => ({
    id: j, x: cx + (d.x(j) - d.x(f)) * zoom, y: cy + (d.y(j) - d.y(f)) * zoom,
  }));
  const total = Math.max(1, positions.length);
  const arrival = step(113.9, 120.4, t);
  const load = step(114.3, 121.7, t);
  const tally = mix(Math.min(7, total), total, arrival);
  for (let k = 0; k < total; k++) {
    positions[k].appear = step(k - 3, k + 3, tally);
  }
  const scan = (t - 113.5) * mix(9, 34, load);
  const win = mix(4.5, 15, load);
  for (let k = 0; k < total; k++) {
    const q = positions[k];
    const distance = (scan - k + total * 5) % total;
    q.lit = Math.max(0, 1 - distance / win);
    if (q.appear > .01) tint(g, q.appear, () => stroke(g, cx, cy, q.x, q.y, '#2c2c2a', 1));
  }
  for (const q of positions) {
    if (q.lit > .01 && q.appear > .01)
      tint(g, q.lit * q.appear, () => stroke(g, cx, cy, q.x, q.y, '#b4b4b0', mix(1.7, 2.4, load)));
  }
  const size = mix(2.5, 5.8, amount);
  for (const q of positions) {
    if (q.appear <= .01) continue;
    const a = d.angle(q.id);
    tint(g, q.appear, () => {
      bird(g, q.x, q.y, a, size * (.9 + (q.id % 13) / 70), q.lit > .26 ? silver : '#a9a9a5',
        Math.sin(t * 14.5 + q.id * 2.399));
      if (q.lit > .01) {
        tint(g, q.lit, () => stroke(g, q.x + 7 * Math.cos(a), q.y + 7 * Math.sin(a),
          q.x + 24 * Math.cos(a), q.y + 24 * Math.sin(a), silver, 1.8));
      }
    });
  }
  bird(g, cx, cy, d.angle(f), size * 1.9, orange, Math.sin(t * 14.5 + f * 2.399));
  const jam = during(t, 122.36, 122.62, 123.06, 123.40);
  if (jam > .01) tint(g, jam, () => {
    for (const q of positions) stroke(g, cx, cy, q.x, q.y, '#c9c9c5', 1.3);
  });
  g.restore();
  ring2(g, cx, cy, r, '#bdbdb9', 2);
  const readout = step(.35, 1, amount);
  const shown = Math.round(tally);
  const pulse = 1 + .05 * Math.pow(1 - (tally - Math.floor(tally)), 7);
  tint(g, readout, () => {
    g.save(); g.translate(826, 783); g.scale(pulse, pulse);
    text(g, String(shown), 0, 0, 65, {font: 'mono', color: orange});
    g.restore();
    text(g, '圈内邻居', 831, 840, 26, {color: silver});
  });
  g.restore();
}

const ISOLATED_BIRD = 130;
function flockMean(d) {
  let mx = 0, my = 0;
  for (let i = 0; i < N; i++) { mx += d.x(i); my += d.y(i); }
  return [mx / N, my / N];
}

let hawkPackPlan = null;
function getHawkPackPlan() {
  if (hawkPackPlan) return hawkPackPlan;
  const d0 = captureResearch(107.4);
  const foc = d0.focus, fx = d0.x(foc), fy = d0.y(foc);
  const all = [];
  for (let i = 0; i < N; i++) {
    if (i === foc || i === ISOLATED_BIRD) continue;
    const dx = d0.x(i) - fx, dy = d0.y(i) - fy;
    all.push({ i, r0: Math.hypot(dx, dy), a0: Math.atan2(dy, dx) });
  }
  all.sort((a, b) => a.r0 - b.r0);
  const K = 104;
  const picked = all.slice(0, K);
  const chosenSet = new Set(picked.map(item => item.i));
  const rings = [0, 14, 38, 68, K];
  const items = [];
  for (let rIdx = 0; rIdx < rings.length - 1; rIdx++) {
    const lo = rings[rIdx], hi = rings[rIdx + 1], slice = picked.slice(lo, hi);
    const count = slice.length;
    const byAngle = slice.map((item, k) => ({ ...item, rankIdx: lo + k })).sort((a, b) => a.a0 - b.a0);
    const angleOffset = rIdx * 0.43;
    for (let m = 0; m < count; m++) {
      const it = byAngle[m];
      const frac = it.rankIdx / (K - 1);
      const slotR = Math.min(34.7, Math.max(4.8,
        4.8 + 29.5 * Math.sqrt((it.rankIdx + 0.45) / K) + 0.55 * Math.sin(it.i * 12.73)));
      const evenA = -Math.PI + ((m + 0.5) / count) * Math.PI * 2 + angleOffset;
      let da = evenA - it.a0;
      while (da > Math.PI) da -= Math.PI * 2;
      while (da < -Math.PI) da += Math.PI * 2;
      const slotA = it.a0 + da * 0.62;
      const tStart = 107.25 + 2.45 * Math.pow(frac, 0.90);
      const tEnd = 110.10 + 4.55 * Math.pow(frac, 0.95);
      items.push({ id: it.i, slotR, slotA, tStart, tEnd });
    }
  }
  hawkPackPlan = { items, chosenSet };
  return hawkPackPlan;
}

function educateMetric(raw, t, lite = false) {
  const usePack = t >= 107.20 && t < 123.85;
  if (!usePack) return raw;
  const focus = raw.focus;
  const x = new Float32Array(N), y = new Float32Array(N), angles = lite ? null : new Float32Array(N);
  for (let i = 0; i < N; i++) {
    x[i] = raw.x(i); y[i] = raw.y(i);
    if (!lite) angles[i] = raw.angle(i);
  }
  const fx = x[focus], fy = y[focus];
  let packLevel = 0;
  const plan = getHawkPackPlan();
  const release = 1 - step(123.35, 123.85, t);
  const rawPrev = (!lite && t > 107.25) ? captureResearch(t - 0.05) : raw;
  const pfx = rawPrev.x(focus), pfy = rawPrev.y(focus);
  let uSum = 0;
  for (const item of plan.items) {
    const i = item.id;
    const u = step(item.tStart, item.tEnd, t) * release;
    uSum += u;
    if (u <= 0.0005) continue;
    const jitterX = 0.45 * Math.sin(t * 2.1 + i * 1.7);
    const jitterY = 0.45 * Math.cos(t * 1.9 + i * 2.3);
    const tx = fx + item.slotR * Math.cos(item.slotA) + jitterX;
    const ty = fy + item.slotR * Math.sin(item.slotA) + jitterY;
    const nx = raw.x(i) * (1 - u) + tx * u;
    const ny = raw.y(i) * (1 - u) + ty * u;
    x[i] = nx; y[i] = ny;
    if (!lite && u > 0.02 && u < 0.96 && release > 0.5) {
      const uPrev = step(item.tStart, item.tEnd, t - 0.05) * release;
      const ptx = pfx + item.slotR * Math.cos(item.slotA) + jitterX;
      const pty = pfy + item.slotR * Math.sin(item.slotA) + jitterY;
      const px = rawPrev.x(i) * (1 - uPrev) + ptx * uPrev;
      const py = rawPrev.y(i) * (1 - uPrev) + pty * uPrev;
      const vx = nx - px, vy = ny - py, spd = Math.hypot(vx, vy);
      if (spd > 0.18) {
        const moveA = Math.atan2(vy, vx);
        let da = moveA - angles[i];
        while (da > Math.PI) da -= Math.PI * 2;
        while (da < -Math.PI) da += Math.PI * 2;
        const wAng = Math.sin(Math.PI * u) * Math.min(0.85, spd / 1.4);
        angles[i] += da * wAng;
      }
    }
  }
  packLevel = uSum / plan.items.length;
  const holdOutside = during(t, 111.5, 113.5, 123.35, 123.85);
  if (holdOutside > 0) {
    for (let i = 0; i < N; i++) {
      if (i === focus || plan.chosenSet.has(i)) continue;
      const dx = x[i] - fx, dy = y[i] - fy, r = Math.hypot(dx, dy);
      if (r < 38.5) {
        const s = 38.5 / Math.max(r, 0.1);
        x[i] = fx + dx * (1 - holdOutside + holdOutside * s);
        y[i] = fy + dy * (1 - holdOutside + holdOutside * s);
      }
    }
  }
  if (lite) {
    return { ...raw, focus, x: i => x[i], y: i => y[i] };
  }
  const R2 = radius * radius;
  const rank = new Int16Array(N);
  let count = 0;
  for (let i = 0; i < N; i++) {
    if (i !== focus && (x[i] - fx) ** 2 + (y[i] - fy) ** 2 <= R2) {
      rank[i] = 1;
      count++;
    }
  }
  const neighborCache = new Map();
  const neighbors = i => {
    if (neighborCache.has(i)) return neighborCache.get(i);
    const xi = x[i], yi = y[i];
    let c = 0;
    for (let j = 0; j < N; j++) {
      if (j === i) continue;
      if ((x[j] - xi) ** 2 + (y[j] - yi) ** 2 <= R2) c++;
    }
    neighborCache.set(i, c);
    return c;
  };
  return {
    ...raw,
    focus,
    count,
    x: i => x[i],
    y: i => y[i],
    angle: i => angles[i],
    rank: i => rank[i],
    neighbors,
    educated: { pack: packLevel, empty: 0, count, isolatedFocus: false },
  };
}

// mode:'hawk' 鹰穿群避让残影（不带固定半径圈与邻居读数）；'lens' 放大镜逐条点亮（不带鹰）。
export function radiusStudy(g, p, t, mode) {
  const d = educateMetric(captureResearch(t), t);
  const rawZ = d.z * key(t, [[88.5, 1.85], [91, 1.03], [98, .97], [101.5, .97], [103, 1.72], [111, 1.72], [115, 1.10], [123.4, 1.10], [124.2, 1.55]]);
  const cy = key(t, [[88.5, 630], [91, 704], [101.6, 704], [105, 565], [112.5, 600], [115, 757], [123.4, 757], [124.6, 605], [128, 600], [130.8, 615]]);
  const lens = mode === 'lens' ? during(t, 113.5, 114.63, 122.93, 123.67) : 0;
  const [mx, my] = flockMean(d);
  let v = view(d, rawZ, 530, cy);
  if (lens > 0) {
    const span = Math.max(1, d.y(d.focus) - Math.min(d.y(denseCases[0]), d.y(denseCases[1])));
    const wideZoom = Math.min(1.55, 235 / span);
    const wideX = 540 - d.x(d.focus) * wideZoom, wideY = 434 - d.y(d.focus) * wideZoom;
    v = view(d, mix(rawZ, wideZoom, lens), mix(530, wideX, lens), mix(cy, wideY, lens));
  }
  const wake = mode === 'hawk' ? during(t, 106.0, 106.45, 109.1, 109.65) : 0;
  const history = wake > 0.01 ? Array.from({length: 9}, (_, k) => {
    const at = Math.max(88.5, t - k / 30);
    return educateMetric(captureResearch(at), at, true);
  }) : null;
  g.fillStyle = black; g.fillRect(0, 0, W, H);
  g.save(); g.beginPath(); g.rect(0, 0, W, 1115); g.clip();
  if (mode === 'lens') showCases(g, p, v, t, denseCases, during(t, 112.1, 115.1, 123.5, 124.6), true);
  const links = step(98.42, 99.43, t) * (1 - step(123.65, 124.0, t));
  tint(g, 1 - .14 * lens, () => flock(g, p, v, t, {
    links: links * (1 - lens), bright: t < 103 || lens > .7, size: mix(6.35 + 1.05 * rawZ, 1.40, lens),
    wake, history, withHawk: mode === 'hawk',
  }));
  if (lens > 0) {
    tint(g, lens, () => dot(g, v.X(d.focus), v.Y(d.focus), 3.3, orange));
    magnifiedNeighborhood(g, p, d, v, t, lens);
  }
  g.restore();
}

// ---- 视锥快门装置（src/film-research.js stereoRig/fieldFlight/projectFlockCube） ----
const shutterTime = 140.30;
const fieldSubject = 83;
const fieldTarget = {x: 540, y: 378};
const rigProjection = {
  target: [512, 21.406],
  lenses: [[316.052, 284.999], [707.948, 284.999]],
};
const CUBE_VERTS = [
  [-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1],
  [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1],
];
const CUBE_EDGES = [
  [0, 1], [1, 2], [2, 3], [3, 0],
  [4, 5], [5, 6], [6, 7], [7, 4],
  [0, 4], [1, 5], [2, 6], [3, 7],
];
function projectFlockCube(t, scale = 1) {
  const hw = 196 * scale, hh = 110 * scale, hd = 128 * scale;
  const yaw = 0.25 + 0.045 * Math.sin((t - 138.2) * 0.72);
  const pitch = 0.23;
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const fl = 1350;
  const proj = (px, py, pz) => {
    const rx = px * cy + pz * sy;
    const rz1 = -px * sy + pz * cy;
    const ry = py * cp - rz1 * sp;
    const rz = py * sp + rz1 * cp;
    const persp = fl / (fl - rz);
    return { x: fieldTarget.x + rx * persp, y: fieldTarget.y + ry * persp, z: rz };
  };
  const pts = CUBE_VERTS.map(([ux, uy, uz]) => proj(ux * hw, uy * hh, uz * hd));
  let farIdx = 0;
  for (let i = 1; i < pts.length; i++) if (pts[i].z < pts[farIdx].z) farIdx = i;
  return { pts, farIdx, proj, hw, hh, hd };
}
function fieldFlight(g, p, t) {
  const at = Math.min(t, shutterTime);
  const d = captureResearch(88.5 + (at - 133) * .86);
  const [mx, my] = flockMean(d);
  const approach = step(136.80, 139.55, at);
  const fx = mix(d.x(fieldSubject), mx, approach);
  const fy = mix(d.y(fieldSubject), my, approach);
  let maxDx = 1, maxDy = 1;
  for (let i = 0; i < N; i++) {
    const dx = d.x(i) - mx, dy = d.y(i) - my;
    const px = .98 * dx + .37 * dy, py = .64 * dy - .10 * dx;
    maxDx = Math.max(maxDx, Math.abs(px));
    maxDy = Math.max(maxDy, Math.abs(py));
  }
  const cubeFit = Math.min(156 / maxDx, 82 / maxDy, 0.92);
  const x = key(at, [[133, 780], [135.63, 590], [137.0, 518], [138.2, 544], [shutterTime, fieldTarget.x]]);
  const y = key(at, [[133, 560], [135.63, 465], [137.0, 425], [138.2, 390], [shutterTime, fieldTarget.y]]);
  const wideZoom = key(at, [[133, 3.55], [135.78, 2.55], [137.27, 2.15], [138.9, 1.15], [shutterTime, cubeFit]]);
  const zoom = mix(wideZoom, cubeFit, step(138.35, 139.65, at));
  function heading(i) {
    const u = Math.cos(d.angle(i)), v = Math.sin(d.angle(i));
    return Math.atan2(.64 * v - .10 * u, .98 * u + .37 * v);
  }
  for (let i = 0; i < N; i++) {
    const dx = d.x(i) - fx, dy = d.y(i) - fy;
    const sx = x + (.98 * dx + .37 * dy) * zoom, sy = y + (.64 * dy - .10 * dx) * zoom;
    if (sx < -22 || sx > W + 22 || sy < -22 || sy > 1095) continue;
    const depth = 0.5 + 0.5 * Math.tanh((-0.22 * dx + 0.55 * dy) / 70);
    const shade = Math.round(mix(124, 34, depth));
    const color = 'rgb(' + shade + ',' + shade + ',' + (shade - 2) + ')';
    const size = (0.68 + 0.52 * depth) * mix(7.8, 3.6, approach);
    bird(g, sx, sy, heading(i), size, color, Math.sin((at - 133) * (8.4 + i % 7 * .27) + i * 2.399));
  }
}
export function stereoRig(g, p, t, layer, camera) {
  const scale = mix(.88, 1.08, step(137.0, 139.25, t));
  const rigOriginX = fieldTarget.x - 512 * scale;
  const rigOriginY = fieldTarget.y - 21.406 * scale;
  const cast = step(138.45, 139.65, t);
  const cubeIn = step(138.80, 139.75, t);
  const exposure = during(t, shutterTime - .035, shutterTime + .01, shutterTime + .047, shutterTime + .17);
  const screenLenses = rigProjection.lenses.map(([lx, ly]) => [rigOriginX + lx * scale, rigOriginY + ly * scale]);
  const cube = projectFlockCube(t, mix(0.92, 1.0, cubeIn));

  const frustums = screenLenses.map(([lx, ly], camIdx) => {
    const vTL = cube.pts[0], vTR = cube.pts[1], vBR = cube.pts[6], vBL = cube.pts[7];
    const poly = camIdx === 0
      ? [vBL, cube.pts[4], vTL, vTR, cube.pts[5], vBR]
      : [vBL, cube.pts[4], vTL, vTR, cube.pts[5], vBR];
    const rays = camIdx === 0
      ? [vBL, vBR, vTL, vTR]
      : [vBL, vBR, vTL, vTR];
    return { lx, ly, poly, rays, vTL, vTR, vBL, vBR };
  });

  if (layer === 'back' || layer === 'all') {
    if (cast > 0.005) {
      g.save();
      for (const f of frustums) {
        const pC = { x: mix(f.lx, fieldTarget.x, cast), y: mix(f.ly, fieldTarget.y, cast) };
        const coneGrad = g.createLinearGradient(f.lx, f.ly, fieldTarget.x, f.vTL.y);
        coneGrad.addColorStop(0, exposure > 0.05 ? 'rgba(223,140,103,' + (0.17 * exposure + 0.06).toFixed(3) + ')' : 'rgba(92,94,90,0.095)');
        coneGrad.addColorStop(0.55, exposure > 0.05 ? 'rgba(223,140,103,' + (0.10 * exposure + 0.03).toFixed(3) + ')' : 'rgba(92,94,90,0.038)');
        coneGrad.addColorStop(1, exposure > 0.05 ? 'rgba(223,140,103,' + (0.05 * exposure + 0.01).toFixed(3) + ')' : 'rgba(92,94,90,0.012)');
        g.fillStyle = coneGrad;
        g.beginPath();
        g.moveTo(f.lx, f.ly);
        for (const pt of f.poly) g.lineTo(mix(f.lx, pt.x, cast), mix(f.ly, pt.y, cast));
        g.closePath();
        g.fill();
        for (let r = 0; r < f.rays.length; r++) {
          const pt = f.rays[r];
          const ex = mix(f.lx, pt.x, cast), ey = mix(f.ly, pt.y, cast);
          const isOuter = r < 2;
          stroke(g, f.lx, f.ly, ex, ey,
            isOuter ? 'rgba(98,98,94,0.62)' : 'rgba(116,116,112,0.40)',
            isOuter ? 1.65 : 1.20);
        }
        g.save(); g.setLineDash([4, 6]);
        stroke(g, f.lx, f.ly, pC.x, pC.y, 'rgba(135,135,130,0.34)', 1.0);
        g.restore();
      }
      g.restore();
    }
    if (cubeIn > 0.005) {
      g.save();
      g.globalAlpha *= cubeIn;
      const floorPts = [cube.pts[3], cube.pts[2], cube.pts[6], cube.pts[7]];
      g.fillStyle = 'rgba(72,74,72,0.038)';
      g.beginPath();
      g.moveTo(floorPts[0].x, floorPts[0].y);
      for (let k = 1; k < 4; k++) g.lineTo(floorPts[k].x, floorPts[k].y);
      g.closePath();
      g.fill();

      for (let s = -1; s <= 1; s++) {
        const frac = s * 0.5;
        const a = cube.proj(-cube.hw, cube.hh, frac * cube.hd);
        const b = cube.proj(cube.hw, cube.hh, frac * cube.hd);
        stroke(g, a.x, a.y, b.x, b.y, 'rgba(128,128,123,0.22)', 0.9);
        const c = cube.proj(frac * cube.hw, cube.hh, -cube.hd);
        const d2 = cube.proj(frac * cube.hw, cube.hh, cube.hd);
        stroke(g, c.x, c.y, d2.x, d2.y, 'rgba(128,128,123,0.22)', 0.9);
      }

      g.save(); g.setLineDash([5, 5]);
      for (const [a, b] of CUBE_EDGES) {
        if (a !== cube.farIdx && b !== cube.farIdx) continue;
        stroke(g, cube.pts[a].x, cube.pts[a].y, cube.pts[b].x, cube.pts[b].y, 'rgba(116,116,112,0.52)', 1.25);
      }
      g.restore();
      g.restore();
    }
    g.save();
    g.translate(rigOriginX, rigOriginY);
    g.scale(scale, scale);
    for (const x of [222, 802]) {
      g.save(); g.translate(x, 600); g.scale(1, .14);
      const shadow = g.createRadialGradient(0, 0, 2, 0, 0, 120);
      shadow.addColorStop(0, 'rgba(35,35,33,.18)'); shadow.addColorStop(1, 'rgba(35,35,33,0)');
      g.fillStyle = shadow; g.fillRect(-120, -120, 240, 240); g.restore();
    }
    if (camera) g.drawImage(camera, 0, 0);
    tint(g, during(t, 138.35, 138.95, 140.43, 140.72), () => {
      const y = 659;
      stroke(g, 224, y, 394, y, '#92928f', 1.3); stroke(g, 630, y, 800, y, '#92928f', 1.3);
      stroke(g, 224, y - 6, 224, y + 6, '#92928f', 1.3); stroke(g, 800, y - 6, 800, y + 6, '#92928f', 1.3);
      text(g, '基线 25 m · 拍摄示意', 512, y, 22, {color: '#5d5d5a', align: 'center', weight: 500});
    });
    g.restore();
  }

  if (layer === 'front' || layer === 'all') {
    if (cubeIn > 0.005) {
      g.save();
      g.globalAlpha *= cubeIn;
      for (const [a, b] of CUBE_EDGES) {
        if (a === cube.farIdx || b === cube.farIdx) continue;
        const isNear = a >= 4 && b >= 4;
        stroke(g, cube.pts[a].x, cube.pts[a].y, cube.pts[b].x, cube.pts[b].y,
          isNear ? 'rgba(66,67,64,0.82)' : 'rgba(92,93,89,0.62)',
          isNear ? 1.85 : 1.4);
      }
      for (const [a, b] of CUBE_EDGES) {
        const pa = cube.pts[a], pb = cube.pts[b];
        const fTick = 0.085;
        const col = (a === cube.farIdx || b === cube.farIdx) ? 'rgba(223,140,103,0.48)' : 'rgba(223,140,103,0.88)';
        stroke(g, pa.x, pa.y, mix(pa.x, pb.x, fTick), mix(pa.y, pb.y, fTick), col, 2.2);
        stroke(g, pb.x, pb.y, mix(pb.x, pa.x, fTick), mix(pb.y, pa.y, fTick), col, 2.2);
      }
      const pX = cube.pts[6];
      const pY = cube.pts[0];
      const pZ = cube.pts[7];
      const minTopY = Math.min(cube.pts[0].y, cube.pts[1].y, cube.pts[4].y, cube.pts[5].y);
      text(g, 'X', pX.x + 16, pX.y + 4, 17, {font: 'mono', weight: 600, color: '#63635f', align: 'left'});
      text(g, 'Y', pY.x - 15, pY.y - 4, 17, {font: 'mono', weight: 600, color: '#63635f', align: 'right'});
      text(g, 'Z', pZ.x - 15, pZ.y + 6, 17, {font: 'mono', weight: 600, color: '#63635f', align: 'right'});
      text(g, '3D 重建空间', fieldTarget.x, minTopY - 24, 22, {weight: 500, color: '#5a5a56', align: 'center'});
      g.restore();
    }
    tint(g, exposure, () => {
      for (const f of frustums) {
        for (const pt of f.rays) stroke(g, f.lx, f.ly, pt.x, pt.y, orange, 2.2);
        ring2(g, f.lx, f.ly, 13 * scale, orange, 2.4);
      }
      for (const [a, b] of CUBE_EDGES) {
        if (a === cube.farIdx || b === cube.farIdx) continue;
        stroke(g, cube.pts[a].x, cube.pts[a].y, cube.pts[b].x, cube.pts[b].y, orange, 2.4);
      }
    });
  }
}
export function researchDesk(g, p, t, camera) {
  const grad = g.createLinearGradient(0, 0, 0, 1440);
  grad.addColorStop(0, '#efefed'); grad.addColorStop(1, '#dfdfdc');
  g.fillStyle = grad; g.fillRect(0, 0, 1080, 1440);
  const rigVis = during(t, 137.28, 138.45, shutterTime + .10, 140.97);
  tint(g, rigVis, () => stereoRig(g, p, t, 'back', camera));
  tint(g, 1, () => fieldFlight(g, p, t));
  tint(g, rigVis, () => stereoRig(g, p, t, 'front', camera));
}
// PNAS 结论卡（无照片；上浮、划线与译注按原时间函数）。
export function paper(g, p, t) {
  const slide = step(142.9, 143.8, t), exit = step(146.0, 147.4, t);
  tint(g, slide * (1 - exit), () => {
    g.save(); g.translate(535, 811 + 165 * (1 - slide) - 90 * exit);
    g.rotate(mix(-.095, -.027, slide) + .010 * (t - 143));
    g.shadowColor = 'rgba(65,62,58,.28)'; g.shadowBlur = 24; g.shadowOffsetY = 14;
    g.fillStyle = '#f9f8f5'; g.fillRect(-410, -172, 820, 344); g.shadowColor = 'transparent';
    text(g, 'PNAS', -364, -110, 77, {color: '#262624', font: 'serif', weight: 700});
    text(g, 'M. Ballerini et al.  /  2008', 358, -99, 22, {color: '#565652', font: 'serif', align: 'right', weight: 500});
    stroke(g, -362, -54, 362, -54, '#777771', 1.5);
    const left = -362, baseline = 40;
    const prefix = 'depends on ', conclusion = 'topological rather than metric distance';
    g.font = '600 33px "Times New Roman",serif';
    g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillStyle = '#252525';
    g.fillText('Interaction ruling animal collective behavior', left, -5);
    g.fillText(prefix + conclusion + ':', left, baseline);
    const mark = step(145.30, 145.92, t);
    if (mark) {
      const phraseX = left + g.measureText(prefix).width;
      const bounds = g.measureText(conclusion);
      const start = phraseX - bounds.actualBoundingBoxLeft, end = phraseX + bounds.actualBoundingBoxRight;
      const y = baseline + bounds.actualBoundingBoxDescent + 5;
      stroke(g, start, y, mix(start, end, mark), y, '#df8c67', 3.5);
    }
    text(g, 'Evidence from a field study', left, 81, 30, {color: '#252525', font: 'serif', weight: 500});
    text(g, '105 (4)  ·  1232–1237', -362, 130, 19, {color: '#575754', font: 'mono', weight: 500});
    g.restore();
  });
}
export function paperDesk(g, p, t) {
  const grad = g.createLinearGradient(0, 0, 0, 1440);
  grad.addColorStop(0, '#efefed'); grad.addColorStop(1, '#dfdfdc');
  g.fillStyle = grad; g.fillRect(0, 0, 1080, 1440);
  paper(g, p, t);
}
