#!/usr/bin/env node
// Local planning and delivery; generation and task lookup use the existing Core CLI.
import { dirname, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { plan, readJSON, report, validate } from './scene-project.mjs';
import { exportImage, inspectImage } from './scene-output.mjs';

const help = `Usage: node scene-set.mjs <plan|report> --project FILE
  plan    核算图位、素材和新增任务数量
  report  导出图片并生成本地交付报告`;

async function main() {
  const [action, ...args] = process.argv.slice(2);
  if (!action || action === '--help' || args.includes('--help')) { console.log(help); return; }
  if (!['plan', 'report'].includes(action)) throw new Error(`未知命令：${action}`);
  const { values } = parseArgs({ args, options: { project: { type: 'string' } } });
  if (!values.project) throw new Error('请指定 --project');
  const path = resolve(values.project), root = dirname(path), doc = readJSON(path), items = validate(doc);
  const result = action === 'plan' ? plan(root, doc, items)
    : await report(root, path, doc, items, { exportImage, inspectImage });
  console.log(JSON.stringify(result));
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
