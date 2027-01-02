// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
// 《AI 必装的 6 个 Skill》ch03-taste-skill 的同机位前后对比擦除：
// 两层同尺寸截图叠放，clip-path 揭示与竖擦除杆共用同一进度。
import {EASE, track, applyAutoAlpha} from './easing.js';

export const css = `
.ch03-scene{position:absolute;inset:0;width:1920px;height:1080px;overflow:hidden;}
.c03-wipe-stage{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding-bottom:94px;}
#ch03-viewport{position:relative;width:1472px;height:828px;border-radius:0;overflow:hidden;background:var(--studio-mid);}
.c03-vp-layer{position:absolute;inset:0;width:1472px;height:828px;z-index:1;}
.c03-vp-layer img{display:block;width:1472px;height:828px;object-fit:cover;}
#ch03-after-layer{clip-path:inset(0 100% 0 0);z-index:2;}
#ch03-wipe-bar{position:absolute;top:0;bottom:0;left:0;width:4px;background:var(--accent);z-index:15;}
.c03-state-pill{position:absolute;top:22px;left:24px;padding:8px 22px;border-radius:999px;font-family:var(--font-text);font-size:var(--type-meta);line-height:1.3;letter-spacing:.01em;z-index:12;}
.c03-pill--bad{background:var(--accent);color:var(--surface-panel);}
.c03-pill--good{background:var(--ink);color:var(--surface-panel);border:1.5px solid rgba(255,255,255,0.16);}
`;

export function buildCompare(doc, host, beforeUrl, afterUrl) {
  const s19 = doc.createElement('div');
  s19.className = 'ch03-scene';
  s19.style.background = 'var(--studio-mid)';
  s19.innerHTML = `<div class="c03-wipe-stage">
    <div id="ch03-viewport">
      <div class="c03-vp-layer"><img src="${beforeUrl}" alt=""/><div class="c03-state-pill c03-pill--bad">默认直出 · 廉价紫蓝渐变 AI 味</div></div>
      <div id="ch03-after-layer" class="c03-vp-layer"><img src="${afterUrl}" alt=""/><div class="c03-state-pill c03-pill--good">Taste Skill · 杂志级高定排版</div></div>
      <div id="ch03-wipe-bar"></div>
    </div>
  </div>`;
  host.append(s19);
  const viewport = s19.querySelector('#ch03-viewport');
  const after = s19.querySelector('#ch03-after-layer');
  const bar = s19.querySelector('#ch03-wipe-bar');
  const sceneIn = [{at: 6.01, dur: 0.16, ease: EASE['power1.out'], from: 0, to: 1}];
  const vpScale = [
    {at: 6.04, dur: 0.38, ease: EASE['power3.out'], from: 0.95, to: 1},
    {at: 6.43, dur: 4.43, ease: EASE['linear'], from: 1, to: 1.018},
    {at: 12.47, dur: 2.15, ease: EASE['power1.out'], from: 1.018, to: 1.036}
  ];
  const vpY = [{at: 6.04, dur: 0.38, ease: EASE['power3.out'], from: 20, to: 0}];
  const barAlpha = [
    {at: 10.80, dur: 0.08, ease: EASE['power1.out'], from: 0, to: 1},
    {at: 12.39, dur: 0.16, ease: EASE['power1.out'], from: 1, to: 0}
  ];
  const barX = [{at: 10.91, dur: 1.30, ease: EASE['power2.inOut'], from: 0, to: 1472}];
  const reveal = [{at: 10.91, dur: 1.30, ease: EASE['power2.inOut'], from: 100, to: 0}];
  return {
    node: s19,
    render(t) {
      applyAutoAlpha(s19, track(t, sceneIn));
      viewport.style.transform = `translate(0px,${track(t, vpY).toFixed(2)}px) scale(${track(t, vpScale).toFixed(4)})`;
      applyAutoAlpha(bar, track(t, barAlpha));
      bar.style.transform = `translateX(${track(t, barX).toFixed(2)}px)`;
      after.style.clipPath = `inset(0 ${track(t, reveal).toFixed(3)}% 0 0)`;
    }
  };
}
