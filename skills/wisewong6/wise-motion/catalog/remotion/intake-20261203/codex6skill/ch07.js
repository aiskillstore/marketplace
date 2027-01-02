// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
// 《AI 必装的 6 个 Skill》ch07-ending 片尾：星野、头像、署名与三图标描线按压迸五射线。
// 星野用原工程的 mulberry32(20260808) 固定种子逐帧重画，全程只依赖传入秒数。
import {EASE, backOut, track, trackColor, applyAutoAlpha} from './easing.js';

export const css = `
#ch07-s40{position:absolute;inset:0;width:1920px;height:1080px;overflow:hidden;background:var(--dark-bg);color:var(--studio-mid);}
#ch07-stars{position:absolute;inset:0;width:1920px;height:1080px;pointer-events:none;z-index:1;}
#ch07-avatar{position:absolute;left:790px;top:164px;width:340px;height:340px;transform-origin:50% 50%;z-index:6;}
#ch07-avatar img{display:block;width:100%;height:100%;object-fit:contain;mask-image:linear-gradient(to bottom,#000 78%,transparent 100%);-webkit-mask-image:linear-gradient(to bottom,#000 78%,transparent 100%);}
#ch07-name{position:absolute;left:0;right:0;top:526px;text-align:center;font-family:var(--font-display);font-size:var(--type-metric);font-weight:400;line-height:1.14;color:var(--studio-mid);letter-spacing:.005em;z-index:8;}
#ch07-name span{font-family:var(--font-display);font-weight:400;font-size:var(--type-metric);color:var(--accent-on-dark);letter-spacing:.005em;margin-left:8px;line-height:1.14;}
.c07-action{position:absolute;top:668px;width:180px;height:150px;color:var(--studio-mid);text-align:center;transform-origin:90px 40px;z-index:10;}
.c07-action-icon{display:block;width:78px;height:78px;margin:0 auto;overflow:visible;}
.c07-action-icon path{fill:var(--data-orange);fill-opacity:0;stroke:currentColor;stroke-width:1.15;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:1 1;stroke-dashoffset:1;}
.c07-action-label{margin-top:12px;font-family:var(--font-text);font-size:var(--type-body);font-weight:500;line-height:1.3;letter-spacing:.02em;}
.c07-action-burst{position:absolute;left:-10px;top:-60px;width:200px;height:120px;overflow:visible;pointer-events:none;}
.c07-action-burst line{stroke:var(--data-orange);stroke-width:3.2;stroke-linecap:round;}
`;

// 与原工程完全相同的固定种子星野数据（调用顺序也一致，保证逐颗一致）。
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(20260808);
const stars = [];
for (let i = 0; i < 620; i++) {
  const roll = rand();
  const col = roll < 0.22 ? [217, 94, 0] : roll < 0.56 ? [232, 229, 223] : [242, 239, 233];
  stars.push({
    x: rand() * 1920,
    y: rand() * 1080,
    s: 0.9 + rand() * rand() * 2.2,
    a: 0.08 + rand() * rand() * 0.52,
    ph: rand() * Math.PI * 2,
    w: 0.7 + rand() * 2.4,
    vx: (rand() - 0.5) * 9,
    vy: (rand() - 0.5) * 6,
    col,
    sparkle: roll < 0.07
  });
}

function drawStars(ctx, t) {
  ctx.clearRect(0, 0, 1920, 1080);
  if (t < 4.72) return;
  const dt = Math.max(0, t - 4.88);
  const fade = Math.min(1, Math.max(0, (t - 4.82) / 0.36));
  const aura = ctx.createRadialGradient(960, 388, 10, 960, 388, 480);
  aura.addColorStop(0, `rgba(217, 94, 0, ${(0.11 * fade).toFixed(3)})`);
  aura.addColorStop(0.5, `rgba(217, 94, 0, ${(0.04 * fade).toFixed(3)})`);
  aura.addColorStop(1, 'rgba(217, 94, 0, 0)');
  ctx.fillStyle = aura;
  ctx.fillRect(460, 0, 1000, 900);
  for (let i = 0; i < stars.length; i++) {
    const p = stars[i];
    const px = ((p.x + p.vx * dt) % 1920 + 1920) % 1920;
    const py = ((p.y + p.vy * dt) % 1080 + 1080) % 1080;
    const tw = 0.52 + 0.48 * Math.sin(dt * p.w * 1.4 + p.ph);
    const alpha = p.a * tw * fade;
    if (alpha < 0.01) continue;
    ctx.fillStyle = `rgba(${p.col[0]},${p.col[1]},${p.col[2]},${alpha.toFixed(3)})`;
    ctx.fillRect(px, py, p.s, p.s);
    if (p.sparkle && tw > 0.80) {
      const arm = p.s * 3.1;
      ctx.fillStyle = `rgba(217,94,0,${(alpha * 0.55).toFixed(3)})`;
      ctx.fillRect(px - arm * 0.5, py + p.s * 0.3, arm, 0.9);
      ctx.fillRect(px + p.s * 0.3, py - arm * 0.5, 0.9, arm);
    }
  }
}

const ACTIONS = [
  {left: 620, label: '点赞', d: 'M7 11v8a1 1 0 0 1 -1 1h-2a1 1 0 0 1 -1 -1v-7a1 1 0 0 1 1 -1h3a4 4 0 0 0 4 -4v-1a2 2 0 0 1 4 0v5h3a2 2 0 0 1 2 2l-1 5a2 3 0 0 1 -2 2h-7a3 3 0 0 1 -3 -3'},
  {left: 870, label: '收藏', d: 'M18 7v14l-6 -4l-6 4v-14a4 4 0 0 1 4 -4h4a4 4 0 0 1 4 4'},
  {left: 1120, label: '关注', d: 'M8 7a4 4 0 1 0 8 0a4 4 0 0 0 -8 0 M16 19h6 M19 16v6 M6 21v-2a4 4 0 0 1 4 -4h4'}
];
const SVG_NS = 'http://www.w3.org/2000/svg';

export function buildOutro(doc, host, avatarUrl) {
  const s40 = doc.createElement('div');
  s40.id = 'ch07-s40';
  s40.innerHTML = `<canvas id="ch07-stars" width="1920" height="1080"></canvas>
    <div id="ch07-avatar"><img src="${avatarUrl}" width="340" height="340" alt=""/></div>
    <div id="ch07-name">我是<span>Wise</span></div>
    ${ACTIONS.map((a, i) => `
    <div class="c07-action" style="left:${a.left}px;">
      <svg class="c07-action-icon" viewBox="0 0 24 24" aria-hidden="true"><path pathLength="1" d="${a.d}"></path></svg>
      <svg class="c07-action-burst" viewBox="0 0 200 120" aria-hidden="true"></svg>
      <div class="c07-action-label">${a.label}</div>
    </div>`).join('')}`;
  host.append(s40);
  const canvas = s40.querySelector('#ch07-stars');
  const ctx = canvas.getContext && canvas.getContext('2d');
  const avatarImg = s40.querySelector('#ch07-avatar img');
  const nodes = ACTIONS.map((a, i) => {
    const el = s40.querySelectorAll('.c07-action')[i];
    return {
      el, path: el.querySelector('.c07-action-icon path'), burst: el.querySelector('.c07-action-burst'),
      lines: Array.from({length: 5}, (_, k) => {
        const angle = -Math.PI + (k + 0.5) * Math.PI / 5;
        return {dx: Math.cos(angle), dy: Math.sin(angle), ln: doc.createElementNS(SVG_NS, 'line')};
      })
    };
  });
  nodes.forEach(n => {
    for (const {ln, dx, dy} of n.lines) {
      ln.setAttribute('x1', (100 + 58 * dx).toFixed(1));
      ln.setAttribute('y1', (100 + 58 * dy).toFixed(1));
      ln.setAttribute('x2', (100 + 74 * dx).toFixed(1));
      ln.setAttribute('y2', (100 + 74 * dy).toFixed(1));
      ln.setAttribute('opacity', '0');
      n.burst.appendChild(ln);
    }
  });
  const enter = i => 5.08 + i * 0.09, tap = i => 5.42 + i * 0.15;
  const s40In = [{at: 4.72, dur: 0.18, ease: EASE['power2.out'], from: 0, to: 1}];
  return {
    node: s40,
    render(t) {
      applyAutoAlpha(s40, track(t, s40In));
      if (ctx) drawStars(ctx, t);
      // 头像入场（容器）与固定浮动（图片本体）分别求值，和原工程两层结构一致。
      const avatarBox = s40.querySelector('#ch07-avatar');
      applyAutoAlpha(avatarBox, track(t, [{at: 4.78, dur: 0.35, ease: backOut(1.35), from: 0, to: 1}]));
      avatarBox.style.transform = `translate(0px,${track(t, [{at: 4.78, dur: 0.35, ease: backOut(1.35), from: 24, to: 0}]).toFixed(3)}px) scale(${track(t, [{at: 4.78, dur: 0.35, ease: backOut(1.35), from: 0.82, to: 1}]).toFixed(4)})`;
      avatarImg.style.transform = `translateY(${(4.5 * Math.sin(Math.max(0, t - 4.88) * 1.8)).toFixed(3)}px)`;
      const name = s40.querySelector('#ch07-name');
      applyAutoAlpha(name, track(t, [{at: 4.92, dur: 0.28, ease: backOut(1.3), from: 0, to: 1}]));
      name.style.transform = `translate(0px,${track(t, [{at: 4.92, dur: 0.28, ease: backOut(1.3), from: 22, to: 0}]).toFixed(3)}px) scale(${track(t, [{at: 4.92, dur: 0.28, ease: backOut(1.3), from: 0.94, to: 1}]).toFixed(4)})`;
      nodes.forEach((n, i) => {
        const at = enter(i), tp = tap(i);
        applyAutoAlpha(n.el, track(t, [{at, dur: 0.26, ease: EASE['power3.out'], from: 0, to: 1}]));
        n.el.style.transform = `scale(${track(t, [
          {at, dur: 0.26, ease: EASE['power3.out'], from: 0.85, to: 1},
          {at: tp, dur: 0.13, ease: EASE['sine.out'], from: 1, to: 1.18},
          {at: tp + 0.14, dur: 0.15, ease: EASE['sine.in'], from: 1.18, to: 1}
        ]).toFixed(4)})`;
        n.el.style.color = trackColor(t, [{at: tp + 0.06, dur: 0.13, ease: EASE['power1.out'], from: '#F2EFE9', to: '#D95E00'}]);
        n.path.style.strokeDashoffset = String(track(t, [{at, dur: 0.28, ease: EASE['power3.out'], from: 1, to: 0}]));
        n.path.style.fillOpacity = String(i < 2 ? track(t, [{at: tp + 0.06, dur: 0.13, ease: EASE['power1.out'], from: 0, to: 0.92}]) : 0);
        for (const {ln, dx, dy} of n.lines) {
          if (t < tp) { ln.setAttribute('opacity', '0'); continue; }
          const e = EASE['power2.out'](Math.min(1, (t - tp) / 0.28));
          ln.setAttribute('x1', (100 + (58 + 30 * e) * dx).toFixed(1));
          ln.setAttribute('y1', (100 + (58 + 30 * e) * dy).toFixed(1));
          ln.setAttribute('x2', (100 + (74 + 32 * e) * dx).toFixed(1));
          ln.setAttribute('y2', (100 + (74 + 32 * e) * dy).toFixed(1));
          ln.setAttribute('opacity', String(1 - e));
        }
      });
    }
  };
}
