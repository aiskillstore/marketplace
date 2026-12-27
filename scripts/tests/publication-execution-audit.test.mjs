import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { posix } from 'node:path';
import { executionFiles, isAuditedExecution } from '../publication-prepush-recovery.mjs';

const root = new URL('../../', import.meta.url);
const read = path => readFileSync(new URL(path, root));
const blob = bytes => createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
const workflow = '.github/workflows/publish-approved-batch.yml';

// Deliberately loose: any quoted relative specifier after `from` or `import`, however the statement is
// laid out. A false match only makes the guard stricter.
const relativeSpecifiers = source => [...source.matchAll(/(?:\bfrom|\bimport)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g)].map(m => m[1]);

test('the specifier scan follows compact, indented, chained and multi-line forms', () => {
  const source = [
    `import{a}from"./a.mjs";import './b.mjs'`,
    `  export * from './c.mjs'`,
    `import {\n  d, // the receiver's own\n}from './d.mjs'`,
    `const e = await import( '../e.mjs' )`,
  ].join('\n');
  assert.deepEqual(relativeSpecifiers(source), ['./a.mjs', './b.mjs', './c.mjs', './d.mjs', '../e.mjs']);
});

test('the pinned execution list is the receiver workflow plus its complete import closure', () => {
  const seen = new Set(), queue = ['scripts/publish-approved-batch.mjs'];
  while (queue.length) {
    const file = queue.shift();
    if (seen.has(file)) continue;
    seen.add(file);
    const source = read(file).toString('utf8');
    // Code reached by a computed name or a new process would escape the fingerprint.
    assert.doesNotMatch(source, /\bimport\s*\((?!\s*['"])|\brequire\s*\(|\bcreateRequire\b|\bWorker\s*\(|\bfork\s*\(|\b(?:execFile|execFileSync|spawn|spawnSync)\s*\(\s*(?:process\.execPath|['"](?:node|bash|sh)['"])/,
      `${file} runs code the fingerprint cannot follow`);
    for (const specifier of relativeSpecifiers(source)) queue.push(posix.join(posix.dirname(file), specifier));
  }
  assert.deepEqual([...executionFiles].sort(), [workflow, ...seen].sort());
});

test('the current execution files have been audited for pre-push recovery', () => {
  const current = Object.fromEntries(executionFiles.map(file => [file, blob(read(file))]));
  assert.ok(isAuditedExecution(current), 'Publication execution files changed. Re-audit the path before the sole push, then append '
    + `this entry to scripts/publication-audited-executions.json:\n${JSON.stringify(current, null, 2)}`);
});
