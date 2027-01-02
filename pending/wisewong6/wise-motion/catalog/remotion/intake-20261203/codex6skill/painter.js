// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
// 与目录/Remotion 共用的绘制器：影子 DOM + 影子内样式，按当前秒直接求值一帧。
import {sourceTime} from './specs.js';
import {css as ch00css, buildTriple, buildDial} from './ch00.js';
import {css as ch07css, buildOutro} from './ch07.js';
import {css as ch03css, buildCompare} from './ch03.js';

// editorial-system.css 中本批场景用到的规则与变量（含字体角色）。
const BASE_CSS = `
.viewport,.stage{
  --studio-mid:#F2EFE9;--surface-panel:#FFFFFF;--dark-bg:#1A1A1A;
  --ink:#1A1A1A;--ink-mid:rgba(26,26,26,0.60);
  --data-rule:rgba(26,26,26,0.20);
  --data-orange:#D95E00;--data-orange-light:#DE7B2F;--data-orange-ink:#B24D00;--data-orange-tint:#EDD2BA;
  --accent:var(--data-orange);--accent-on-dark:var(--data-orange-light);
  --ch00-ink:var(--ink);--ch00-graphite:var(--ink-mid);--ch00-accent:var(--data-orange);
  --font-display:"SmileySans",sans-serif;--font-text:var(--font-display);--font-code:var(--font-display);--font-caption:var(--font-display);
  --type-display:112px;--type-metric:64px;--type-heading:48px;--type-caption:40px;--type-body:32px;--type-label:28px;--type-meta:24px;--type-micro:20px;
}
*{box-sizing:border-box;margin:0;padding:0}
.stage{position:absolute;width:1920px;height:1080px;overflow:visible;font-synthesis:none;-webkit-font-smoothing:antialiased;text-rendering:geometricPrecision;font-family:var(--font-text);color:var(--ink)}
.bg-studio{background:var(--studio-mid);color:var(--ink)}
.bg-dark{background:var(--dark-bg);color:var(--studio-mid)}
`;

// 得意黑与库内已有副本校验值相同，引用 catalog/assets/knowledge-video 里的那份，不重复携带。
const FONT_REL = '../../knowledge-video/SmileySans-Oblique.otf';
const fonts = new WeakMap();
function prepareFont(document, assetBase) {
  let entry = fonts.get(document);
  if (!entry) {
    const face = new FontFace('SmileySans', `url(${JSON.stringify(new URL(FONT_REL, assetBase).href)})`, {weight: '100 900', style: 'normal'});
    entry = {count: 0, face, promise: face.load().then(f => {document.fonts.add(f); return f;})};
    fonts.set(document, entry);
  }
  entry.count++;
  return {ready: entry.promise, release() {
    if (--entry.count === 0) {
      fonts.delete(document);
      entry.promise.then(f => {if (!entry.count) document.fonts.delete(f);}, () => {});
    }
  }};
}

const BUILDERS = {
  cards: (doc, stage, base) => [buildTriple(doc, stage)],
  dial: (doc, stage, base) => [buildTriple(doc, stage), buildDial(doc, stage)],
  outro: (doc, stage, base) => [buildOutro(doc, stage, new URL('../../knowledge-video/wise-avatar.png', base).href)],
  compare: (doc, stage, base) => [buildCompare(doc, stage, new URL('before_slop.png', base).href, new URL('after_hero.png', base).href)]
};
const SCENE_CSS = {cards: ch00css, dial: ch00css, outro: ch07css, compare: ch03css};
const LETTERBOX = {outro: '#050507'};

export function createSkillMotion(host, spec, assetBase, {width = 640, height = 360} = {}) {
  const doc = host.ownerDocument, mount = doc.createElement('div');
  host.append(mount);
  const shadow = mount.attachShadow({mode: 'open'});
  const [x, y, w, h] = spec.view, scale = Math.min(width / w, height / h);
  shadow.innerHTML = `<style>${BASE_CSS}${SCENE_CSS[spec.draw]}
.viewport{position:absolute;left:${(width - w * scale) / 2}px;top:${(height - h * scale) / 2}px;width:${w}px;height:${h}px;overflow:hidden;transform:scale(${scale});transform-origin:0 0;background:${LETTERBOX[spec.draw] || 'var(--studio-mid)'}}</style>
<div class="viewport"><div class="stage" style="left:${-x}px;top:${-y}px"></div></div>`;
  const stage = shadow.querySelector('.stage');
  const parts = BUILDERS[spec.draw](doc, stage, assetBase);
  let destroyed = false;
  const font = prepareFont(doc, assetBase);
  const draw = seconds => {
    if (destroyed) return;
    const t = sourceTime(spec, seconds);
    mount.dataset.sourceTime = String(t);
    for (const part of parts) part.render(t);
  };
  draw.ready = Promise.all([font.ready, ...[...shadow.querySelectorAll('img')].map(img => img.decode())]).then(() => {if (!destroyed) draw(0);});
  draw.destroy = (preserve = false) => {
    if (destroyed) return;
    destroyed = true;
    if (preserve) {
      // 目录静态缩略图不能序列化影子节点；把本帧固化为无脚本的独立页面。
      const copy = doc.createElement('div');
      copy.innerHTML = shadow.innerHTML;
      const copies = copy.querySelectorAll('canvas');
      shadow.querySelectorAll('canvas').forEach((original, i) => {
        const img = doc.createElement('img');
        for (const a of copies[i].attributes) img.setAttribute(a.name, a.value);
        img.src = original.toDataURL();
        copies[i].replaceWith(img);
      });
      const frame = doc.createElement('iframe');
      frame.title = '动效静态画面';
      frame.setAttribute('aria-hidden', 'true');
      frame.style.cssText = `position:absolute;inset:0;width:${width}px;height:${height}px;border:0;pointer-events:none`;
      frame.srcdoc = `<!doctype html><style>html,body{margin:0;background:${LETTERBOX[spec.draw] || '#F2EFE9'};overflow:hidden}@font-face{font-family:"SmileySans";src:url(${JSON.stringify(new URL(FONT_REL, assetBase).href)})}</style>` + copy.innerHTML;
      mount.replaceChildren(frame);
      const frozen = doc.createElement('div');
      frozen.append(frame);
      mount.replaceWith(frozen);
    } else mount.remove();
    font.release();
  };
  draw.shadow = shadow;
  return draw;
}
