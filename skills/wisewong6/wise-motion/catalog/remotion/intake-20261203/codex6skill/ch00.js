// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
// 《AI 必装的 6 个 Skill》ch00-opening 的两段动作：三张动作卡轮流反白迸线、
// 六档拨盘回弹落位。几何、颜色、缓动与时间位置逐条对照原工程时间线换算成显式函数。
import {EASE, backOut, track, trackColor, applyAutoAlpha} from './easing.js';

const ENTER = 9.30, HOPS = [9.50, 9.84, 10.18];
const TRIPLE_OUT = 10.60, SEQ_IN = 10.70, ROTOR_AT = 10.76, HUB_AT = 11.14, SEQ_OUT = 11.58;

export const css = `
#ch00-s04-triple{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding-bottom:94px;}
.wm-trio{position:relative;display:flex;align-items:stretch;justify-content:center;gap:56px;}
.wm-trio-rule{position:absolute;left:110px;right:110px;top:176px;height:1.5px;background:var(--data-rule);z-index:0;}
.wm-action{position:relative;z-index:2;width:320px;height:368px;padding:26px 28px 34px;background:var(--surface-panel);border:1.5px solid var(--data-rule);border-top:4px solid var(--data-rule);display:flex;flex-direction:column;align-items:center;justify-content:space-between;color:var(--ink);}
.wm-action--fav{border-color:var(--accent);border-top:4px solid var(--accent);}
.wm-action-head{width:100%;height:30px;display:flex;align-items:center;justify-content:space-between;font-family:var(--font-code);font-size:var(--type-micro);line-height:1.2;letter-spacing:.04em;color:var(--ink-mid);font-variant-numeric:tabular-nums;}
.wm-action--fav .wm-action-head > span:first-child{color:var(--accent);}
.wm-fav-pill{padding:3px 12px;background:var(--data-orange-tint);color:var(--data-orange-ink);font-family:var(--font-text);font-size:var(--type-micro);line-height:1.2;letter-spacing:.02em;}
.wm-icon-stage{position:relative;width:156px;height:156px;display:flex;align-items:center;justify-content:center;}
.wm-action--fav .wm-icon-stage::before{content:"";position:absolute;inset:-10px;border-radius:50%;border:1.5px dashed var(--accent);opacity:0.55;pointer-events:none;}
.wm-icon-shell{position:relative;z-index:2;width:144px;height:144px;border-radius:50%;background:var(--studio-mid);border:1.7px solid var(--data-rule);display:flex;align-items:center;justify-content:center;transform-origin:50% 50%;}
.wm-action--fav .wm-icon-shell{border-color:var(--data-orange-tint);}
.wm-action-icon{display:block;width:66px;height:66px;overflow:visible;}
.wm-action-icon path{fill:var(--data-orange);fill-opacity:0;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:1 1;stroke-dashoffset:1;}
.wm-action--fav .wm-action-icon path{fill:#FFFFFF;}
.wm-action-burst{position:absolute;left:50%;top:50%;width:224px;height:224px;transform:translate(-50%,-50%);overflow:visible;pointer-events:none;z-index:1;}
.wm-action-burst line{stroke:var(--data-orange);stroke-width:3.5;stroke-linecap:round;}
.wm-action--fav .wm-action-burst line{stroke:var(--ch00-accent);stroke-width:4;}
.wm-action-label{font-size:var(--type-caption);letter-spacing:.02em;color:var(--ink);font-family:var(--font-display);line-height:1.2;font-weight:400;}
#ch00-s04-seq{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding-bottom:68px;}
.s04-dial-stage{position:relative;width:840px;height:840px;display:flex;align-items:center;justify-content:center;}
#ch00-dial-svg{position:absolute;inset:0;width:840px;height:840px;overflow:visible;}
#ch00-dial-pointer{position:absolute;top:44px;left:50%;margin-left:-16px;width:0;height:0;border-left:16px solid transparent;border-right:16px solid transparent;border-top:26px solid var(--ch00-accent);filter:none;z-index:12;}
.s04-dial-hub{position:relative;width:364px;height:364px;border-radius:50%;background:#FFFFFF;border:1.7px solid var(--ink);box-shadow:none;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;z-index:10;}
.s04-hub-name{font-size:var(--type-metric);color:var(--ink);letter-spacing:.005em;font-family:var(--font-display);line-height:1.08;text-box:trim-both cap alphabetic;translate:-2px -1px;}
#ch00-dial-rotor text{font-family:var(--font-code);font-size:var(--type-body);letter-spacing:0;font-variant-numeric:tabular-nums;}
#ch00-dial-rotor text:first-of-type{font-size:var(--type-heading);}
`;

const ICONS = [
  'M7 11v8a1 1 0 0 1 -1 1h-2a1 1 0 0 1 -1 -1v-7a1 1 0 0 1 1 -1h3a4 4 0 0 0 4 -4v-1a2 2 0 0 1 4 0v5h3a2 2 0 0 1 2 2l-1 5a2 3 0 0 1 -2 2h-7a3 3 0 0 1 -3 -3',
  'M18 7v14l-6 -4l-6 4v-14a4 4 0 0 1 4 -4h4a4 4 0 0 1 4 4',
  'M8 7a4 4 0 1 0 8 0a4 4 0 0 0 -8 0 M16 19h6 M19 16v6 M6 21v-2a4 4 0 0 1 4 -4h4'
];
const LABELS = ['点赞', '先收藏', '关注'];
const SVG_NS = 'http://www.w3.org/2000/svg';

// 每张卡的属性补间表（起点、终点、时长、时间线位置、缓动与原工程一一对应）。
function cardTracks(i) {
  const tap = HOPS[i], untap = i < 2 ? HOPS[i + 1] : Infinity;
  const back14 = backOut(1.4), back2 = backOut(2), p1o = EASE['power1.out'], p2o = EASE['power2.out'], p3o = EASE['power3.out'];
  return {
    act: {
      alpha: [{at: ENTER, dur: 0.23, ease: back14, from: 0, to: 1}],
      y: [{at: ENTER, dur: 0.23, ease: back14, from: 20, to: 0},
          {at: tap, dur: 0.13, ease: back2, from: 0, to: -10},
          ...(i < 2 ? [{at: untap, dur: 0.13, ease: p2o, from: -10, to: 0}] : [])],
      scale: [{at: ENTER, dur: 0.23, ease: back14, from: 0.94, to: 1},
              {at: tap, dur: 0.13, ease: back2, from: 1, to: 1.04},
              ...(i < 2 ? [{at: untap, dur: 0.13, ease: p2o, from: 1.04, to: 1}] : [])],
      border: trackColorSteps(i, tap, untap, back2, p2o)
    },
    shell: {
      scale: [{at: ENTER, dur: 0.23, ease: p3o, from: 0.90, to: 1},
              {at: tap, dur: 0.13, ease: back2, from: 1, to: 1.12},
              ...(i < 2 ? [{at: untap, dur: 0.13, ease: p2o, from: 1.12, to: 1}] : [])],
      background: [{at: tap, dur: 0.13, ease: back2, from: '#FFF4EC', to: '#D95E00'},
                   ...(i < 2 ? [{at: untap, dur: 0.13, ease: p2o, from: '#D95E00', to: '#FFF4EC'}] : [])],
      color: [{at: tap, dur: 0.13, ease: back2, from: '#D95E00', to: '#FFFFFF'},
              ...(i < 2 ? [{at: untap, dur: 0.13, ease: p2o, from: '#FFFFFF', to: '#D95E00'}] : [])]
    },
    fill: i < 2 ? [{at: tap, dur: 0.11, ease: p1o, from: 0, to: 1},
                   {at: untap, dur: 0.11, ease: p2o, from: 1, to: 0}]
                : [{at: tap, dur: 0.11, ease: p1o, from: 0, to: 0}],
    label: [{at: tap, dur: 0.11, ease: p1o, from: '#1A1A1A', to: '#D95E00'},
            ...(i < 2 ? [{at: untap, dur: 0.11, ease: p2o, from: '#D95E00', to: '#1A1A1A'}] : [])]
  };
}
function trackColorSteps(i, tap, untap, back2, p2o) {
  const steps = [{at: tap, dur: 0.13, ease: back2, from: '#DED8CD', to: '#D95E00'}];
  if (i < 2) steps.push({at: untap, dur: 0.13, ease: p2o, from: '#D95E00', to: '#DED8CD'});
  return steps;
}
const CARDS = [0, 1, 2].map(cardTracks);

function pose(el, x, y, scale) {
  el.style.transform = `translate(${x}px,${y}px) scale(${scale})`;
}

export function buildTriple(doc, host) {
  const wrap = doc.createElement('div');
  wrap.id = 'ch00-s04-triple';
  wrap.innerHTML = `<div class="wm-trio"><div class="wm-trio-rule" aria-hidden="true"></div>${[0, 1, 2].map(i => `
    <div class="wm-action${i === 1 ? ' wm-action--fav' : ''}">
      <div class="wm-action-head"><span>0${i + 1}</span>${i === 1 ? '<span class="wm-fav-pill">建议先存</span>' : `<span>${['LIKE', '', 'FOLLOW'][i]}</span>`}</div>
      <div class="wm-icon-stage">
        <div class="wm-icon-shell">
          <svg class="wm-action-icon" viewBox="0 0 24 24" aria-hidden="true"><path pathLength="1" d="${ICONS[i]}"></path></svg>
        </div>
        <svg class="wm-action-burst" viewBox="0 0 224 224" aria-hidden="true"></svg>
      </div>
      <div class="wm-action-label">${LABELS[i]}</div>
    </div>`).join('')}</div>`;
  host.append(wrap);
  const acts = [...wrap.querySelectorAll('.wm-action')];
  const shells = [...wrap.querySelectorAll('.wm-icon-shell')];
  const paths = [...wrap.querySelectorAll('.wm-action-icon path')];
  const labels = [...wrap.querySelectorAll('.wm-action-label')];
  const bursts = [...wrap.querySelectorAll('.wm-action-burst')];
  const rays = bursts.map(svg => {
    const list = [];
    for (let k = 0; k < 8; k++) {
      const a = -Math.PI / 2 + (k * Math.PI * 2) / 8;
      const ln = doc.createElementNS(SVG_NS, 'line');
      ln.setAttribute('x1', (112 + 78 * Math.cos(a)).toFixed(2));
      ln.setAttribute('y1', (112 + 78 * Math.sin(a)).toFixed(2));
      ln.setAttribute('x2', (112 + 78 * Math.cos(a)).toFixed(2));
      ln.setAttribute('y2', (112 + 78 * Math.sin(a)).toFixed(2));
      ln.style.opacity = '0';
      svg.appendChild(ln);
      list.push({ln, dx: Math.cos(a), dy: Math.sin(a)});
    }
    return list;
  });
  const sceneAlpha = [{at: 9.28, dur: 0.13, ease: EASE['power1.out'], from: 0, to: 1}];
  // 渲染三张卡；wrap 自身的退场补间（拨盘片段开头）一并按时间求值。
  return {
    node: wrap,
    render(t) {
      const out = track(t, [{at: TRIPLE_OUT, dur: 0.19, ease: EASE['power2.in'], from: 0, to: -26}]);
      const outA = track(t, [{at: TRIPLE_OUT, dur: 0.19, ease: EASE['power2.in'], from: 1, to: 0}]);
      const outS = track(t, [{at: TRIPLE_OUT, dur: 0.19, ease: EASE['power2.in'], from: 1, to: 0.94}]);
      applyAutoAlpha(wrap, track(t, sceneAlpha) * outA);
      pose(wrap, 0, out, outS);
      CARDS.forEach((c, i) => {
        const act = acts[i];
        applyAutoAlpha(act, track(t, c.act.alpha));
        pose(act, 0, track(t, c.act.y), track(t, c.act.scale));
        act.style.borderColor = trackColor(t, c.act.border);
        act.style.borderTopColor = '#D95E00';
        const sh = shells[i];
        sh.style.transform = `scale(${track(t, c.shell.scale)})`;
        sh.style.backgroundColor = trackColor(t, c.shell.background);
        sh.style.color = trackColor(t, c.shell.color);
        paths[i].style.strokeDashoffset = String(track(t, [{at: ENTER, dur: 0.25, ease: EASE['power2.out'], from: 1, to: 0}]));
        paths[i].style.fillOpacity = String(track(t, c.fill));
        labels[i].style.color = trackColor(t, c.label);
        const tap = HOPS[i];
        rays[i].forEach(({ln, dx, dy}) => {
          const p = Math.max(0, Math.min(1, (t - tap) / 0.26));
          if (t < tap) { ln.style.opacity = '0'; return; }
          const e = EASE['power2.out'](p);
          ln.setAttribute('x1', (112 + (78 + 12 * e) * dx).toFixed(2));
          ln.setAttribute('y1', (112 + (78 + 12 * e) * dy).toFixed(2));
          ln.setAttribute('x2', (112 + (78 + 28 * e) * dx).toFixed(2));
          ln.setAttribute('y2', (112 + (78 + 28 * e) * dy).toFixed(2));
          ln.style.opacity = String(1 - e);
        });
      });
    }
  };
}

export function buildDial(doc, host) {
  const seq = doc.createElement('div');
  seq.id = 'ch00-s04-seq';
  let ticks = '';
  for (let i = 0; i < 60; i++) {
    const deg = i * 6;
    const rad = (deg - 90) * Math.PI / 180;
    const major = i % 10 === 0;
    const r1 = major ? 320 : 334;
    ticks += `<line x1="${(420 + r1 * Math.cos(rad)).toFixed(2)}" y1="${(420 + r1 * Math.sin(rad)).toFixed(2)}" x2="${(420 + 348 * Math.cos(rad)).toFixed(2)}" y2="${(420 + 348 * Math.sin(rad)).toFixed(2)}" stroke="${major ? (i === 0 ? '#D95E00' : '#1A1A1A') : 'rgba(26,26,26,.30)'}" stroke-width="${major ? '3.5' : '1.4'}" stroke-linecap="round"/>`;
  }
  let nums = '';
  for (let idx = 0; idx < 6; idx++) {
    const rad = (idx * 60 - 90) * Math.PI / 180;
    nums += `<text x="${(420 + 292 * Math.cos(rad)).toFixed(1)}" y="${(420 + 292 * Math.sin(rad) + 12).toFixed(1)}" text-anchor="middle" fill="${idx === 0 ? '#D95E00' : 'rgba(26,26,26,0.60)'}">0${idx + 1}</text>`;
  }
  seq.innerHTML = `<div class="s04-dial-stage">
    <div id="ch00-dial-pointer"></div>
    <svg id="ch00-dial-svg" viewBox="0 0 840 840">
      <circle cx="420" cy="420" r="348" fill="none" stroke="rgba(26,26,26,0.16)" stroke-width="2"/>
      <circle cx="420" cy="420" r="256" fill="none" stroke="rgba(26,26,26,0.15)" stroke-width="1.6" stroke-dasharray="5 7"/>
      <g id="ch00-dial-rotor">${ticks}${nums}</g>
    </svg>
    <div class="s04-dial-hub"><div class="s04-hub-name">HyperFrames</div></div>
  </div>`;
  host.append(seq);
  const rotor = seq.querySelector('#ch00-dial-rotor');
  const hub = seq.querySelector('.s04-dial-hub');
  const seqIn = [{at: SEQ_IN, dur: 0.28, ease: EASE['power3.out'], from: 0, to: 1}];
  const rotorSpin = [{at: ROTOR_AT, dur: 0.59, ease: backOut(1.35), from: -120, to: 0}];
  const hubPop = [{at: HUB_AT, dur: 0.34, ease: backOut(1.6), from: 0.9, to: 1}];
  return {
    node: seq,
    render(t) {
      const alpha = track(t, seqIn) * track(t, [{at: SEQ_OUT, dur: 0.26, ease: EASE['power2.in'], from: 1, to: 0}]);
      applyAutoAlpha(seq, alpha);
      const scale = track(t, [{at: SEQ_IN, dur: 0.28, ease: EASE['power3.out'], from: 0.86, to: 1}])
        * track(t, [{at: SEQ_OUT, dur: 0.26, ease: EASE['power2.in'], from: 1, to: 1.28}]);
      seq.style.transform = `scale(${scale})`;
      seq.style.filter = t >= SEQ_OUT ? `blur(${(12 * EASE['power2.in'](Math.min(1, (t - SEQ_OUT) / 0.26))).toFixed(2)}px)` : 'none';
      rotor.setAttribute('transform', `rotate(${track(t, rotorSpin).toFixed(3)} 420 420)`);
      hub.style.transform = `scale(${track(t, hubPop).toFixed(4)})`;
    }
  };
}
