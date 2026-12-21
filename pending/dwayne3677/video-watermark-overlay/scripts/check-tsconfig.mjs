#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import strictest from '@tsconfig/strictest';

function readJsonFile(filePath) {
  if (!fs.existsSync(filePath)) {
    return null;
  }
  const raw = fs.readFileSync(filePath, 'utf-8');
  return JSON.parse(raw);
}

async function runCheck() {
  const cwd = process.cwd();
  const tsconfigPath = path.join(cwd, 'tsconfig.json');
  const tsconfig = readJsonFile(tsconfigPath) || { compilerOptions: {} };
  const compilerOptions = tsconfig.compilerOptions || {};

  const baseline = await strictest.resolveTsConfigMatrix(tsconfig);
  const recommendations = [];

  if (!compilerOptions.strict) {
    recommendations.push('Enable compilerOptions.strict for video-watermark-overlay type safety.');
  }
  if (!compilerOptions.skipLibCheck) {
    recommendations.push('Enable compilerOptions.skipLibCheck to reduce incremental typecheck latency.');
  }

  const report = {
    skill: 'video-watermark-overlay',
    tsconfigFound: fs.existsSync(tsconfigPath),
    strict: Boolean(compilerOptions.strict),
    moduleResolution: compilerOptions.moduleResolution || 'default',
    complianceRatio: baseline.complianceRatio,
    recommendations,
  };

  process.stdout.write(JSON.stringify(report, null, 2) + '\n');
}

runCheck().catch((err) => {
  process.stderr.write(`tsconfig check failed: ${err.message}\n`);
  process.exitCode = 1;
});
