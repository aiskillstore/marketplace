// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
// 按原工程 shot.js 的取镜与时间映射，只画规格选定的单个子镜；字幕、页脚与片尾人物不搬。
import './scenes/kit.js';
import './scenes/s1.js';
import './scenes/s2.js';
import './scenes/s3.js';
import './scenes/s4.js';
import './scenes/s5.js';
import './scenes/s6.js';
import './scenes/s7.js';
import './scenes/request-card.js';
import { sourceTime } from './specs.js';
// K.useTokenization 的 voiceClock 读 window.__cfg 的字幕节拍；这里固定为 p03 页的配置。
if (typeof window !== 'undefined' && window.K) {
  window.__cfg = { cues: [[0.31425, '在我们输入之后'], [1.46425, '你的问题和历史对话先被整理到一起'], [4.159291, '再被切分成 【Token】'], [5.484291, '贴上模型唯一认得的编号']], dur: 7.56125 };
  window.K.useTokenization();
}
const W = 1080, H = 1440, DIP = 0.16;
const fonts = new WeakMap();
function fontUrl(assetBase) { return new URL('../../knowledge-video/SmileySans-Oblique.otf', assetBase).href; }
function prepareFont(document, assetBase) {
  let entry = fonts.get(document);
  if (!entry) {
    const face = new FontFace('Smiley Sans', `url(${JSON.stringify(fontUrl(assetBase))})`, { weight: '400', style: 'normal' });
    entry = { count: 0, face, promise: face.load().then(f => { document.fonts.add(f); return f; }) };
    fonts.set(document, entry);
  }
  entry.count++;
  return {
    ready: entry.promise,
    release() { if (--entry.count === 0) { fonts.delete(document); entry.promise.then(f => { if (!entry.count) document.fonts.delete(f); }, () => {}); } },
  };
}
function animationTime(t, a) {
  if (!a) return t;
  for (let j = 1; j < a.length; j++) if (t <= a[j][0]) {
    const [x0, y0] = a[j - 1], [x1, y1] = a[j];
    return y0 + (y1 - y0) * Math.max(0, Math.min(1, (t - x0) / Math.max(.001, x1 - x0)));
  }
  return a[a.length - 1][1];
}
export function createInferenceMotion(host, spec, assetBase, { width = 640, height = 360 } = {}) {
  const doc = host.ownerDocument, K = window.K, mount = doc.createElement('div');
  host.append(mount);
  const shadow = mount.attachShadow({ mode: 'open' }), [x, y, w, h] = spec.view, scale = Math.min(width / w, height / h);
  shadow.innerHTML = `<style>*{box-sizing:border-box;margin:0;padding:0}.viewport{position:absolute;left:${(width - w * scale) / 2}px;top:${(height - h * scale) / 2}px;width:${w}px;height:${h}px;overflow:hidden;transform:scale(${scale});transform-origin:0 0;background:#050505}#root{position:absolute;left:${-x}px;top:${-y}px;width:${W}px;height:${H}px}</style><div class="viewport"><div id="root"><canvas id="cv" width="${W}" height="${H}"></canvas></div></div>`;
  const cv = shadow.querySelector('#cv'), g = cv.getContext('2d');
  if (!g) throw Error('当前环境无法准备绘图画布');
  const state = {};
  function paint(seconds) {
    const t = Math.max(0, Math.min(spec.page.dur, sourceTime(spec, seconds) - spec.page.pageStart));
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.setLineDash([]);
    g.fillStyle = '#050505'; g.fillRect(0, 0, W, H);
    const bg = g.createRadialGradient(540, 700, 0, 540, 700, 900);
    bg.addColorStop(0, 'rgba(12,13,15,1)'); bg.addColorStop(.7, 'rgba(5,5,5,1)'); bg.addColorStop(1, 'rgba(3,3,3,1)');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    const animT = animationTime(t, spec.page.anchors);
    // 起点若落在子镜切换之前，照原页画上一个子镜的收尾帧（如 p12b 起点前的转盘落定）。
    const active = t < spec.at && spec.lead ? spec.lead : spec;
    const len = Math.max(.2, (active.animationEnd ?? spec.at + .2) - (active.animationAt ?? active.at));
    const local = (animT - (active.animationAt ?? active.at));
    const u = Math.max(0, Math.min(1.02, local / len));
    const act = active.act ?? K.SC[active.shot].period;
    const tt = Math.min(1, u / .95) * act;
    g.save();
    if (spec.layout) {
      g.translate(540, 640);
      g.scale(spec.layout.scale, spec.layout.scale);
      g.translate(-spec.layout.x, -spec.layout.y);
    }
    K.SC[active.shot].draw(g, tt, state, 1, t); // 末位是页内秒，与原 shot.js 的旁白时间参数一致
    g.restore();
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.setLineDash([]); g.setTransform(1, 0, 0, 1, 0, 0);
    // 子镜切换前后轻压亮度：数值与窗口都按原 shot.js 复刻。
    let dip = 0;
    for (const b of spec.page.bounds) { const d = Math.abs(t - b); if (d < DIP) { const z = 1 - d / DIP; dip = Math.max(dip, .55 * z * z * (3 - 2 * z)); } }
    if (dip > 0) { g.fillStyle = `rgba(5,5,5,${dip.toFixed(3)})`; g.fillRect(0, 0, W, H); }
    mount.dataset.sourceTime = String(t);
  }
  let destroyed = false;
  const font = prepareFont(doc, assetBase);
  const draw = seconds => { if (!destroyed) paint(seconds); };
  draw.ready = font.ready.then(() => { if (!destroyed) draw(0); });
  draw.destroy = (preserve = false) => {
    if (destroyed) return;
    destroyed = true;
    if (preserve) {
      // 目录静态缩略图不能序列化影子节点；把本帧固化为无脚本的独立页面。
      const copy = doc.createElement('div'); copy.innerHTML = shadow.innerHTML;
      const copies = copy.querySelectorAll('canvas');
      shadow.querySelectorAll('canvas').forEach((original, i) => {
        const img = doc.createElement('img');
        for (const a of copies[i].attributes) img.setAttribute(a.name, a.value);
        img.src = original.toDataURL();
        copies[i].replaceWith(img);
      });
      const frame = doc.createElement('iframe'); frame.title = '动效静态画面'; frame.setAttribute('aria-hidden', 'true');
      frame.style.cssText = `position:absolute;inset:0;width:${width}px;height:${height}px;border:0;pointer-events:none`;
      frame.srcdoc = `<!doctype html><style>html,body{margin:0;background:#050505;overflow:hidden}@font-face{font-family:"Smiley Sans";src:url(${JSON.stringify(fontUrl(assetBase))})}</style>` + copy.innerHTML;
      mount.replaceChildren(frame);
      const frozen = doc.createElement('div'); frozen.append(frame); mount.replaceWith(frozen);
    } else mount.remove();
    font.release();
  };
  draw.shadow = shadow;
  return draw;
}
