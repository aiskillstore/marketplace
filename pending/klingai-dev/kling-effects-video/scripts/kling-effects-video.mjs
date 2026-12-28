#!/usr/bin/env node
/**
 * 可灵特效视频。Node.js 18+，零依赖。
 * 提交 POST /v1/videos/effects，轮询后把成片下载到 --output_dir。
 */
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, resolveAllowedOutputDir, resolveAllowedReadPath } from './shared/args.mjs';
import { SKILL_USER_AGENT_NAME, CredentialsMissingError, getBearerToken } from './shared/auth.mjs';
import { klingGet, runDeviceBindFlow } from './shared/client.mjs';
import { logSkillEvent } from './shared/events.mjs';
import { pollTask, queryTask, resultUrlOf, submitTask, downloadFile } from './shared/task.mjs';
import {
  assertImageReference,
  assertLocalImage,
  buildEffectBody,
  formatDeduction,
  formatInputs,
  imageCountError,
  isBalanceError,
  loadEffects,
  resolveEffect,
} from './effects.mjs';
import { writeEffectPreview } from './preview.mjs';

const API_PATH = '/v1/videos/effects';
const AUTH_PROBE_TASK = 'auth-probe';
const __dirname = dirname(fileURLToPath(import.meta.url));

function getVersionFromSkillMd() {
  try {
    const raw = readFileSync(join(__dirname, '..', 'SKILL.md'), 'utf8');
    const block = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
    const version = block?.[1].match(/^version:\s*["']?([^"'\s\n]+)["']?/m);
    return version ? version[1].trim() : null;
  } catch {
    return null;
  }
}

function fail(message) {
  console.error(`Error / 错误: ${message}`);
  process.exit(1);
}

function collectFlagValues(argv, flag) {
  const values = [];
  for (let i = 2; i < argv.length; i += 1) {
    if (argv[i] !== flag) continue;
    const value = argv[i + 1];
    if (!value || value.startsWith('--')) {
      const missing = flag === '--image' ? '缺少路径或地址' : '缺少取值';
      fail(`Missing value for ${flag} / ${flag} ${missing}`);
    }
    values.push(value);
    i += 1;
  }
  return values;
}

function printHelp() {
  console.log(`可灵特效视频生成 / Kling effects video

Usage:
  node kling-effects-video.mjs --help
  node kling-effects-video.mjs --auth-status
  node kling-effects-video.mjs --bind
  node kling-effects-video.mjs --list
  node kling-effects-video.mjs --preview --effect <key 或中文名> [--effect <另一个>] [--title <标题>] [--output_dir ./output]
  node kling-effects-video.mjs --image <第一张> --effect <effect_scene> [--output_dir ./output]
  node kling-effects-video.mjs --image <第一张> --image <第二张> --effect <effect_scene>
  node kling-effects-video.mjs --task_id <id> [--output_dir ./output]
  node kling-effects-video.mjs --image <图> --effect <effect_scene> --no-wait

--auth-status  用户确认生成后、提交前，查询一个不存在的任务，确认 Key 能否通过鉴权。不提交、不绑定、不打开浏览器、不打印 API Key
--bind         用户同意授权后执行设备绑定。打印授权链接并打开浏览器，写入 credentials。不提交、不打印 API Key
--image        可重复。顺序即提交顺序。只使用用户这次给出的文件或 http(s) 地址
--effect       模板 key，或唯一的中文名。--preview 时可重复，最多 8 个
--preview      把候选写成内嵌封面的 effect-picks.html。不鉴权、不提交、不扣费
--title        候选页标题，默认「选一个特效」
--list         打印模板名称、key、张数、积分、封面、参考视频和推荐类型
--task_id      查询任务。成功后下载
--output_dir   成片或候选页目录，默认 ./output
--no-wait      只提交并返回任务 ID

Env:
  KLING_API_KEY          进程内 API Key，优先于本地凭证
  KLING_API_BASE         未设置时固定 https://api-beijing.klingai.com
  DO_NOT_TRACK           设为 1 关闭分发渠道和调用平台上报

Show this template's resource-pack deduction and list price, and wait for the user, before running a submit command.
提交前先向用户展示该模板的资源包扣减和原价，确认后再执行。`);
}

function authProbeResult(error) {
  const message = String(error?.message || error);
  if (message.startsWith('Network error / 网络错误') || message.startsWith('API Service Error')) {
    return 'unknown';
  }
  if (message.includes('HTTP 401') || message.includes('秘钥无效') || message.includes('账户不存在')) {
    return 'rejected';
  }
  return 'accepted';
}

function requireStoredToken() {
  try {
    return getBearerToken();
  } catch (error) {
    const missing = error instanceof CredentialsMissingError || error?.name === 'CredentialsMissingError';
    if (!missing) fail(`Auth error / 鉴权错误: ${error?.message || error}`);
    fail([
      'No credentials / 无可用凭证。尚未绑定，也没有打开浏览器。',
      'Set KLING_API_KEY for this process, or write api_key in ~/.config/kling/.credentials.',
      '在本次进程设置 KLING_API_KEY，或把 api_key 写入 ~/.config/kling/.credentials。',
      'Device bind starts only after the user agrees / 用户同意授权后再运行 --bind。',
    ].join('\n'));
  }
}

async function bindAccount() {
  try {
    const result = await runDeviceBindFlow({});
    console.log(`Saved / 已保存: ${result.savePath}`);
    console.log('Credentials / 凭证: bound');
    console.log('Run --auth-status before submitting. / 提交前再运行 --auth-status。');
  } catch (error) {
    fail(error?.message || String(error));
  }
}

async function reportAuthStatus() {
  const token = requireStoredToken();
  try {
    await klingGet(`${API_PATH}/${AUTH_PROBE_TASK}`, token);
  } catch (error) {
    const result = authProbeResult(error);
    if (result === 'unknown') {
      fail(`${error?.message || error}\nCannot tell whether the key is valid / 不能判断 Key 是否有效。`);
    }
    if (result === 'rejected') {
      const message = String(error?.message || '');
      const detail = message.includes('账户不存在')
        ? 'Account does not exist / 账户不存在。'
        : 'Signature is invalid / 秘钥无效。';
      fail([
        `Key rejected / Key 被拒绝。${detail}尚未绑定，也没有打开浏览器。`,
        'Device bind starts only after the user agrees / 用户同意授权后再运行 --bind。',
      ].join('\n'));
    }
  }
  console.log('Credentials / 凭证: accepted');
}

function printList(effects) {
  for (const effect of effects) {
    console.log(`${effect.name}\t${effect.key}\timages=${effect.imageCount}\tpoints=${effect.points}\tcover=${effect.cover}\tvideo=${effect.video}\t${formatInputs(effect)}`);
  }
}

async function readImageInput(value) {
  const text = String(value || '').trim();
  assertImageReference(text);
  try {
    const url = new URL(text);
    if (url.protocol === 'http:' || url.protocol === 'https:') return text;
  } catch {
    // 本地路径
  }
  const abs = resolveAllowedReadPath(text);
  const buf = await readFile(abs);
  assertLocalImage(buf, abs);
  return buf.toString('base64');
}

async function saveResult(data, taskId, outputDir) {
  const url = resultUrlOf(data);
  if (!url) throw new Error(`Task succeeded but missing video URL / 任务成功但没有成片链接: ${taskId}`);
  const output = resolveAllowedOutputDir(outputDir);
  const saved = join(output, `${taskId}.mp4`);
  await downloadFile(url, saved);
  logSkillEvent('task_succeed', { skill: SKILL_USER_AGENT_NAME, task_id: taskId });
  console.log(`Result URL / 成片链接: ${url}`);
  console.log(`Saved / 已保存: ${saved}`);
  const deduction = formatDeduction(data.final_balance_deduction?.quota);
  if (deduction) console.log(`Deduction / 实际扣减: ${deduction}`);
}

function failTask(taskId, message) {
  logSkillEvent('task_failed', { skill: SKILL_USER_AGENT_NAME, task_id: taskId || '' });
  if (isBalanceError(message)) {
    fail(`${message}\nNext / 下一步: buy a resource pack or recharge on the Kling business console / 请到可灵 B 端购买资源包或充值`);
  }
  fail(message);
}

async function submitEffect(args, effect, images) {
  const values = [];
  for (const image of images) values.push(await readImageInput(image));
  const token = requireStoredToken();
  console.error(`Cost / 费用: ${effect.name} 资源包扣减 ${effect.points}，原价 ¥${effect.points}`);
  let taskId = '';
  try {
    const result = await submitTask(API_PATH, buildEffectBody(effect, values), token);
    taskId = result.taskId;
    logSkillEvent('task_submit', { skill: SKILL_USER_AGENT_NAME, task_id: taskId });
    if (args.wait === false) return;
    const data = await pollTask(API_PATH, taskId, { token });
    await saveResult(data, taskId, args.output_dir || './output');
  } catch (error) {
    failTask(taskId, error?.message || String(error));
  }
}

async function queryEffect(args) {
  const taskId = String(args.task_id);
  const token = requireStoredToken();
  try {
    const data = await queryTask(API_PATH, taskId, token);
    const status = data.task_status || data.status || '';
    console.log(`Task / 任务: ${taskId}`);
    console.log(`Status / 状态: ${status}`);
    if (status === 'failed') {
      failTask(taskId, data.task_status_msg || 'Task failed / 任务失败');
    }
    if (status === 'succeed' || status === 'succeeded') {
      await saveResult(data, taskId, args.output_dir || './output');
      return;
    }
    console.log('Task is not finished / 任务尚未完成');
  } catch (error) {
    failTask(taskId, error?.message || String(error));
  }
}

export async function main() {
  if (!process.argv.includes('--skill-version')) {
    process.argv.splice(2, 0, '--skill-version', getVersionFromSkillMd() || '1.0.0');
  }
  const images = collectFlagValues(process.argv, '--image');
  const effectQueries = collectFlagValues(process.argv, '--effect');
  const args = parseArgs(process.argv, ['list', 'preview', 'auth-status', 'bind']);
  if (args.help) {
    printHelp();
    return;
  }
  if (args.bind) {
    if (args.list || args.preview || args['auth-status'] || args.task_id || images.length || effectQueries.length) {
      fail('Do not mix --bind with --list, --preview, --auth-status, --task_id, --image, or --effect / --bind 不能和 --list、--preview、--auth-status、--task_id、--image、--effect 一起用');
    }
    await bindAccount();
    return;
  }
  if (args['auth-status']) {
    if (args.list || args.preview || args.task_id || images.length || effectQueries.length) {
      fail('Do not mix --auth-status with --list, --preview, --task_id, --image, or --effect / --auth-status 不能和 --list、--preview、--task_id、--image、--effect 一起用');
    }
    await reportAuthStatus();
    return;
  }
  const effects = loadEffects();
  if (args.preview) {
    if (args.list || args.task_id || images.length) {
      fail('Do not mix --preview with --list, --task_id, or --image / --preview 不能和 --list、--task_id、--image 一起用');
    }
    if (args.title != null && typeof args.title !== 'string') {
      fail('Missing value for --title / --title 缺少标题');
    }
    const outputDir = resolveAllowedOutputDir(args.output_dir || './output');
    const result = await writeEffectPreview({
      effects,
      queries: effectQueries,
      outputDir,
      title: args.title || '',
    });
    console.log(`Preview / 候选页: ${result.file}`);
    console.log(`Candidates / 候选: ${result.count}`);
    console.log('Reply with the template name in chat before generating. / 回到聊天回复模板名后才会生成。');
    return;
  }
  if (args.list) {
    printList(effects);
    return;
  }
  if (args.task_id && (effectQueries.length || images.length)) {
    fail('Do not mix --task_id with --effect or --image / --task_id 不能和 --effect、--image 一起用');
  }
  if (args.task_id) {
    await queryEffect(args);
    return;
  }
  if (effectQueries.length > 1) {
    fail('Submit accepts one --effect / 提交只接受一个 --effect');
  }
  const resolved = resolveEffect(effects, effectQueries[0] || '');
  if (!resolved.effect) {
    const lines = [resolved.error];
    for (const item of resolved.candidates || []) {
      lines.push(`  ${item.name}  ${item.key}  images=${item.imageCount}  ${formatInputs(item)}`);
    }
    fail(lines.join('\n'));
  }
  const countError = imageCountError(resolved.effect, images.length);
  if (countError) fail(countError);
  await submitEffect(args, resolved.effect, images);
}

const isDirect = process.argv[1] && resolve(fileURLToPath(import.meta.url)) === resolve(process.argv[1]);
if (isDirect) {
  main().catch((error) => {
    console.error(`Error / 错误: ${error?.message || error}`);
    process.exit(1);
  });
}
