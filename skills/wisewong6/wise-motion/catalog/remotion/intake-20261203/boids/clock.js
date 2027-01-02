// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
// 成片秒 → 源时间轴的分段线性锚点，与原工程 src/film-clock.js 完全一致；
// 开场画面时钟 openingVisualTime 与 src/film-field.js 一致。
const ANCHORS = [
  [0.000, 0.000], [4.630, 7.775], [9.025, 11.805], [14.425, 16.840], [20.865, 22.950],
  [25.745, 27.765], [29.065, 30.803], [32.485, 35.013], [37.595, 40.160], [44.485, 48.500],
  [50.000, 54.170], [57.677, 62.500], [64.127, 68.400], [72.367, 77.770], [75.112, 80.300],
  [81.582, 86.750], [83.216, 88.500], [90.116, 95.050], [98.126, 103.350], [100.802, 106.710],
  [108.155, 114.340], [118.112, 124.040], [127.510, 133.380], [133.995, 138.450], [136.220, 140.250],
  [141.470, 147.460], [145.715, 151.490], [147.340, 153.080], [148.640, 154.390], [153.268, 158.850],
  [155.988, 161.440], [160.083, 165.710], [164.878, 170.760], [166.826, 172.820], [170.776, 177.140],
  [178.941, 185.320], [180.866, 186.970], [182.431, 188.760], [185.487, 191.640], [189.981, 196.960],
  [194.340, 201.990], [200.185, 208.083], [204.803, 212.448], [216.445, 223.263], [219.682, 226.500],
];
export const SOURCE_DURATION = 226.5;
export function playbackToSource(t) {
  const p = Number(t) || 0;
  if (p <= ANCHORS[0][0]) return ANCHORS[0][1];
  for (let i = 1; i < ANCHORS.length; i++) {
    const [p0, s0] = ANCHORS[i - 1], [p1, s1] = ANCHORS[i];
    if (p <= p1) return s0 + (p - p0) / (p1 - p0) * (s1 - s0);
  }
  return SOURCE_DURATION;
}
function sourceToPlayback(t) {
  const s = Number(t) || 0;
  if (s <= ANCHORS[0][1]) return ANCHORS[0][0];
  for (let i = 1; i < ANCHORS.length; i++) {
    const [p0, s0] = ANCHORS[i - 1], [p1, s1] = ANCHORS[i];
    if (s <= s1) return p0 + (s - s0) / (s1 - s0) * (p1 - p0);
  }
  return ANCHORS[ANCHORS.length - 1][0];
}
// 开场（源 0–5 播放秒）的整体加速画面时钟：先快后慢，平滑落到源时间轴上。
export function openingVisualTime(t) {
  const pb = sourceToPlayback(t);
  const a = 2.80, b = 5.00;
  if (pb >= b) return t;
  const targetAtB = playbackToSource(b);
  const slopeAtB = (playbackToSource(b + 0.05) - targetAtB) / 0.05;
  const shiftB = targetAtB - slopeAtB * b;
  if (!(shiftB > 0)) return t;
  const totalArea = a + 0.5 * (b - a);
  const extraRate = shiftB / totalArea;
  let area;
  if (pb <= a) area = Math.max(0, pb);
  else {
    const u = (pb - a) / (b - a);
    area = a + (b - a) * (u - u * u * u + 0.5 * u * u * u * u);
  }
  return Math.max(0, pb) * slopeAtB + extraRate * area;
}
