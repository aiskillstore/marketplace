#!/usr/bin/env node
// check-plan-timing — advisory: report a speaking target that its own local estimate says may be tight.
//
//   node check-plan-timing.mjs <plan.json> [--segment <id>] [--json] [--strict]
//
// Why this exists. A plan's hook was revised from a 1.739 s line to a 3.478 s line, but its 3.0 s
// passage target and its 2.5 s spoken finish stayed. Stage 2 spent a paid build and delivered the line
// cut after "daily". The plan carries authored wording, a passage target and a take span; this gate
// names a likely squeeze before the next paid request.
//
// It checks: for each passage with speaking turns and a visible picture, the local
// estimate at normal and fast pace against the passage's duration, and the take span against that
// duration.
// A take span beyond the whole second that contains the passage means the window ends before the
// requested take; a take span is a request span, not a measurement of the delivered speech. A span
// rounded up to that second is not a finding. It does not judge performance quality, whether the
// direction is good, the exact model's pace, or whether a deliberate fast delivery is intended:
// `normal > duration` warns that only fast fits; `fast > duration` warns that no documented estimate
// fits. Both are estimates: the plan's total and per-segment times are user-level targets, and the
// renderer owns the actual performance; the local reuse record keeps only the returned unit's
// measured time. A warning never
// proves a delivered line will be cut, and this is not a final handover gate. Wordless and
// no-visible-picture passages are skipped; their time is not this speech budget. A speaking passage
// whose wording contains digits or a currency sign is skipped too: the local estimator assigns no
// pronunciation units to those characters, so this gate cannot prove its time fit; a skip is not an
// estimate that fits. A take request span beyond the passage target's whole second still warns,
// because it does not depend on the estimate.
//
// Exit 0: no error (warnings, including a fast estimate over the target, fail only with --strict).
// Exit 1: a warning under --strict, or an unusable duration value. Exit 2: usage/IO/dependency.
//
// Reads: the plan, `references/creation/plan-text.mjs` for the spoken wording, `languages.mjs` for the
// language table and rates, `estimate.mjs` for en/zh/ja/es and for the counted languages through its
// English syllable counter, and `references/creation/estimate-units.mjs` for ko/tr/uk. No network.
//
// A repeated `(language, pace, text)` reuses its estimate from a temporary cache. The cache is
// advisory only: a miss recomputes exactly as before, and a cache error never changes the verdict.

import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LANGUAGES } from './languages.mjs';
import { plainWording } from './plan-text.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const UNITS = join(HERE, 'estimate-units.mjs');
const ESTIMATE = join(HERE, 'estimate.mjs');
const COUNTED = new Set(['en', 'zh', 'ja', 'es']);
const ARGUMENT_LANGUAGES = new Set(['de', 'fr', 'pt', 'id', 'vi']);
const UNIT_LANGUAGES = new Set(['ko', 'tr', 'uk']);

function isKnownLanguage(language) {
  const code = language === 'zh-Hant' ? 'zh' : language;
  return COUNTED.has(code) || ARGUMENT_LANGUAGES.has(code) || UNIT_LANGUAGES.has(code);
}

const args = process.argv.slice(2);

function usage(message) {
  console.error(message);
  console.error('usage: node check-plan-timing.mjs <plan.json> [--segment <id>|--segment=<id>] [--json] [--strict]');
  process.exit(2);
}

let strict = false;
let json = false;
let planPath;
let segmentArg;
for (let index = 0; index < args.length; index += 1) {
  const arg = args[index];
  if (arg === '--strict') {
    strict = true;
  } else if (arg === '--json') {
    json = true;
  } else if (arg === '--segment') {
    const value = args[index + 1];
    if (value === undefined || value.startsWith('--')) usage(`${arg} needs a value`);
    segmentArg = value;
    index += 1;
  } else if (arg.startsWith('--segment=')) {
    const value = arg.slice('--segment='.length);
    if (value === '') usage('--segment needs a value');
    segmentArg = value;
  } else if (arg.startsWith('-')) {
    usage(`unknown option ${arg}`);
  } else if (planPath !== undefined) {
    usage('one plan path only');
  } else {
    planPath = arg;
  }
}

if (planPath === undefined) usage('a plan path is required');

let plan;
try {
  plan = JSON.parse(readFileSync(planPath, 'utf8'));
} catch (error) {
  usage(`${planPath}: ${error.message}`);
}

if (!plan || typeof plan !== 'object' || Array.isArray(plan) || !Array.isArray(plan.segments)) {
  usage(`${planPath}: top level must be a Script with segments`);
}

function secondsOf(span, frameRate) {
  if (span && Number.isFinite(span.frames) && Number.isFinite(frameRate) && frameRate > 0) {
    return span.frames / frameRate;
  }
  return span && Number.isFinite(span.seconds) ? span.seconds : undefined;
}

function countUnits(language, text, pace) {
  const rate = LANGUAGES[language].rates[pace];
  try {
    const output = execFileSync(process.execPath, [
      UNITS, '--language', language, '--text', text, '--rate', String(rate),
    ], { encoding: 'utf8' });
    const match = output.match(/([\d.]+)s\s*$/);
    if (!match) throw new Error(`estimate-units printed no seconds: ${output.trim()}`);
    return Number(match[1]);
  } catch (error) {
    const detail = error.stderr?.toString().trim() || error.message;
    throw new Error(`${language} estimate failed: ${detail}`);
  }
}

function estimate(language, text, pace) {
  let code = language;
  if (language === 'zh-Hant') code = 'zh';
  if (COUNTED.has(code)) {
    try {
      const output = execFileSync(process.execPath, [
        ESTIMATE, '--text', text, '--language', code, '--pace', pace, '--json',
      ], { encoding: 'utf8' });
      const parsed = JSON.parse(output);
      if (!Number.isFinite(parsed.seconds)) throw new Error('no seconds in estimate output');
      return parsed.seconds;
    } catch (error) {
      const detail = error.stderr?.toString().trim() || error.message;
      throw new Error(`${code} estimate failed: ${detail}`);
    }
  }
  if (ARGUMENT_LANGUAGES.has(code)) {
    try {
      const output = execFileSync(process.execPath, [
        ESTIMATE, '--text', text, '--language', 'en', '--rate',
        String(LANGUAGES[code].rates[pace]), '--json',
      ], { encoding: 'utf8' });
      const parsed = JSON.parse(output);
      if (!Number.isFinite(parsed.seconds)) throw new Error('no seconds in estimate output');
      return parsed.seconds;
    } catch (error) {
      const detail = error.stderr?.toString().trim() || error.message;
      throw new Error(`${code} estimate failed: ${detail}`);
    }
  }
  if (UNIT_LANGUAGES.has(code)) return countUnits(code, text, pace);
  throw new Error(`language "${language}" is not in the plan language table`);
}

const CACHE_FORMAT = 'didoo.plan-timing-cache@1';
const CACHE_LIMIT = 4096;
const CACHE_FILE = process.env.DIDOO_PLAN_TIMING_CACHE
  || join(tmpdir(), `didoo-plan-timing-${process.getuid?.() ?? 'user'}.json`);
const cache = new Map();
let estimatorVersion = null;
let cacheHits = 0;
let cacheMisses = 0;
let cacheChanged = false;
let cacheLoaded = false;

function loadCache() {
  if (cacheLoaded) return;
  cacheLoaded = true;
  try {
    estimatorVersion = execFileSync(process.execPath, [ESTIMATE, '--version'], { encoding: 'utf8' })
      .split(/\r?\n/u)[0]
      .trim();
    const saved = JSON.parse(readFileSync(CACHE_FILE, 'utf8'));
    if (saved?.format === CACHE_FORMAT && saved?.estimator === estimatorVersion
      && saved.values && typeof saved.values === 'object') {
      for (const [key, value] of Object.entries(saved.values)) {
        if (Number.isFinite(value)) cache.set(key, value);
      }
    }
  } catch {
    // The cache is an optimisation. Its absence or damage must not change the gate.
  }
  trimCache();
}

function trimCache() {
  while (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value);
}

function cacheKey(language, pace, text) {
  loadCache();
  return createHash('sha256')
    .update(JSON.stringify([estimatorVersion, language, pace, LANGUAGES[language]?.rates?.[pace], text]))
    .digest('hex');
}

function cachedEstimate(language, text, pace) {
  const key = cacheKey(language, pace, text);
  if (cache.has(key)) {
    cacheHits += 1;
    return cache.get(key);
  }
  cacheMisses += 1;
  const seconds = estimate(language, text, pace);
  cache.set(key, seconds);
  trimCache();
  cacheChanged = true;
  return seconds;
}

function saveCache() {
  if (!cacheChanged || !estimatorVersion) return;
  try {
    mkdirSync(dirname(CACHE_FILE), { recursive: true });
    const body = JSON.stringify({
      format: CACHE_FORMAT,
      estimator: estimatorVersion,
      values: Object.fromEntries(cache),
    });
    const temporary = `${CACHE_FILE}.${process.pid}.tmp`;
    writeFileSync(temporary, `${body}\n`);
    renameSync(temporary, CACHE_FILE);
  } catch {
    // See above: a failed write may cost time, never a verdict.
  }
}

function hasVisiblePicture(segment) {
  return (Array.isArray(segment.components) ? segment.components : []).some((component) => {
    if (component?.material && ['image', 'clip'].includes(component.material.kind)) return true;
    return Array.isArray(component?.placeholder?.frames) && component.placeholder.frames.length > 0;
  });
}

function generationIds(segment) {
  const ids = new Set();
  for (const component of Array.isArray(segment.components) ? segment.components : []) {
    if (component?.id) ids.add(component.id);
  }
  return ids;
}

function takeSpans(segment, generations, duration, fast) {
  const rows = [];
  const messages = [];
  for (const id of generationIds(segment)) {
    const generation = generations.get(id);
    if (!generation) continue;
    const span = Number(generation.duration);
    if (!Number.isFinite(span) || span <= 0) continue;
    rows.push({ id, span });
    if (fast !== undefined && span < Math.ceil(fast)) {
      messages.push(`take "${id}" span ${span}s is shorter than the fast estimate ${fast.toFixed(2)}s; the request may not cover a performance at that pace`);
    }
    if (span > Math.ceil(duration) + 1e-6) {
      messages.push(generation?.generateAudio === false
        ? `take "${id}" span ${span}s is much longer than the ${duration.toFixed(2)}s passage; confirm cost/action`
        : `take "${id}" request span ${span}s exceeds the ${duration.toFixed(2)}s passage target and its whole second; this is a request span, not the speech length.`);
    }
  }
  return { rows, messages };
}

const report = [];
const errors = [];
const warnings = [];

const frameRate = plan?.timeline?.frameRate;
const language = plan?.meta?.language;
const generations = new Map(
  (Array.isArray(plan.generation) ? plan.generation : [])
    .filter((entry) => entry && typeof entry.id === 'string')
    .map((entry) => [entry.id, entry]),
);

for (const segment of Array.isArray(plan.segments) ? plan.segments : []) {
  if (segmentArg !== undefined && segment?.id !== segmentArg) continue;
  const turns = (Array.isArray(segment?.turns) ? segment.turns : [])
    .map((turn) => plainWording(turn?.text))
    .filter(Boolean);
  if (turns.length === 0) {
    report.push({ segment: segment?.id, skipped: 'no speaking turns' });
    continue;
  }
  if (!hasVisiblePicture(segment)) {
    report.push({ segment: segment?.id, skipped: 'no visible picture (audio-only narration)' });
    continue;
  }
  if (typeof language !== 'string' || language === '') {
    usage(`${planPath}: the plan has no meta.language`);
  }
  if (!isKnownLanguage(language)) {
    usage(`language "${language}" is not in the plan language table`);
  }
  const duration = secondsOf(segment?.duration, frameRate);
  if (!Number.isFinite(duration) || duration <= 0) {
    errors.push(`${segment?.id}: segment duration is not a positive time`);
    continue;
  }
  const text = turns.join(' ');
  if (/[\p{N}\p{Sc}]/u.test(text)) {
    const spans = takeSpans(segment, generations, duration);
    const row = {
      segment: segment.id,
      duration,
      generation: spans.rows,
      warnings: spans.messages,
      skipped: 'wording contains digits or a currency sign the local estimator does not count; time fit is not proven',
    };
    warnings.push(...row.warnings.map((message) => `${segment.id}: ${message}`));
    report.push(row);
    continue;
  }
  let normal;
  let fast;
  try {
    normal = cachedEstimate(language, text, 'normal');
    fast = cachedEstimate(language, text, 'fast');
  } catch (error) {
    usage(error.message);
  }
  const row = {
    segment: segment.id,
    duration,
    normal,
    fast,
    generation: [],
    errors: [],
    warnings: [],
  };
  if (fast > duration + 1e-6) {
    row.warnings.push(`fast estimate ${fast.toFixed(2)}s exceeds the ${duration.toFixed(2)}s passage target; this is only an estimate. If the total or segment time is a hard requirement, shorten the wording, change the target, or choose a generation mode that can fit.`);
  } else if (normal > duration + 1e-6) {
    row.warnings.push(`normal estimate ${normal.toFixed(2)}s exceeds the ${duration.toFixed(2)}s passage target; only fast fits at the estimated pace. This is not proof of a delivered cut: if the segment time is a hard requirement, adjust wording or target.`);
  }

  const spans = takeSpans(segment, generations, duration, fast);
  row.generation.push(...spans.rows);
  row.warnings.push(...spans.messages);
  errors.push(...row.errors.map((message) => `${segment.id}: ${message}`));
  warnings.push(...row.warnings.map((message) => `${segment.id}: ${message}`));
  report.push(row);
}

if (segmentArg !== undefined && !report.some((row) => row.segment === segmentArg)) {
  usage(`no segment "${segmentArg}" in the plan`);
}

saveCache();

if (json) {
  console.log(JSON.stringify({
    format: 'didoo.plan-timing@1',
    plan: planPath,
    segment: segmentArg ?? null,
    segments: report,
    errors,
    warnings,
    cache: { hits: cacheHits, misses: cacheMisses },
  }, null, 2));
} else {
  console.log(`plan-timing — ${planPath}`);
  for (const row of report) {
    if (row.skipped) {
      console.log(`  skip  ${row.segment}: ${row.skipped}`);
      for (const message of row.warnings ?? []) console.log(`        warn  ${message}`);
      continue;
    }
    const state = row.errors.length ? 'error' : row.warnings.length ? 'warn ' : 'ok   ';
    console.log(`  ${state} ${row.segment}: ${row.duration.toFixed(2)}s; normal ${row.normal.toFixed(2)}s; fast ${row.fast.toFixed(2)}s`);
    for (const message of row.errors) console.log(`        error ${message}`);
    for (const message of row.warnings) console.log(`        warn  ${message}`);
  }
  if (!report.length) console.log('  ok    no speaking segments selected');
  console.log(`\n  ${errors.length} error(s), ${warnings.length} warning(s)${strict && warnings.length ? ' (strict: warnings fail)' : ''}`);
}

process.exit(errors.length > 0 || (strict && warnings.length > 0) ? 1 : 0);
