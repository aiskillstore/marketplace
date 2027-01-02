// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
// 原工程为 GSAP 时间线；此处按公式复刻所选补间的缓动，并把每条补间写成
// 只依赖传入秒数的显式线段（起点值、终点值、时长、时间线绝对位置）。
export const clamp01 = p => Math.max(0, Math.min(1, p));

// GSAP 约定：power1=二次、power2=三次、power3=四次；缺省缓动为 power1.out。
export const EASE = {
  'linear': p => p,
  'power1.in': p => p * p,
  'power1.out': p => 1 - (1 - p) * (1 - p),
  'power1.inOut': p => (p < .5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2),
  'power2.in': p => p * p * p,
  'power2.out': p => 1 - Math.pow(1 - p, 3),
  'power2.inOut': p => (p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2),
  'power3.in': p => Math.pow(p, 4),
  'power3.out': p => 1 - Math.pow(1 - p, 4),
  'power3.inOut': p => (p < .5 ? 8 * Math.pow(p, 4) : 1 - Math.pow(-2 * p + 2, 4) / 2),
  'sine.in': p => 1 - Math.cos(p * Math.PI / 2),
  'sine.out': p => Math.sin(p * Math.PI / 2),
  'sine.inOut': p => -(Math.cos(Math.PI * p) - 1) / 2
};
// GSAP back.out(s)：1 + (s+1)(p-1)^3 + s(p-1)^2。
export const backOut = s => p => 1 + (s + 1) * Math.pow(p - 1, 3) + s * Math.pow(p - 1, 2);

// 一条属性上的顺序补间；每段必须写明 from（与前一段的 to 相同，便于核对）。
export function track(t, steps) {
  let v = steps.length ? steps[0].from : 0;
  for (const s of steps) {
    if (t >= s.at) {
      const p = clamp01(s.dur > 0 ? (t - s.at) / s.dur : 1);
      v = s.from + (s.to - s.from) * s.ease(p);
    }
  }
  return v;
}

const parseHex = hex => {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16 & 255, n >> 8 & 255, n & 255];
};
const mix = (a, b, p) => `rgb(${Math.round(a[0] + (b[0] - a[0]) * p)},${Math.round(a[1] + (b[1] - a[1]) * p)},${Math.round(a[2] + (b[2] - a[2]) * p)})`;
// 颜色补间；steps 的 from/to 写 #rrggbb 十六进制。
export function trackColor(t, steps) {
  let v = steps.length ? parseHex(steps[0].from) : [0, 0, 0];
  let out = mix(v, v, 0);
  for (const s of steps) {
    if (t >= s.at) {
      const p = clamp01(s.dur > 0 ? (t - s.at) / s.dur : 1);
      out = mix(parseHex(s.from), parseHex(s.to), s.ease(p));
    }
  }
  return out;
}

// autoAlpha：opacity 0 时把元素藏起，恢复时先可见再淡入，和 GSAP 行为一致。
export function applyAutoAlpha(el, value) {
  el.style.opacity = String(value);
  el.style.visibility = value > 0 ? 'visible' : 'hidden';
}
