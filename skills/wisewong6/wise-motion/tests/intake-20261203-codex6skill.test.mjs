// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile, readdir, stat} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {JSDOM} from 'jsdom';
import {SPECS, sourceTime} from '../catalog/remotion/intake-20261203/codex6skill/specs.js';
import {buildTriple, buildDial} from '../catalog/remotion/intake-20261203/codex6skill/ch00.js';
import {buildOutro} from '../catalog/remotion/intake-20261203/codex6skill/ch07.js';
import {buildCompare} from '../catalog/remotion/intake-20261203/codex6skill/ch03.js';
import {projectFor} from '../scripts/export.mjs';
import {resolveEffect} from '../remotion/clock.mjs';
const root = new URL('../', import.meta.url);
const BATCH = 'catalog/remotion/intake-20261203/codex6skill';

const rgb = text => (text.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
const num = text => parseFloat(String(text).replace(/[^\d.-]/g, ' '));

test('已确认范围：4 个示例全部挂既有条目，片段时钟与成片一致',() => {
  assert.equal(SPECS.length, 4);
  assert.deepEqual([...new Set(SPECS.map(s => s.factory))].sort(),
    ['codex6skill-cards', 'codex6skill-compare', 'codex6skill-dial', 'codex6skill-outro']);
  assert.deepEqual(SPECS.map(s => s.id), ['material-like-pop', 'radial-line-burst', 'sparse-dial-counterturn', 'wipe']);
  const byFactory = Object.fromEntries(SPECS.map(s => [s.factory, s]));
  assert.deepEqual(byFactory['codex6skill-cards'].view, [400, 250, 1120, 480]);
  assert.ok(Math.abs(byFactory['codex6skill-cards'].start - 9.42) < 1e-9);
  assert.ok(Math.abs(byFactory['codex6skill-outro'].start - 5.0) < 1e-9);
  assert.ok(Math.abs(byFactory['codex6skill-dial'].end - 11.85) < 1e-9);
  assert.ok(Math.abs(byFactory['codex6skill-compare'].duration - 2.0) < 1e-9);
});

test('每段从播放秒定位到章内秒；超出范围保持端点且反复定位不依赖前序',() => {
  for (const s of SPECS) {
    assert.equal(s.rate, 1);
    assert.equal(sourceTime(s, -1), s.start);
    assert.equal(sourceTime(s, 999), s.end);
    const times = [0, s.duration / 2, s.duration, 0, s.duration / 2];
    assert.deepEqual(times.map(t => sourceTime(s, t)), times.map(t => Math.min(s.end, s.start + t)));
    assert.throws(() => sourceTime(s, NaN));
  }
});

test('每个片段都能导出独立工程（登记合并后通过；合并前此处失败属预期）',async () => {
  for (const s of SPECS) {
    const p = await projectFor(s.id, {variantId: s.variant});
    assert.equal(p.kind, 'standalone');
    const joined = Object.values(p.files).filter(v => typeof v === 'string').join('\n');
    assert.doesNotMatch(joined, /\/Users\/|gsap\.(timeline|set|to)\(/);
    assert.ok(p.files[`${BATCH}/specs.js`]);
    const pkg = JSON.parse(p.files['package.json']);
    assert.ok(pkg.scripts['check:source']);
    assert.match(p.files['index.jsx'], new RegExp('width=\\{' + s.view[2] + '\\}'));
    // 规格里不带素材清单，以登记里解析出的这个示例为准。
    for (const asset of resolveEffect(s.id, s.variant).source.assets) assert.ok(p.files[`public/${asset}`] || p.files[asset], asset + ' 应随包提供');
  }
});

test('批次源码与生成文件无本机路径、无 GSAP 调用、无联网或不可复现时序',async () => {
  const dir = fileURLToPath(new URL(`../${BATCH}`, import.meta.url));
  const files = (await readdir(dir)).filter(name => /\.(js|jsx|mjs)$/.test(name)).map(name => `${BATCH}/${name}`);
  files.push('catalog/effects/intake-20261203-codex6skill.js');
  for (const file of files) {
    const content = await readFile(new URL('../' + file, import.meta.url), 'utf8');
    assert.ok(!/\/Users\//.test(content), file + ' 含本机路径');
    assert.ok(!/gsap\.(timeline|set|to|fromTo)\(/.test(content), file + ' 含 GSAP 调用');
    assert.ok(!/\bfetch\s*\(|\bXMLHttpRequest\b|\bWebSocket\b|\bEventSource\b|\bimport\s*\(|@import\s|url\(\s*["']?(?:https?:|\/\/)/.test(content), file + ' 有联网或模块依赖');
    assert.ok(!/Math\.random\s*\(|setInterval\s*\(/.test(content), file + ' 有不可复现的时序');
    await stat(new URL('../' + file, import.meta.url));
  }
});

function dom(build) {
  const document = new JSDOM('').window.document;
  const host = document.createElement('div');
  document.body.append(host);
  const parts = build(document, host);
  const list = Array.isArray(parts) ? parts : [parts];
  return {host, render(t) { for (const part of list) part.render(t); }};
}

test('三卡轮流反白：入场、点亮跳位、回落与射线按显式时间求值',() => {
  const env = dom(buildTriple);
  const shells = env.host.querySelectorAll('.wm-icon-shell');
  const acts = env.host.querySelectorAll('.wm-action');
  env.render(9.7);
  assert.deepEqual(rgb(shells[0].style.backgroundColor), [217, 94, 0], '第一卡点亮反白');
  assert.deepEqual(rgb(shells[1].style.backgroundColor), [255, 244, 236], '第二卡未点亮');
  assert.deepEqual(rgb(acts[0].querySelector('.wm-action-label').style.color), [217, 94, 0]);
  const rays = env.host.querySelectorAll('.wm-action-burst line');
  assert.equal(rays.length, 24);
  env.render(9.9);
  const mid = rgb(shells[0].style.backgroundColor);
  assert.ok(mid[0] > 217 && mid[2] > 100, '第一卡正回落还原（中间色）');
  env.render(10.0);
  assert.deepEqual(rgb(shells[0].style.backgroundColor), [255, 244, 236], '第一卡回落完成');
  env.render(10.55);
  assert.deepEqual(rgb(shells[2].style.backgroundColor), [217, 94, 0], '第三卡点亮停住');
  assert.ok(acts[2].style.transform.includes('scale(1.04)'), '第三卡保持抬起');
  env.render(9.0);
  assert.equal(Number(env.host.firstElementChild.style.opacity), 0, '回放起点回到入场前');
  env.render(9.7);
  assert.deepEqual(rgb(shells[0].style.backgroundColor), [217, 94, 0], '乱序重画一致');
});

test('拨盘：-120°带回弹转到 0°，枢纽弹出，末段模糊放大退场',() => {
  const env = dom((doc, host) => [buildTriple(doc, host), buildDial(doc, host)]);
  const seq = env.host.querySelector('#ch00-s04-seq');
  const rotor = env.host.querySelector('#ch00-dial-rotor');
  const triple = env.host.querySelector('#ch00-s04-triple');
  env.render(10.6);
  assert.equal(Number(seq.style.opacity), 0, '拨盘未入场');
  assert.equal(Number(triple.style.opacity), 1, '交接帧三卡仍在');
  env.render(11.1);
  const angle = num(rotor.getAttribute('transform'));
  assert.ok(angle > 4 && angle < 11, 'back.out(1.35) 中段带过冲，实际 ' + angle);
  assert.ok(Number(seq.style.opacity) > 0.95);
  env.render(11.85);
  assert.equal(Number(seq.style.opacity), 0, '退场完成');
  assert.ok(seq.style.filter.includes('blur'), '退场带模糊');
  env.render(10.62);
  assert.ok(Number(triple.style.opacity) > 0.99, '倒序回放到交接帧三卡仍在');
});

test('片尾：星野画布与三图标按压迸光按当前秒求值',() => {
  const env = dom((doc, host) => buildOutro(doc, host, 'wise-avatar.png'));
  const actions = env.host.querySelectorAll('.c07-action');
  assert.equal(actions.length, 3);
  assert.equal(env.host.querySelectorAll('.c07-action-burst line').length, 15, '每图标 5 根扇形射线');
  env.render(5.6);
  const icon0 = env.host.querySelector('.c07-action-icon path');
  assert.ok(Number(icon0.style.fillOpacity) > 0.85, '点赞图标已反白填充');
  assert.deepEqual(rgb(actions[2].style.color), [242, 239, 233], '第三图标尚未点亮');
  env.render(6.2);
  assert.ok(Number(env.host.querySelectorAll('.c07-action-burst line')[14].getAttribute('opacity')) < 0.05, '射线散尽');
  assert.deepEqual(rgb(actions[0].style.color), [217, 94, 0], '点亮后保持橙色');
  assert.ok(Number(env.host.querySelector('#ch07-avatar').style.opacity) > 0.99, '头像就位');
  env.render(5.0);
  assert.equal(Number(actions[0].style.opacity), 0, '回放起点图标未入场');
});

test('前后对比擦除：clip-path 与竖杆共用同一进度',() => {
  const env = dom((doc, host) => buildCompare(doc, host, 'before_slop.png', 'after_hero.png'));
  const after = env.host.querySelector('#ch03-after-layer');
  const bar = env.host.querySelector('#ch03-wipe-bar');
  env.render(11.55);
  const inset = parseFloat(after.style.clipPath.match(/inset\(0 ([\d.]+)%/)[1]);
  const barX = num(bar.style.transform);
  assert.ok(Math.abs(inset - (100 - 100 * 0.4774)) < 0.5, '擦除进度 52% 左右，实际 ' + inset);
  assert.ok(Math.abs(barX - 1472 * 0.4774) < 4, '竖杆与揭示同步，实际 ' + barX);
  env.render(10.7);
  assert.equal(Number(bar.style.opacity), 0, '起点杆未出现');
  assert.equal(parseFloat(after.style.clipPath.match(/inset\(0 ([\d.]+)%/)[1]), 100, '起点只显示前态');
  env.render(12.7);
  assert.equal(parseFloat(after.style.clipPath.match(/inset\(0 ([\d.]+)%/)[1]), 0, '终点全部揭示');
  assert.equal(Number(bar.style.opacity), 0, '杆已淡出');
});
