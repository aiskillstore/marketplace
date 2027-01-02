// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
// 每个片段一条规格：start/end/poster 为成片秒（与播放秒 1:1），view 为 1080×1440
// 源画布里的取景框；paint 选择绘制器，extra 携带场景参数（泳道编号等）。
export const SPECS = Object.freeze([
  {id: 'flash-turn-wave', name: '闪光转向波掠过鸟群', paint: 'field', start: 14.43, end: 20.76, poster: 17.12, view: [0, 80, 1080, 880], scene: 'sunset'},
  {id: 'flash-turn-wave', variant: 'opening', factory: 'flash-turn-wave-opening', name: '闪光转向波掠过鸟群', label: '开场编队盘旋转弯', paint: 'field', start: 1.31, end: 4.41, poster: 3.51, view: [0, 60, 1080, 800], scene: 'sunset'},
  {id: 'hawk-evade-wake', name: '群鸟避鹰拖出残影', paint: 'hawk', start: 99.92, end: 103.78, poster: 101.66, view: [140, 200, 940, 700], scene: 'radius'},
  {id: 'lane-compare-same-flock', name: '鸟群三泳道对照', paint: 'lanes', k: 2, start: 64.13, end: 72.31, poster: 68.88, view: [40, 110, 1000, 970], scene: 'rules'},
  {id: 'lane-compare-same-flock', variant: 'solo', factory: 'lane-compare-same-flock-solo', name: '鸟群三泳道对照', label: '单规则散沙', paint: 'lanes', k: 0, start: 38.29, end: 44.4, poster: 41.76, view: [0, 40, 1080, 1160], scene: 'rules'},
  {id: 'point-link-hit', variant: 'boids-magnifier', factory: 'boids-magnifier', name: '连线点亮目标', label: '放大镜逐条点亮连线', paint: 'lens', start: 107.35, end: 117.25, poster: 112.43, view: [200, 360, 820, 760], scene: 'radius'},
  {id: 'proximity-link-drift', variant: 'boids-squeeze', factory: 'boids-squeeze', name: '光点靠近连线', label: '点群挤紧迸散再连线', paint: 'squeeze', start: 144.78, end: 151.35, poster: 148.15, view: [0, 40, 1080, 1120], scene: 'neighbors'},
  {id: 'generative-point-morph', variant: 'boids-silhouette', factory: 'boids-silhouette', name: '立体点阵变形', label: '巨鸟云太阳三连变形', paint: 'finale', start: 178.72, end: 184.65, poster: 183.0, view: [0, 150, 1080, 900], scene: 'finale'},
  {id: 'generative-point-morph', variant: 'boids-whale', factory: 'boids-whale', name: '立体点阵变形', label: '群鸟聚成鲸鱼剪影', paint: 'finale', start: 194.35, end: 198.47, poster: 197.04, view: [0, 150, 1080, 900], scene: 'finale'},
  {id: 'dim-focus', variant: 'boids-split', factory: 'boids-split', name: '周围淡化聚焦', label: '一群鸟演两种飞散', paint: 'field', start: 25.22, end: 28.68, poster: 27.97, view: [0, 60, 1080, 880], scene: 'sunset'},
  {id: 'hud-target-lock', variant: 'boids-frustum', factory: 'boids-frustum', name: '准星锁定变色', label: '双机位快门框住鸟群', paint: 'frustum', start: 133.93, end: 136.69, poster: 136.28, view: [100, 160, 880, 920], scene: 'desk'},
  {id: 'axial-layer-reseat', variant: 'boids-desk', factory: 'boids-desk', name: '零件拆开复位', label: '设备分层拆开', paint: 'relay', start: 204.75, end: 209.7, poster: 207.33, view: [30, 110, 1000, 1080], scene: 'relay'},
  {id: 'axial-layer-reseat', variant: 'boids-desk-panorama', factory: 'boids-desk-panorama', name: '零件拆开复位', label: '缆线请求往返全景', paint: 'relay', start: 210.35, end: 215.09, poster: 211.64, view: [60, 260, 960, 800], scene: 'relay'},
  {id: 'weighted-node-signal', variant: 'boids-platter', factory: 'boids-platter', name: '节点传递光点', label: '星盘节点辐条流光', paint: 'finale', start: 200.63, end: 204.65, poster: 203.17, view: [110, 430, 880, 680], scene: 'finale'},
  {id: 'image-particles-wordmark', variant: 'boids-portrait', factory: 'boids-portrait', name: '图像散开聚字', label: '肖像裂解成群鸟飞离', paint: 'portrait', start: 216.48, end: 219.18, poster: 218.48, view: [280, 60, 800, 880], scene: 'outro'},
  {id: 'word-focus', variant: 'boids-gloss', factory: 'boids-gloss', name: '词语划线强调', label: '文献划线带出译注', paint: 'paper', start: 139.53, end: 140.84, poster: 140.26, view: [100, 600, 880, 440], scene: 'desk'},
  {id: 'seamless-scroll', variant: 'boids-reel', factory: 'boids-reel', name: '无缝滚动', label: '胶卷连拍逐格输送', paint: 'cine', start: 9.34, end: 13.85, poster: 12.34, view: [0, 120, 1080, 860], scene: 'sunset'},
].map(s => Object.freeze({rate: 1, factory: s.factory || s.id, duration: s.end - s.start, preview: s.poster - s.start, ...s})));
export function resolveSpec(id, variant) {
  const s = SPECS.find(s => s.id === id && (!variant || s.variant === variant));
  if (!s) throw Error('未找到鸟群视频动作：' + id + '/' + variant);
  return s;
}
export function sourceTime(spec, seconds) {
  if (!Number.isFinite(seconds)) throw TypeError('播放时间必须是有限数字');
  return Math.max(spec.start, Math.min(spec.end, spec.start + seconds * spec.rate));
}
