// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
// 目录绘制器：把播放秒换算成源时间后按规格分派到各片段绘制器；只依赖传入秒数，
// 任意顺序、反复定位结果一致。字体与图片就绪后才画第一帧。
import {SPECS, resolveSpec, sourceTime} from './specs.js';
import {playbackToSource} from './clock.js';
import {fieldDataReady, researchDataReady} from './tracks.js';
import {bird, bg, text} from './draw.js';
import {sunsetFlight} from './field.js';
import {cineFilm} from './cine.js';
import {experiment, rulesReady} from './rules.js';
import {radiusStudy, researchDesk, paperDesk} from './research.js';
import {neighborsShot} from './neighbors.js';
import {machine, organization, flock, drawFarewell, buildPortrait, assignShapes} from './finale.js';
import {agentRelay} from './relay.js';

// 各片段实际用到的按需文件：贴图封装与两份烘焙数据。目录页的按需清单、独立工程的素材清单都按它登记，
// 没有用到的片段不载入，不用整套文件掩盖漏报的依赖。
const IMAGE_PAINTS = ['field', 'cine', 'frustum', 'relay', 'portrait'];
const FIELD_PAINTS = ['field', 'cine', 'finale', 'relay'];
const RESEARCH_PAINTS = ['hawk', 'lens', 'frustum'];
export const DATA_FILES = Object.freeze({
  images: 'catalog/effects/intake-20261203-boids-images.js',
  field: 'catalog/effects/intake-20261203-boids-field-data.js',
  research: 'catalog/effects/intake-20261203-boids-research-data.js',
});
export function supportFilesFor(spec) {
  return [
    ...(IMAGE_PAINTS.includes(spec.paint) ? [DATA_FILES.images] : []),
    ...(FIELD_PAINTS.includes(spec.paint) ? [DATA_FILES.field] : []),
    ...(RESEARCH_PAINTS.includes(spec.paint) ? [DATA_FILES.research] : []),
  ];
}

const fonts = new WeakMap();
function prepareFont(document, assetBase) {
  let entry = fonts.get(document);
  if (!entry) {
    // 得意黑为 OFL 许可；库里 catalog/assets/knowledge-video/ 已有带许可文本的同一文件。
    const url = new URL('../../knowledge-video/SmileySans-Oblique.otf', assetBase).href;
    const face = new FontFace('Smiley Sans', `url(${JSON.stringify(url)})`, {weight: '100 900', style: 'normal'});
    entry = {count: 0, face, promise: face.load().then(f => { document.fonts.add(f); return f; })};
    fonts.set(document, entry);
  }
  entry.count++;
  return {ready: entry.promise, release() {
    if (--entry.count === 0) {
      fonts.delete(document);
      entry.promise.then(f => { if (!entry.count) document.fonts.delete(f); }, () => {});
    }
  }};
}
// 贴图优先取随绘制包载入的原字节封装（intake-20261203-boids-images.js）：本机直开目录页时，按文件地址
// 载入的图片会让画布受跨来源限制，静态缩略图导不出来。独立工程没有这份封装，仍从素材目录读取原图。
function loadImage(assetBase, name) {
  const image = new Image();
  return new Promise((done, fail) => {
    image.onload = () => done(image);
    image.onerror = () => fail(Error('素材载入失败：' + name));
    image.src = globalThis.WiseIntakeImages?.['assets/intake-20261203/boids/' + name] || new URL(name, assetBase).href;
  });
}
const gate = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
function finalePaint(g, p, t, doc) {
  const arrival = gate(209.2, 210.65, t);
  const mechanism = machine(t);
  bg(g, '#090909');
  const air = 1 - gate(205.8, 210.5, t);
  if (air > 0.001) {
    g.save();
    g.globalAlpha *= air;
    const lightX = 385 + 112 * Math.sin((t - 185) * 0.11);
    const glow = g.createRadialGradient(lightX, 605, 30, lightX, 605, 830);
    glow.addColorStop(0, '#353535');
    glow.addColorStop(0.64, '#202020');
    glow.addColorStop(1, '#090909');
    g.fillStyle = glow;
    g.fillRect(0, 0, 1080, 1440);
    g.restore();
  }
  const contacts = flock(g, t, p, mechanism, arrival, doc);
  if (arrival > 0.001 && t < 212.30) {
    g.save(); g.globalAlpha *= arrival;
    organization(g, t, contacts, arrival);
    g.restore();
  }
}
function portraitPaint(g, p, t) {
  bg(g, '#090909');
  drawFarewell(g, t, p);
}

export function createBoidsMotion(host, spec, assetBase, {width = 640, height = 360} = {}) {
  const doc = host.ownerDocument;
  const mount = doc.createElement('div');
  host.append(mount);
  const shadow = mount.attachShadow({mode: 'open'});
  const [x, y, w, h] = spec.view;
  const scale = Math.min(width / w, height / h);
  shadow.innerHTML = `<style>*{box-sizing:border-box;margin:0;padding:0}</style>` +
    `<div class="viewport" style="position:absolute;left:${(width - w * scale) / 2}px;top:${(height - h * scale) / 2}px;width:${w}px;height:${h}px;overflow:hidden;transform:scale(${scale});transform-origin:0 0;background:#050505">` +
    `<canvas width="1080" height="1440" style="position:absolute;left:${-x}px;top:${-y}px;width:1080px;height:1440px"></canvas></div>`;
  const canvas = shadow.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw Error('当前环境无法准备绘图画布');
  const p = {bg, text, bird, lightCaptions: false};
  const images = {};
  const wanted = [];
  if (spec.paint === 'field' || spec.paint === 'cine') wanted.push('sunset-ocean.webp');
  if (spec.paint === 'frustum') wanted.push('rome-camera-atlas.webp');
  if (spec.paint === 'relay' || spec.paint === 'portrait') {
    wanted.push('wise-outro.webp');
    if (spec.paint === 'relay') wanted.push('agent-relay/base.webp', 'agent-relay/rotor.webp', 'agent-relay/lid.webp', 'agent-relay/tool.webp');
  }
  const imageReady = Promise.all(wanted.map(async name => {
    images[name.split('/').pop().replace('.webp', '')] = await loadImage(assetBase, name);
  }));
  const needsField = FIELD_PAINTS.includes(spec.paint);
  const needsResearch = RESEARCH_PAINTS.includes(spec.paint);
  const needsRules = spec.paint === 'lanes';
  const needsPortrait = spec.paint === 'portrait' || spec.paint === 'relay';
  let destroyed = false;
  // 目录页与逐帧组件都会在素材就绪前先画一帧；图片、烘焙数据与仿真缓存没准备好之前不画，就绪后从第 0 秒画起。
  let ready = false;
  const font = prepareFont(doc, assetBase);
  const draw = seconds => {
    if (destroyed || !ready) return;
    const t = playbackToSource(sourceTime(spec, seconds));
    mount.dataset.sourceTime = String(t);
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    switch (spec.paint) {
      case 'field': sunsetFlight(ctx, p, t, images['sunset-ocean']); break;
      case 'cine': sunsetFlight(ctx, p, t, images['sunset-ocean']); cineFilm(ctx, t, doc); break;
      case 'hawk': radiusStudy(ctx, p, t, 'hawk'); break;
      case 'lens': radiusStudy(ctx, p, t, 'lens'); break;
      case 'lanes': experiment(ctx, p, t, spec.k); break;
      case 'squeeze': neighborsShot(ctx, p, t); break;
      case 'finale': finalePaint(ctx, p, t, doc); break;
      case 'relay': agentRelay(ctx, p, t, {
        base: images['base'], rotor: images['rotor'], lid: images['lid'], tool: images['tool']}, doc); break;
      case 'portrait': portraitPaint(ctx, p, t); break;
      case 'frustum': researchDesk(ctx, p, t, images['rome-camera-atlas']); break;
      case 'paper': paperDesk(ctx, p, t); break;
      default: throw Error('未知绘制器：' + spec.paint);
    }
    ctx.restore();
  };
  draw.ready = Promise.all([
    font.ready.catch(() => {}),
    imageReady,
    needsField ? fieldDataReady() : null,
    needsResearch ? researchDataReady() : null,
    needsRules ? rulesReady() : null,
    needsPortrait ? imageReady.then(() => buildPortrait(doc, images['wise-outro'])) : null,
  ]).then(() => {
    if (destroyed) return;
    ready = true;
    if ((spec.paint === 'finale' || spec.paint === 'portrait' || spec.paint === 'relay')) {
      try { assignShapes(doc); } catch {}
    }
    draw(0);
  });
  draw.destroy = (preserve = false) => {
    if (destroyed) return;
    destroyed = true;
    if (preserve) {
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
      const fontUrl = new URL('../../knowledge-video/SmileySans-Oblique.otf', assetBase).href;
      frame.srcdoc = `<!doctype html><style>html,body{margin:0;background:#050505;overflow:hidden}@font-face{font-family:"Smiley Sans";src:url(${JSON.stringify(fontUrl)})}</style>` + copy.innerHTML;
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
export {SPECS, resolveSpec, sourceTime};
