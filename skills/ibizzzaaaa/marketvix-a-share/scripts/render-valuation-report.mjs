import { readFileSync, writeFileSync } from 'node:fs';

import { renderValuationReport } from './valuation-report.mjs';

const [input, output] = process.argv.slice(2);
if (!input || !output) {
  console.error('用法: node render-valuation-report.mjs response.json report.html');
  process.exit(2);
}

const response = JSON.parse(readFileSync(input, 'utf8').replace(/^\uFEFF/, ''));
const report = response.content ?? response;
writeFileSync(output, renderValuationReport(report), 'utf8');
