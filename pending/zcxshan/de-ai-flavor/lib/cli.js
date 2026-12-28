#!/usr/bin/env node
/**
 * dsh-deai 命令行：
 *   scan   [file]   扫描并输出体检报告（默认 Markdown，--json 输出结构化结果）
 *   fix    [file]   只做确定性的安全修正（套话替换、标点），输出修正后的文本
 *   rewrite [file]  打印一份可直接交给任意大模型的「去 AI 味改写指令 + 诊断 + 原文」
 *
 * 文件省略或为 `-` 时从 stdin 读取。零依赖、零网络。
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { scan } from './scan.js';
import { renderReport, renderJson } from './render.js';
import { analyze, applyFixes, buildRewritePrompt } from './rewrite.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const PROFILES = ['general', 'academic', 'business', 'fiction'];
const VERSION = (() => {
  // 插件形态：root/package.json；独立 skill 形态：lib/version.json（由 scripts/sync-skill-lib.mjs 生成）。
  for (const file of [join(root, 'package.json'), join(here, 'version.json')]) {
    try {
      const data = JSON.parse(readFileSync(file, 'utf8'));
      if (data.version) return data.version;
    } catch {
      // 换下一个候选
    }
  }
  return '0.0.0';
})();

const HELP = `dsh-deai ${VERSION} — 去 AI 味体检与改写助手（零依赖、零网络）

用法:
  dsh-deai scan    [file] [选项]    扫描文本，输出模式风险分与命中证据（默认 Markdown）
  dsh-deai fix     [file] [选项]    只做确定性修正（套话替换、感叹号/加粗），输出修正后文本
  dsh-deai rewrite [file] [选项]    打印「改写指令 + 诊断 + 原文」，可直接交给任意大模型改写
  dsh-deai --help | --version

file 省略或为 - 时从标准输入读取。

选项:
  --json            输出 JSON（仅 scan；fix 的 --json 输出 {fixed, applied}）
  --profile <p>     文体: general(默认) | academic | business | fiction
  --lang <zh|en>    报告语言（仅 scan，默认 zh）
  --max-chars <n>   扫描上限，默认 60000（仅 scan）
  --write           就地写回文件（仅 fix；需要 file，stdin 不可用）
  --out <path>      写到指定文件（仅 fix）

退出码: 0 成功；1 运行错误（如文件不存在）；2 用法错误。

示例:
  dsh-deai scan draft.md
  dsh-deai scan draft.md --json
  cat draft.txt | dsh-deai scan --profile academic
  dsh-deai fix draft.md --write
  dsh-deai rewrite draft.md --profile business > prompt.txt
`;

class UsageError extends Error {}

function parseArgs(argv) {
  const opts = { _: [], json: false, write: false };
  const takesValue = new Set(['profile', 'lang', 'max-chars', 'out']);
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--') {
      opts._.push(...argv.slice(i + 1));
      break;
    }
    if (a === '--json') opts.json = true;
    else if (a === '--write') opts.write = true;
    else if (a === '--help' || a === '-h') opts.help = true;
    else if (a === '--version' || a === '-v') opts.version = true;
    else if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      const key = eq > 0 ? a.slice(2, eq) : a.slice(2);
      if (!takesValue.has(key)) throw new UsageError(`未知选项: --${key}`);
      const value = eq > 0 ? a.slice(eq + 1) : argv[++i];
      if (value === undefined || value === '') throw new UsageError(`选项 --${key} 需要一个值`);
      opts[key] = value;
    } else opts._.push(a);
  }
  if (opts.profile !== undefined && !PROFILES.includes(opts.profile)) {
    throw new UsageError(`--profile 只能是 ${PROFILES.join(' | ')}`);
  }
  if (opts.lang !== undefined && !['zh', 'en'].includes(opts.lang)) {
    throw new UsageError('--lang 只能是 zh 或 en');
  }
  if (opts['max-chars'] !== undefined) {
    const n = Number(opts['max-chars']);
    if (!Number.isFinite(n) || n < 1) throw new UsageError('--max-chars 需要一个正数');
    opts.maxChars = Math.floor(n);
  }
  return opts;
}

function readInput(file) {
  if (file === undefined || file === '-') {
    try {
      return readFileSync(0, 'utf8');
    } catch (err) {
      throw new Error(`读取标准输入失败: ${err.message}`);
    }
  }
  if (!existsSync(file)) throw new Error(`文件不存在: ${file}`);
  return readFileSync(file, 'utf8');
}

function cmdScan(opts) {
  const file = opts._[1];
  let text = readInput(file);
  const profile = opts.profile || 'general';
  const maxChars = opts.maxChars ?? 60000;
  let note;
  if (text.length > maxChars) {
    text = text.slice(0, maxChars);
    note = `文本超过上限（${maxChars} 字符），仅扫描了前 ${maxChars} 个字符。`;
  }
  const result = scan(text, { profile });
  if (note) result.note = note;
  process.stdout.write(opts.json ? renderJson(result) + '\n' : renderReport(result, { locale: opts.lang || 'zh' }));
}

function cmdFix(opts) {
  const file = opts._[1];
  const text = readInput(file);
  const profile = opts.profile || 'general';
  const a = analyze(text, { profile });
  const autoIds = a.issues.filter((i) => i.kind === 'auto').map((i) => i.id);
  const { text: fixed, applied } = applyFixes(text, a, autoIds);
  if (opts.write) {
    if (file === undefined || file === '-') throw new UsageError('--write 需要指定文件，不能用于标准输入');
    writeFileSync(file, fixed, 'utf8');
    process.stderr.write(`已写回 ${file}：应用 ${applied.length} 处确定性修正。\n`);
  } else if (opts.out) {
    writeFileSync(opts.out, fixed, 'utf8');
    process.stderr.write(`已写入 ${opts.out}：应用 ${applied.length} 处确定性修正。\n`);
  } else if (opts.json) {
    process.stdout.write(renderJson({ applied, fixed }) + '\n');
  } else {
    process.stdout.write(fixed);
  }
}

function cmdRewrite(opts) {
  const file = opts._[1];
  const text = readInput(file);
  const profile = opts.profile || 'general';
  const a = analyze(text, { profile });
  process.stdout.write(buildRewritePrompt(text, a, { profile }) + '\n');
}

function main(argv) {
  let opts;
  try {
    opts = parseArgs(argv);
  } catch (err) {
    if (err instanceof UsageError) {
      process.stderr.write(`dsh-deai: ${err.message}\n运行 dsh-deai --help 查看用法。\n`);
      return 2;
    }
    throw err;
  }
  if (opts.version) {
    process.stdout.write(VERSION + '\n');
    return 0;
  }
  const cmd = opts._[0];
  if (opts.help || cmd === undefined || cmd === 'help') {
    process.stdout.write(HELP);
    return 0;
  }
  try {
    if (cmd === 'scan') cmdScan(opts);
    else if (cmd === 'fix') cmdFix(opts);
    else if (cmd === 'rewrite') cmdRewrite(opts);
    else throw new UsageError(`未知子命令: ${cmd}`);
    return 0;
  } catch (err) {
    if (err instanceof UsageError) {
      process.stderr.write(`dsh-deai: ${err.message}\n运行 dsh-deai --help 查看用法。\n`);
      return 2;
    }
    process.stderr.write(`dsh-deai: ${err.message}\n`);
    return 1;
  }
}

process.exitCode = main(process.argv.slice(2));
