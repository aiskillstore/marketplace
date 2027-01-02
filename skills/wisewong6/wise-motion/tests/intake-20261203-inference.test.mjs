// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { SPECS, sourceTime, resolveSpec, PAGES } from '../catalog/remotion/intake-20261203/inference/specs.js';
import { projectFor } from '../scripts/export.mjs';
import { JSDOM } from 'jsdom';
const root = new URL('../', import.meta.url);
const BATCH = 'catalog/remotion/intake-20261203/inference';

test('已确认范围：13 条候选 17 个片段，10 个新条目、3 个示例挂在既有条目下', () => {
  assert.equal(SPECS.length, 17);
  assert.equal(new Set(SPECS.map(s => s.id)).size, 13);
  assert.equal(new Set(SPECS.map(s => s.factory)).size, 17);
  for (const [host, variant, factory] of [
    ['scroll-brake', 'inference-wheel', 'inference-wheel'],
    ['mindmap-follow', 'inference-trunk', 'inference-trunk'],
    ['timeline-progress', 'inference-journey', 'inference-journey'],
  ]) {
    const s = resolveSpec(host, variant);
    assert.equal(s.variant, variant);
    assert.equal(s.factory, factory);
    assert.equal(s.rate, 1);
  }
  // 新条目双片段的第二个片段用短后缀，工厂名全库唯一。
  for (const s of SPECS.filter(s => s.variant && !['inference-wheel', 'inference-trunk', 'inference-journey'].includes(s.variant))) {
    assert.ok(s.factory === s.id || s.factory === `${s.id}-${s.variant}`, s.factory);
  }
});

test('成片秒与播放秒 1:1；超范围保持端点，反复定位不依赖前序', () => {
  for (const s of SPECS) {
    assert.equal(sourceTime(s, -1), s.start);
    assert.equal(sourceTime(s, 999), s.end);
    assert.ok(s.poster >= s.start && s.poster <= s.end);
    assert.equal(s.duration, s.end - s.start);
    assert.equal(s.preview, s.poster - s.start);
    const times = [0, s.duration / 2, s.duration, 0, s.duration / 2];
    assert.deepEqual(times.map(t => sourceTime(s, t)), times.map(t => Math.min(s.end, s.start + t)));
    assert.throws(() => sourceTime(s, NaN));
  }
  // 页内时间换算与审核页一致：成片秒减页起点。
  const pre = resolveSpec('prefill-flash-crystallize');
  assert.ok(Math.abs((sourceTime(pre, 4.05) - pre.page.pageStart) - (57.24 - 49.14154166666667)) < 1e-9);
  const reel = resolveSpec('reel-roll-lock-to-word');
  assert.ok(reel.at > sourceTime(reel, 0) - reel.page.pageStart); // 起点在上一子镜收尾内
  assert.ok(reel.lead && reel.lead.shot === 'p12a');
  const trunk = resolveSpec('mindmap-follow', 'inference-trunk');
  assert.ok(trunk.at < sourceTime(trunk, 0.02) - trunk.page.pageStart);
});

test('批次源码没有本机路径、GSAP 调用与不可复现时序', async () => {
  const names = ['specs.js', 'painter.js', 'catalog.js', 'globals.js', 'index.jsx', 'scenes/kit.js',
    'scenes/s1.js', 'scenes/s2.js', 'scenes/s3.js', 'scenes/s4.js', 'scenes/s5.js', 'scenes/s6.js', 'scenes/s7.js', 'scenes/request-card.js'];
  for (const name of names) {
    const content = await readFile(new URL(`${BATCH}/${name}`, root), 'utf8');
    assert.doesNotMatch(content, /\/Users\/|gsap\.(timeline|set|to)\(/, name);
    assert.doesNotMatch(content, /Math\.random\s*\(|setInterval\s*\(|\bfetch\s*\(|XMLHttpRequest|WebSocket|EventSource|\bimport\s*\(|@import\s|url\(\s*["']?(?:https?:|\/\/)/, name);
  }
});

test('场景模块在浏览器全局下登记全部子镜；useTokenization 覆盖 p03a/p03p', async () => {
  const dom = new JSDOM('<!doctype html><body></body>', { url: 'file:///wise-motion/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  try {
    w.__cfg = { cues: PAGES.p03.cues, dur: PAGES.p03.dur };
    for (const name of ['scenes/kit.js', 'scenes/s1.js', 'scenes/s2.js', 'scenes/s3.js', 'scenes/s4.js', 'scenes/s5.js', 'scenes/s6.js', 'scenes/s7.js', 'scenes/request-card.js']) {
      w.eval(await readFile(new URL(`${BATCH}/${name}`, root), 'utf8'));
    }
    const shots = ['p01b', 'p03a', 'p05m', 'p06t', 'p07a', 'p07b', 'p08b', 'p10a', 'p10l', 'p11p', 'p12a', 'p12b', 'p13outro'];
    for (const id of shots) {
      assert.equal(typeof w.K.SC[id]?.draw, 'function', id);
      assert.ok(Number.isFinite(w.K.SC[id].period) && w.K.SC[id].period > 0, id);
    }
    // useTokenization 的覆盖在原页由 p03.html 调用；这里手动执行并核对覆盖生效。
    assert.equal(typeof w.K.useTokenization, 'function');
    w.K.useTokenization();
    w.__cfg = { cues: PAGES.p03.cues, dur: PAGES.p03.dur };
    assert.ok(w.K.SC.p03a.draw.toString().includes('organize'));
    assert.ok(w.K.SC.p03p.draw.toString().includes('organize'));
    // 时间映射纯函数：同页 anchors 反复求值一致。
    const anchors = PAGES.p07.anchors;
    const at = t => {
      for (let j = 1; j < anchors.length; j++) if (t <= anchors[j][0]) {
        const [x0, y0] = anchors[j - 1], [x1, y1] = anchors[j];
        return y0 + (y1 - y0) * Math.max(0, Math.min(1, (t - x0) / Math.max(.001, x1 - x0)));
      }
      return anchors[anchors.length - 1][1];
    };
    assert.equal(at(15.4275), at(15.4275));
    assert.ok(Math.abs((at(36.5) - at(30)) - 1.92 * (36.5 - 30) / (36.84 - 30)) < 2.2); // 末段斜率连续
  } finally {
    w.close(); // kit.js 的 rAF 循环随窗口关闭结束，不挂住测试进程
  }
});

test('每个已选片段均能独立导出真实绘制、素材及许可，复制包无原机路径或 GSAP 依赖（登记合并后通过）', async () => {
  for (const s of SPECS) {
    const p = await projectFor(s.id, { variantId: s.variant });
    assert.equal(p.kind, 'standalone');
    assert.ok(p.effect.reproduction.details.some(d => d.includes(String(s.start))), s.factory + ' 的说明必须与实际片段时钟一致');
    const joined = Object.values(p.files).filter(v => typeof v === 'string').join('\n');
    assert.doesNotMatch(joined, /\/Users\/|gsap\.(timeline|set|to)\(/);
    assert.ok(p.files[`${BATCH}/painter.js`]);
    assert.ok(Buffer.isBuffer(p.files['public/catalog/assets/knowledge-video/SmileySans-Oblique.otf']));
    assert.ok(p.files['catalog/assets/knowledge-video/OFL-SmileySans.txt']);
    const pkg = JSON.parse(p.files['package.json']);
    assert.ok(pkg.scripts['check:source']);
    // 画幅写在导出工程入口的 Composition 上，不在组件源码里。
    assert.match(p.files['index.jsx'], new RegExp('width=\\{' + s.view[2] + '\\}'));
  }
});

test('素材目录三件套与登记引用一致；effects 构建文件包含全部工厂', async () => {
  const source = JSON.parse(await readFile(new URL('catalog/assets/intake-20261203/inference/SOURCE.json', root), 'utf8'));
  assert.equal(source.confirmed, '2026-12-03');
  for (const file of Object.keys(source.files)) {
    assert.doesNotMatch(file, /\.\./);
  }
  const effect = await readFile(new URL('catalog/effects/intake-20261203-inference.js', root), 'utf8');
  for (const s of SPECS) assert.ok(effect.includes(JSON.stringify(s.factory).slice(1, -1)), s.factory);
  const assets = await readdir(new URL('catalog/assets/intake-20261203/inference/', root));
  for (const name of ['README.md', 'SOURCE.json', 'verify-source.mjs']) assert.ok(assets.includes(name), name);
});
