// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
// 《什么是推理框架》定稿工程所选片段。start/end/poster 为成片秒；播放秒与成片秒 1:1。
// page/pageStart 定位到页内秒；anchors 是各页 film-data 的 animationAnchors；
// at/animationAt/animationEnd 为子镜登记值，act 缺省时用场景自身 period；
// bounds 是页内其余子镜的起点（切换前后的压暗按原 shot.js 复刻）。
const P01_ANCHORS = [[0, 0], [0.12, 0.140259], [1.94, 1.385], [4.010042, 3.285], [6.785083, 4.95], [8.840084, 6.775], [11.700124, 9.497], [13.140125, 11.117], [16.013, 13.414]];
const P03_ANCHORS = [[0, 0], [0.31425, 0.325], [1.46425, 1.555], [4.159291, 3.13], [5.484291, 4.185], [7.56125, 6.564]];
const P05_ANCHORS = [[0, 0], [0.251958, 0.13551651452460856], [4.422, 2.895], [8.472041, 5.205], [11.327084, 6.245], [13.862126, 7.875], [16.356958333333335, 10.308]];
const P06_ANCHORS = [[0, 0], [0.515, 0.20713021491782557], [3.120042, 2.56], [6.685083, 4.395], [8.165083, 6.04], [10.440124, 7.415], [12.720166, 8.575], [13.815166, 10.425], [15.765208, 11.597], [19.464, 15.696]];
const P07_ANCHORS = [[0, 0], [0.425, 0.22951068053951149], [2.840042, 2.56], [4.715042, 3.250334], [6.465083, 4.035], [9.945084, 5.82], [11.940124, 9.175], [13.780167, 11.095], [15.865167, 13.355], [18.125208, 17.22], [21.700249, 19.415], [24.565248, 22.2], [27.095291, 24.3], [30.345291, 26.1], [33.94529, 27.5], [36.84, 29.748]];
const P08_ANCHORS = [[0, 0], [0.183083, 0.12905482184304484], [3.478125, 2.0], [6.278167, 3.4], [10.713209, 4.6], [13.393208, 7.5], [16.13325, 9.5], [18.502083333333335, 11.34]];
const P10_ANCHORS = [[0, 0], [0.495, 0.14699907989464808], [3.895042, 2.835], [6.590083, 6.23], [11.005124, 10.705], [13.330166, 11.302869], [16.385208, 11.948], [19.44, 13.74]];
const P11_ANCHORS = [[0, 0], [0.345, 1.445], [4.090042, 2.945], [7.635083, 4.95], [9.990125, 7.205], [13.056, 9.132]];
const P12_ANCHORS = [[0, 0], [0.271958, 0.20671293265243768], [3.027, 2.96], [5.247042, 5.005], [6.672041, 6.26], [7.727084, 7.235], [9.723208333333334, 8.964]];
const P13_ANCHORS = [[0, 0], [0.354625, 0.055454339536683266], [4.414667, 1.3], [8.184751, 2.6], [9.994793, 4.1], [10.774793, 5.1], [14.383625, 7.0]];
// p03 页的字幕节拍（K.useTokenization 的 voiceClock 需要 cfg.cues 与 cfg.dur）。
const P03_CUES = [[0.31425, '在我们输入之后'], [1.46425, '你的问题和历史对话先被整理到一起'], [4.159291, '再被切分成 【Token】'], [5.484291, '贴上模型唯一认得的编号']];
export const PAGES = Object.freeze({
  p01: Object.freeze({ n: '01', dur: 16.013, pageStart: 0, anchors: P01_ANCHORS, bounds: [11.437446], cues: null }),
  p03: Object.freeze({ n: '03', dur: 7.56125, pageStart: 31.332291666666666, anchors: P03_ANCHORS, bounds: [], cues: P03_CUES }),
  p05: Object.freeze({ n: '05', dur: 16.356958333333335, pageStart: 49.14154166666667, anchors: P05_ANCHORS, bounds: [4.044208], cues: null }),
  p06: Object.freeze({ n: '06', dur: 19.464, pageStart: 65.4985, anchors: P06_ANCHORS, bounds: [15.349243], cues: null }),
  p07: Object.freeze({ n: '07', dur: 36.84, pageStart: 84.9625, anchors: P07_ANCHORS, bounds: [11.16411, 21.293069], cues: null }),
  p08: Object.freeze({ n: '08', dur: 18.502083333333335, pageStart: 121.8025, anchors: P08_ANCHORS, bounds: [], cues: null }),
  p10: Object.freeze({ n: '10', dur: 19.44, pageStart: 168.232125, anchors: P10_ANCHORS, bounds: [8.533688], cues: null }),
  p11: Object.freeze({ n: '11', dur: 13.056, pageStart: 187.672125, anchors: P11_ANCHORS, bounds: [], cues: null }),
  p12: Object.freeze({ n: '12', dur: 9.723208333333334, pageStart: 200.728125, anchors: P12_ANCHORS, bounds: [2.776841], cues: null }),
  p13: Object.freeze({ n: '13', dur: 14.383625, pageStart: 210.45133333333334, anchors: P13_ANCHORS, bounds: [], cues: null }),
});
export const SPECS = Object.freeze([
  // 粒子面闪光结晶：整面曝光与升空结晶分两段。
  { id: 'prefill-flash-crystallize', name: '粒子面闪光结晶', variant: 'falling', label: '落场与曝光', scene: 'p05', shot: 'p05m', at: 4.044208, animationAt: 2.645, animationEnd: 10.308, start: 53.19, end: 58.0, poster: 57.24, view: [50, 220, 980, 800] },
  { id: 'prefill-flash-crystallize', name: '粒子面闪光结晶', variant: 'crystallize', label: '结晶升空出首字', factory: 'prefill-flash-crystallize-crystallize', scene: 'p05', shot: 'p05m', at: 4.044208, animationAt: 2.645, animationEnd: 10.308, start: 58.0, end: 63.28, poster: 60.48, view: [50, 90, 980, 920] },
  // 双织机滚动补位：单机留洞与双机对照分两段。
  { id: 'loom-roll-refill', name: '双织机滚动补位', variant: 'single', label: '左机空列成洞', scene: 'p08', shot: 'p08b', at: 0, animationAt: 0, animationEnd: 11.34, start: 125.28, end: 128.8, poster: 127.0, view: [180, 110, 720, 1080] },
  { id: 'loom-roll-refill', name: '双织机滚动补位', variant: 'pair', label: '双机对照与补位', factory: 'loom-roll-refill-pair', scene: 'p08', shot: 'p08b', at: 0, animationAt: 0, animationEnd: 11.34, start: 130.92, end: 138.0, poster: 133.3, view: [30, 110, 1020, 1080] },
  // 堆叠超线副本分摊：越线变红与副本分摊分两段。
  { id: 'load-stack-replica-share', name: '堆叠超线副本分摊', variant: 'overload', label: '堆叠越线变红', scene: 'p10', shot: 'p10l', at: 8.533688, animationAt: 8.2, animationEnd: 13.74, act: 6.6, layout: { x: 540, y: 665, scale: 1.04 }, start: 176.83, end: 181.93, poster: 181.53, view: [40, 170, 1000, 1010] },
  { id: 'load-stack-replica-share', name: '堆叠超线副本分摊', variant: 'replica', label: '副本飞分与消耗', factory: 'load-stack-replica-share-replica', scene: 'p10', shot: 'p10l', at: 8.533688, animationAt: 8.2, animationEnd: 13.74, act: 6.6, layout: { x: 540, y: 665, scale: 1.04 }, start: 184.63, end: 187.65, poster: 185.53, view: [40, 170, 1000, 1010] },
  // 派单光丝跨楼往返：只取往返本身。
  { id: 'bridge-dispatch-roundtrip', name: '派单光丝跨楼往返', scene: 'p10', shot: 'p10a', at: 0, animationAt: 0, animationEnd: 8.2, start: 170.95, end: 173.41, poster: 172.14, view: [40, 200, 1000, 950] },
  // 句子切开贴编号：只取切口与编号段。
  { id: 'sentence-split-numbering', name: '句子切开贴编号', scene: 'p03', shot: 'p03a', at: 3.731507, animationAt: 2.88, animationEnd: 6.564, start: 35.11, end: 38.73, poster: 36.83, view: [40, 400, 1000, 500] },
  // 车位预留改分块：预留画叉与散格落位分两段。
  { id: 'parking-reserved-to-paged', name: '车位预留改分块', variant: 'reserved', label: '整排预留画叉与绕行', scene: 'p07', shot: 'p07b', at: 21.293069, animationAt: 19.165, animationEnd: 29.748, start: 106.26, end: 112.56, poster: 109.81, view: [30, 150, 1020, 1010] },
  { id: 'parking-reserved-to-paged', name: '车位预留改分块', variant: 'paged', label: '分页散格落位', factory: 'parking-reserved-to-paged-paged', scene: 'p07', shot: 'p07b', at: 21.293069, animationAt: 19.165, animationEnd: 29.748, start: 114.26, end: 121.46, poster: 118.19, view: [30, 150, 1020, 1010] },
  // 光珠跨塔复制层段。
  { id: 'twin-tower-bead-copy', name: '光珠跨塔复制层段', scene: 'p07', shot: 'p07a', at: 11.16411, animationAt: 7.87, animationEnd: 19.165, start: 96.13, end: 102.26, poster: 100.39, view: [60, 120, 960, 1030] },
  // 光束绕行三角柱。
  { id: 'light-lap-impossible-triangle', name: '光束绕行三角柱', scene: 'p11', shot: 'p11p', at: 0, animationAt: 0, animationEnd: 9.132, act: 9, start: 187.9, end: 197.5, poster: 193.37, view: [80, 55, 920, 1130] },
  // 双球出字比花费。
  { id: 'twin-orb-typing-cost-race', name: '双球出字比花费', scene: 'p01', shot: 'p01b', at: 0, animationAt: 0, animationEnd: 9.247, start: 0, end: 6.78, poster: 3.44, view: [100, 140, 880, 1010] },
  // 数字滚动锁定成字。起点在上一子镜收尾的最后一拍，按原页照画（p12a 的落定帧）。
  { id: 'reel-roll-lock-to-word', name: '数字滚动锁定成字', scene: 'p12', shot: 'p12b', at: 2.776841, animationAt: 2.71, animationEnd: 8.964, act: 4.8, lead: { shot: 'p12a', animationAt: 0, animationEnd: 2.71, act: 7.8 }, start: 203.5, end: 210.09, poster: 207.32, view: [40, 70, 1000, 1110] },
  // 挂到已有条目下的三个示例。
  { id: 'scroll-brake', name: '滚动减速停住', variant: 'inference-wheel', label: '转盘减速停在扇区', factory: 'inference-wheel', scene: 'p12', shot: 'p12a', at: 0, animationAt: 0, animationEnd: 2.71, act: 7.8, start: 200.73, end: 202.76, poster: 201.95, view: [80, 100, 920, 1090] },
  { id: 'mindmap-follow', name: '光点树状分流', variant: 'inference-trunk', label: '干线分成三条光路', factory: 'inference-trunk', scene: 'p06', shot: 'p06t', at: 15.349243, animationAt: 11.347, animationEnd: 15.696, act: 5.9, start: 80.85, end: 83.57, poster: 81.99, view: [30, 140, 990, 990] },
  { id: 'timeline-progress', name: '时间轴依次点亮', variant: 'inference-journey', label: '光点过站点亮旅程', factory: 'inference-journey', scene: 'p13', shot: 'p13outro', at: 0, animationAt: 0, animationEnd: 7.0, act: 6.65, start: 210.45, end: 218.3, poster: 214.5, view: [40, 130, 1000, 1050] },
].map(s => Object.freeze({
  rate: 1, factory: s.factory || s.id, duration: s.end - s.start, preview: s.poster - s.start,
  page: PAGES[s.scene], ...s,
})));
export function resolveSpec(id, variant) {
  const s = SPECS.find(s => s.id === id && (!variant || s.variant === variant));
  if (!s) throw Error('未找到推理框架视频动作：' + id + '/' + variant);
  return s;
}
export function sourceTime(spec, seconds) {
  if (!Number.isFinite(seconds)) throw TypeError('播放时间必须是有限数字');
  return Math.max(spec.start, Math.min(spec.end, spec.start + seconds * spec.rate));
}
