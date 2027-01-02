// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
import {build} from 'esbuild';
import {readFile, readdir, writeFile, stat} from 'node:fs/promises';
import path from 'node:path';
import {assertProjectWrite} from './output-boundary.mjs';
// 按来源和收录批次拆包。只加载当前动作的绘制代码。
const INTAKES = {
  '20261203': {inference: '推理框架', 'ai-costly': '又贵又难用', codex6skill: 'AI 必装的 6 个 Skill', boids: '鸟群'},
  '20261226': {colony: '偏航', grains: '积沙与行水'}
};
export async function buildIntakeMotion(checking = false) {
  const root = new URL('../', import.meta.url);
  for (const [stamp, films] of Object.entries(INTAKES)) for (const [film, name] of Object.entries(films)) {
    const date = stamp.replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3');
    const entry = new URL(`catalog/remotion/intake-${stamp}/${film}/catalog.js`, root);
    const result = await build({absWorkingDir: root.pathname, entryPoints: [entry.pathname], bundle: true, write: false,
      format: 'iife', target: ['chrome120', 'safari17'], minify: true, legalComments: 'eof'});
    const content = `/* ${name} selected drawings (${date} intake). Apache-2.0; see catalog/assets/intake-${stamp}/${film}. */\n` + result.outputFiles[0].text;
    const target = new URL(`catalog/effects/intake-${stamp}-${film}.js`, root);
    if (checking) {
      if (await readFile(target, 'utf8') !== content) throw new Error(`${name}动作绘制文件过期，请运行 npm run build`);
    } else {
      await assertProjectWrite(target.pathname);
      await writeFile(target, content);
    }
  }
  await buildIntakeImages(checking);
}
// 鸟群的贴图原字节封装成按需脚本：本机直开目录页时，按文件地址载入的图片会让画布受跨来源限制，静态缩略图导不出来。
// 与 build-scene-images.mjs 同一做法；独立工程仍从素材目录读取原图。
async function buildIntakeImages(checking) {
  const root = new URL('../', import.meta.url);
  const directory = 'assets/intake-20261203/boids/';
  const folder = new URL('catalog/' + directory, root);
  if (!await stat(folder).then(() => true, () => false)) return;
  const images = {};
  for (const name of (await readdir(folder, {recursive: true})).filter(name => name.endsWith('.webp')).sort()) {
    images[directory + name.split(path.sep).join('/')] = 'data:image/webp;base64,' + (await readFile(new URL(name, folder))).toString('base64');
  }
  const source = `/* 鸟群贴图（WebP 原字节）封装；来源记录见 assets/intake-20261203/boids。 */\n` +
    'globalThis.WiseIntakeImages=Object.assign(globalThis.WiseIntakeImages||{},' + JSON.stringify(images) + ');\n';
  const target = new URL('catalog/effects/intake-20261203-boids-images.js', root);
  if (checking) {
    if (await readFile(target, 'utf8') !== source) throw new Error('鸟群贴图封装与原件不同，请运行 npm run build');
  } else {
    await assertProjectWrite(target.pathname);
    await writeFile(target, source);
  }
}
