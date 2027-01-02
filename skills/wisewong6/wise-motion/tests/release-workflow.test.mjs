// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {readFile,mkdtemp,realpath,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {checkRelease} from '../scripts/check-release.mjs';
import {publishRelease} from '../scripts/publish-release.mjs';

function fixture(overrides = {}) {
  const metadata = {name: 'wise-motion', version: '1.2.3'};
  return {manifest: {...metadata, repository: {url: 'git+https://github.com/WiseWong6/wise-motion.git'}},
  lockfile: {...metadata, packages: {'': {...metadata}}},
  repository: 'WiseWong6/wise-motion', event: 'push', ref: 'refs/tags/v1.2.3', ...overrides};
}

test('版本标签和主分支手动运行均可通过，标签手动重试也核对包版本', () => {
  for (const data of [fixture(), fixture({event: 'workflow_dispatch', ref: 'refs/heads/main'}),
    fixture({event: 'workflow_dispatch'})]) assert.equal(checkRelease(data), 'wise-motion@1.2.3');
});

test('误打标签、普通分支、其它仓库和非发布事件在上传前被拒绝', () => {
  for (const change of [
    {ref: 'refs/tags/v1.2.2'}, {ref: 'refs/tags/v1.2.3-rc.1'}, {ref: 'refs/heads/main'},
    {event: 'workflow_dispatch', ref: 'refs/heads/feature'},
    {event: 'workflow_dispatch', ref: 'refs/tags/v1.2.2'},
    {repository: 'someone/wise-motion'}, {event: 'pull_request'}
  ]) assert.throws(() => checkRelease(fixture(change)));
});

test('锁定文件、包身份、稳定版本和发布仓库必须全部对应', () => {
  const cases = [
    data => { data.lockfile.version = '1.2.2'; },
    data => { data.lockfile.packages[''].version = '1.2.2'; },
    data => { delete data.lockfile.packages; },
    data => { data.manifest.name = 'another-package'; },
    data => { data.manifest.private = true; },
    data => { data.manifest.version = '1.2.3-rc.1'; },
    data => { data.manifest.version = '01.2.3'; },
    data => { data.manifest.repository.url = 'git+https://github.com/someone/wise-motion.git'; }
  ];
  for (const change of cases) {
    const data = fixture();
    change(data);
    assert.throws(() => checkRelease(data));
  }
});

test('实际命令从项目位置读取包配置，不依赖调用目录，并正确返回失败状态', async () => {
  const script = fileURLToPath(new URL('../scripts/check-release.mjs', import.meta.url));
  const manifest = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
  const env = {...process.env, GITHUB_REPOSITORY: 'WiseWong6/wise-motion',
    GITHUB_EVENT_NAME: 'push', GITHUB_REF: `refs/tags/v${manifest.version}`};
  assert.match(execFileSync(process.execPath, [script], {env, cwd: '/', encoding: 'utf8'}), /发布前核对通过/);
  assert.throws(() => execFileSync(process.execPath, [script],
    {env: {...env, GITHUB_REF: 'refs/tags/v0.0.0'}, cwd: '/', stdio: 'pipe'}),
  error => error.status === 1 && /发布标签/.test(error.stderr.toString()));
});

test('发布流程打包后只上传到 GitHub Release，不再向 npm 发布', async () => {
  const workflow = await readFile(new URL('../.github/workflows/publish.yml', import.meta.url), 'utf8');
  assert.match(workflow, /npm pack --ignore-scripts/);
  assert.match(workflow, /npm run release:package -- "\$PACKAGE_FILE"/);
  assert.match(workflow, /contents: write/);
  assert.doesNotMatch(workflow, /registry\.npmjs\.org|id-token|NPM_TOKEN|publish:package/);
});

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

// 用 gh 替身记录调用；release 为 null 表示这个标签还没有 Release。
function github({release, bytes}) {
  const calls = [];
  let current = release;
  const asset = (name, state = 'uploaded') => ({name, size: bytes.get(name).length, state,
    digest: 'sha256:' + sha256(bytes.get(name)), browser_download_url: 'https://github.com/WiseWong6/wise-motion/releases/download/v1.2.3/' + name});
  const run = (command, ...args) => {
    calls.push([command, ...args.map(arg => String(arg))]);
    if (command === 'api') {
      if (!current) throw Object.assign(new Error('gh: Not Found (HTTP 404)'), {stderr: 'gh: Not Found (HTTP 404)'});
      return JSON.stringify(current);
    }
    if (command === 'release' && args[0] === 'create') { current = {id: 7, assets: []}; return ''; }
    if (command === 'release' && args[0] === 'upload') {
      const name = path.basename(args[2]), file = args[2];
      bytes.set(name, readFileSync(file));
      current.assets = current.assets.filter(item => item.name !== name).concat([asset(name)]);
      return '';
    }
    throw new Error('意外的命令：' + command);
  };
  return {run, calls};
}

async function packageFixture() {
  // 发布脚本按真实路径上传，比较时也要用真实路径。
  const directory = await realpath(await mkdtemp(path.join(tmpdir(), 'wise-release-')));
  const file = path.join(directory, 'wise-motion-1.2.3.tgz');
  const bytes = new Map([['wise-motion-1.2.3.tgz', Buffer.from('checked package fixture')]]);
  await writeFile(file, bytes.get('wise-motion-1.2.3.tgz'));
  return {directory, options: {version: '1.2.3', manifest: {name: 'wise-motion', version: '1.2.3'}, packageFile: file,
    repository: 'WiseWong6/wise-motion', counts: {action: 1, illustration: 2, composition: 3, total: 6}}, bytes};
}

const uploads = remote => remote.calls.filter(call => call[0] === 'release' && call[1] === 'upload');

test('标签还没有 Release 时创建它，上传包和校验文件，返回下载地址', async () => {
  const {directory, options, bytes} = await packageFixture();
  const content = bytes.get('wise-motion-1.2.3.tgz');
  const remote = github({bytes});
  try {
    const result = await publishRelease({...options, run: remote.run, log() {}});
    assert.deepEqual([result.url, result.bytes, result.sha256], [
      'https://github.com/WiseWong6/wise-motion/releases/download/v1.2.3/wise-motion-1.2.3.tgz', content.length, sha256(content)]);
    const commands = remote.calls.map(call => call.slice(0, 2).join(' '));
    assert.deepEqual(commands, ['api repos/WiseWong6/wise-motion/releases/tags/v1.2.3', 'release create',
      'api repos/WiseWong6/wise-motion/releases/tags/v1.2.3', 'release upload', 'release upload',
      'api repos/WiseWong6/wise-motion/releases/tags/v1.2.3']);
    assert.deepEqual(remote.calls[1].slice(2, 6), ['v1.2.3', '--verify-tag', '--title', 'Wise Motion 1.2.3']);
    assert.deepEqual(uploads(remote).map(call => call.slice(3)), [
      [path.join(directory, 'wise-motion-1.2.3.tgz')], [path.join(directory, 'wise-motion-1.2.3.tgz.sha256')]]);
    assert.ok(uploads(remote).every(call => call[2] === 'v1.2.3' && !call.includes('--clobber')));
  } finally { await rm(directory, {recursive: true, force: true}); }
});

test('重跑时相同的资产不重复上传，只有中断留下的占位资产才被替换', async () => {
  const {directory, options, bytes} = await packageFixture();
  const content = bytes.get('wise-motion-1.2.3.tgz');
  const uploaded = {name: 'wise-motion-1.2.3.tgz', size: content.length, state: 'uploaded', digest: 'sha256:' + sha256(content)};
  const placeholder = {name: 'wise-motion-1.2.3.tgz', size: 0, state: 'starter'};
  try {
    const same = github({bytes, release: {id: 7, assets: [uploaded]}});
    await publishRelease({...options, run: same.run, log() {}});
    assert.deepEqual(uploads(same).map(call => path.basename(call[3])), ['wise-motion-1.2.3.tgz.sha256']);
    const interrupted = github({bytes, release: {id: 7, assets: [placeholder]}});
    await publishRelease({...options, run: interrupted.run, log() {}});
    assert.deepEqual(uploads(interrupted).map(call => call.slice(3)), [
      [path.join(directory, 'wise-motion-1.2.3.tgz'), '--clobber'], [path.join(directory, 'wise-motion-1.2.3.tgz.sha256')]]);
  } finally { await rm(directory, {recursive: true, force: true}); }
});

test('Release 里已有内容不同的同名包时拒绝覆盖，包名或版本不符时不联网', async () => {
  const {directory, options, bytes} = await packageFixture();
  const content = bytes.get('wise-motion-1.2.3.tgz');
  const replaced = {name: 'wise-motion-1.2.3.tgz', size: content.length, state: 'uploaded', digest: 'sha256:' + '0'.repeat(64)};
  try {
    const different = github({bytes, release: {id: 7, assets: [replaced]}});
    await assert.rejects(publishRelease({...options, run: different.run, log() {}}), /内容不同的.*不覆盖/);
    assert.ok(!different.calls.some(call => call[0] === 'release'));
    for (const change of [{manifest: {name: 'wise-motion', version: '1.2.2'}}, {version: '1.2.3-rc.1'}]) {
      const remote = github({bytes});
      await assert.rejects(publishRelease({...options, ...change, run: remote.run, log() {}}), /名称或版本|稳定版本/);
      assert.equal(remote.calls.length, 0);
    }
  } finally { await rm(directory, {recursive: true, force: true}); }
});
