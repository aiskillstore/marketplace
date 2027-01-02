// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
export const TAU = Math.PI * 2;
export const clamp01 = x => Math.max(0, Math.min(1, x));
export const seg = (t, a, b) => b > a ? clamp01((t-a)/(b-a)) : Number(t >= a);
export const lerp = (a, b, u) => a + (b-a)*u;
export function sez(t, a, b) {
  const u = seg(t,a,b);
  return u*u*(3-2*u);
}
