// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdtemp, readFile, realpath, rm, stat, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const stableVersion = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const assetName = version => `wise-motion-${version}.tgz`;

// 把检查通过的包挂到版本对应的 GitHub Release。重跑只补缺失的资产；
// 已上传的同名资产不覆盖，避免悄悄换掉别人已经安装的包。
export async function publishRelease({version, manifest, packageFile, repository, counts, run, log = console.log}) {
  if (!stableVersion.test(version) || manifest?.name !== 'wise-motion' || manifest.version !== version) {
    throw new Error('发布包名称或版本与当前项目不一致，请重新构建、打包和检查');
  }
  const tag = `v${version}`;
  const file = await realpath(packageFile);
  if (path.basename(file) !== assetName(version) || !(await stat(file)).isFile()) {
    throw new Error(`发布目标必须是已检查的 ${assetName(version)}`);
  }
  const bytes = await readFile(file);
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  const checksum = `${sha256}  ${assetName(version)}\n`;
  const releasePath = `repos/${repository}/releases/tags/${tag}`;
  const readRelease = () => JSON.parse(run('api', releasePath));
  let release;
  try { release = readRelease(); }
  catch (error) { if (!/HTTP 404/.test(String(error.stderr || error.message))) throw error; }

  if (!release) {
    const directory = await mkdtemp(path.join(tmpdir(), 'wise-motion-release-'));
    try {
      const notes = path.join(directory, 'notes.md');
      await writeFile(notes, [
        `## Wise Motion ${version}`, '',
        '共享组件包通过 GitHub Release 分发；npm 上的 wise-motion 已停止更新。', '',
        `- 包文件：\`${assetName(version)}\`（${(bytes.length / 1e6).toFixed(1)} MB，SHA-256 \`${sha256}\`）`,
        `- 目录：${counts.action} 个单个动作、${counts.illustration} 个插画单图、${counts.composition} 个组合片段，共 ${counts.total} 项`,
        `- 安装：\`npm install --save-exact https://github.com/${repository}/releases/download/${tag}/${assetName(version)}\`，配套依赖按包内 package.json 的固定版本安装`,
        '- 积木背景的 93 张无损帧不随包提供，由素材安装程序从本标签下载', ''
      ].join('\n'));
      run('release', 'create', tag, '--verify-tag', '--title', `Wise Motion ${version}`, '--notes-file', notes);
    } finally { await rm(directory, {recursive: true, force: true}); }
    release = readRelease();
  }

  const upload = async (name, content, location) => {
    const existing = release.assets.find(asset => asset.name === name);
    const same = !existing || existing.size === content.length &&
      (!existing.digest || existing.digest === `sha256:${createHash('sha256').update(content).digest('hex')}`);
    if (existing && same) { log(`Release 已有相同的 ${name}，不重复上传。`); return; }
    if (existing && existing.state !== 'starter') {
      throw new Error(`Release ${tag} 已有内容不同的 ${name}；为保护已安装的用户不覆盖，请改用新的版本号`);
    }
    // 上传中断会留下 starter 状态的占位资产，只能替换它。
    run('release', 'upload', tag, location, ...(existing ? ['--clobber'] : []));
    log(`已上传 ${name}。`);
  };
  await upload(assetName(version), bytes, file);
  const checksumFile = path.join(path.dirname(file), `${assetName(version)}.sha256`);
  await writeFile(checksumFile, checksum);
  await upload(`${assetName(version)}.sha256`, Buffer.from(checksum), checksumFile);

  const asset = readRelease().assets.find(item => item.name === assetName(version));
  if (asset?.state !== 'uploaded' || asset.size !== bytes.length) throw new Error(`Release ${tag} 的包没有完整上传`);
  log(`已发布：${asset.browser_download_url}`);
  return {tag, url: asset.browser_download_url, bytes: bytes.length, sha256};
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const root = fileURLToPath(new URL('../', import.meta.url));
    const [input, ...extra] = process.argv.slice(2);
    if (!input || input.startsWith('-') || extra.length) {
      throw new Error('用法：npm run release:package -- /发布包/wise-motion-版本.tgz');
    }
    const project = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));
    // 读取包内清单而不解压到磁盘，确认上传的是当前项目的那一份。
    const packed = JSON.parse(execFileSync('tar', ['-xOf', path.resolve(input), 'package/package.json'], {encoding: 'utf8'}));
    const registry = JSON.parse(await readFile(path.join(root, 'catalog/registry.json'), 'utf8'));
    const tally = kind => registry.effects.filter(effect => effect.kind === kind).length;
    await publishRelease({version: project.version, manifest: packed, packageFile: input,
      repository: process.env.GITHUB_REPOSITORY || 'WiseWong6/wise-motion',
      counts: {action: tally('action'), illustration: tally('illustration'), composition: tally('composition'), total: registry.effects.length},
      run: (command, ...args) => execFileSync('gh', [command, ...args], {encoding: 'utf8', maxBuffer: 64 * 1024 * 1024})});
  } catch (error) {
    console.error(error.stderr?.toString().trim() || error.message);
    process.exitCode = 1;
  }
}
