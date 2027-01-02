// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
// 在独立导出目录中核对所选动作的实现和素材。
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const root = resolve(import.meta.dirname, '../../..');
const name = process.argv[2];
assert.ok(['colony', 'grains'].includes(name));
const source = JSON.parse(await readFile(new URL(name + '/SOURCE.json', import.meta.url), 'utf8'));
const targets = Object.entries(source.implementation).map(([target,sha256]) => ({target,sha256}));
try {
  const binary = await readFile(resolve(root,'binary-assets.json'),'utf8');
  targets.push(...JSON.parse(binary));
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}
for (const {target,sha256,bytes} of targets) {
  assert.ok(/^(?:catalog|public)\/[A-Za-z0-9_./-]+$/.test(target) && !target.includes('..'));
  const data = await readFile(resolve(root,target));
  if (bytes !== undefined) assert.equal(data.length, bytes, target);
  assert.equal(createHash('sha256').update(data).digest('hex'), sha256, target);
}
console.log('已核对 ' + targets.length + ' 个绘制文件和素材。');
