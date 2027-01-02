// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
// 《AI 必装的 6 个 Skill》确认片段规格。成片秒减去各章在 index.html 里的起点即章内秒；
// rate 1，播放秒与章内秒 1:1。start/end/poster 均为章内秒。
export const CHAPTERS = Object.freeze({ch00: 0.00, ch01: 11.88, ch02: 43.66, ch03: 70.73, ch07: 190.98});
export const SPECS = Object.freeze([
  {id: 'material-like-pop', name: '填色放大回弹', variant: 'codex6skill-cards', label: '三卡轮流反白迸射线', scene: 'ch00-opening', chapterStart: 0.00, draw: 'cards', start: 9.42, end: 10.55, poster: 9.90, view: [400, 250, 1120, 480]},
  {id: 'radial-line-burst', name: '短线向外散开', variant: 'codex6skill-outro', label: '片尾图标按压迸光', scene: 'ch07-ending', chapterStart: 190.98, draw: 'outro', start: 5.00, end: 6.20, poster: 5.60, view: [560, 120, 800, 760]},
  {id: 'sparse-dial-counterturn', name: '刻度圆环反向旋转', variant: 'codex6skill-dial', label: '拨盘回弹对准指针', scene: 'ch00-opening', chapterStart: 0.00, draw: 'dial', start: 10.60, end: 11.85, poster: 11.10, view: [420, 70, 1080, 880]},
  {id: 'wipe', name: '擦除转场', variant: 'codex6skill-compare', label: '竖杆擦除前后对比', scene: 'ch03-taste-skill', chapterStart: 70.73, draw: 'compare', start: 10.70, end: 12.70, poster: 11.55, view: [190, 55, 1540, 874]}
].map(s => Object.freeze({rate: 1, factory: s.variant, duration: s.end - s.start, preview: s.poster - s.start, ...s})));
export function resolveSpec(id, variant) {
  const s = SPECS.find(s => s.id === id && (!variant || s.variant === variant));
  if (!s) throw Error('未找到该批次动作：' + id + '/' + variant);
  return s;
}
export function sourceTime(spec, seconds) {
  if (!Number.isFinite(seconds)) throw TypeError('播放时间必须是有限数字');
  return Math.max(spec.start, Math.min(spec.end, spec.start + seconds * spec.rate));
}
