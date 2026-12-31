#!/usr/bin/env node
// check-plan-transcript — name a transcript passage the plan no longer carries.
//
//   node check-plan-transcript.mjs <plan.json> [--transcript <path>]
//     [--fidelity <path>] [--strict] [--expect-wordless --reason <why>]
//
// Why this exists. A clone run read a nine-passage transcript, wrote eight turns, and handed over;
// the missing "Oh, my God." was found only by rereading a late frame. The transcript is a machine
// file and the plan's turn text is the other half, so a missing passage can be named before handover.
//
// It checks: every `didoo.transcript@1` passage's normalized wording appears in the plan's turn
// text, as many times as the transcript has it. It does not check role, timing,
// order, performance, whether a deliberate rewrite is intended, or whether the passage is audible;
// those are the plan's or reader's judgement. An intended speech change is declared once in the
// evidence/fidelity.json `speech` entry with the user's quote, not repeated as a gate flag.
// A transcript left under references/ outside the checked name is named, not silently ignored.
// `--expect-wordless` is an explicit author assertion for a plan that carries no
// turns; it never applies when a turn exists, and it prints the skip it is asserting.
//
// Exit 0 no warning, or warnings without --strict; 1 a warning under --strict; 2 usage/IO/format.
//
// Reads: the plan, the optional fidelity ledger (`--fidelity`, default <planDir>/evidence/fidelity.json)
// for a declared speech change, and, unless --expect-wordless, the transcript under the single
// `references/<ref>/transcript.json`, or `<planDir>/evidence/transcript.json` when the tree has none
// (or --transcript). No network, CLI, or project source.

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { countOccurrences, normalizeTranscriptText as normalize } from './transcript-match.mjs';

const args = process.argv.slice(2);

function usage(message) {
  console.error(message);
  console.error('usage: node check-plan-transcript.mjs <plan.json> [--transcript <path>|--transcript=<path>] [--fidelity <path>|--fidelity=<path>] [--strict] [--expect-wordless --reason <why>]');
  process.exit(2);
}

let strict = false;
let expectWordless = false;
let wordlessReason;
let planPath;
let transcriptArg;
let fidelityArg;
for (let index = 0; index < args.length; index += 1) {
  const arg = args[index];
  if (arg === '--strict') {
    strict = true;
  } else if (arg === '--expect-wordless') {
    expectWordless = true;
  } else if (arg === '--transcript' || arg === '--fidelity' || arg === '--reason') {
    const value = args[index + 1];
    if (value === undefined || value.startsWith('--')) usage(`${arg} needs a value`);
    if (arg === '--transcript') transcriptArg = value;
    else if (arg === '--fidelity') fidelityArg = value;
    else wordlessReason = value;
    index += 1;
  } else if (arg.startsWith('--transcript=')) {
    const value = arg.slice('--transcript='.length);
    if (value === '') usage('--transcript needs a value');
    transcriptArg = value;
  } else if (arg.startsWith('--fidelity=')) {
    const value = arg.slice('--fidelity='.length);
    if (value === '') usage('--fidelity needs a value');
    fidelityArg = value;
  } else if (arg.startsWith('--reason=')) {
    const value = arg.slice('--reason='.length);
    if (value === '') usage('--reason needs a value');
    wordlessReason = value;
  } else if (arg.startsWith('-')) {
    usage(`unknown option ${arg}`);
  } else if (planPath !== undefined) {
    usage('one plan path only');
  } else {
    planPath = arg;
  }
}

if (planPath === undefined) usage('a plan path is required');
if (expectWordless && (wordlessReason === undefined || wordlessReason.trim() === '')) {
  usage('--expect-wordless needs --reason <why>');
}
if (!expectWordless && wordlessReason !== undefined) usage('--reason is only used with --expect-wordless');

const planDir = dirname(resolve(planPath));
const fidelityPath = fidelityArg === undefined ? join(planDir, 'evidence/fidelity.json') : resolve(fidelityArg);
if (fidelityArg !== undefined && !existsSync(fidelityPath)) usage(`fidelity file not found: ${fidelityArg}`);
let fidelityLedger;
if (existsSync(fidelityPath)) {
  try {
    fidelityLedger = JSON.parse(readFileSync(fidelityPath, 'utf8'));
  } catch (error) {
    usage(`${fidelityPath}: ${error.message}`);
  }
  if (fidelityLedger?.format !== 'didoo.fidelity@1'
    || (fidelityLedger.variants !== undefined
      && (fidelityLedger.variants === null || typeof fidelityLedger.variants !== 'object' || Array.isArray(fidelityLedger.variants)))) {
    usage(`${fidelityPath}: expected didoo.fidelity@1 with a variants object`);
  }
}

let plan;
try {
  plan = JSON.parse(readFileSync(planPath, 'utf8'));
} catch (error) {
  usage(`${planPath}: ${error.message}`);
}

if (!plan || typeof plan !== 'object' || Array.isArray(plan) || !Array.isArray(plan.segments)) {
  usage(`${planPath}: top level must be a Script with segments`);
}
const planKey = basename(planPath);

if (expectWordless) {
  const turns = plan.segments
    .flatMap((segment) => (Array.isArray(segment.turns) ? segment.turns : []));
  if (turns.length > 0) {
    usage('--expect-wordless needs a plan with no turns');
  }
  console.log(`plan-transcript — ${planPath}`);
  console.log(`  skip  0 turns (wordless plan); reason: ${wordlessReason}; transcript passages not carried`);
  process.exit(0);
}

// The tree keeps a reference's transcript under references/<ref>/transcript.json; the older
// examples also wrote evidence/transcript.json. Prefer the direct evidence file, then accept exactly
// one reference transcript; multiple references are ambiguous, so say which one to pass.
function defaultTranscript() {
  const referencesDir = join(planDir, 'references');
  const found = [];
  const direct = join(referencesDir, 'transcript.json');
  if (existsSync(direct)) found.push(direct);
  try {
    for (const entry of readdirSync(referencesDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const candidate = join(referencesDir, entry.name, 'transcript.json');
      if (existsSync(candidate)) found.push(candidate);
    }
  } catch {
    // No references directory: the evidence fallback below may still have the transcript.
  }
  if (found.length === 1) return { path: found[0] };
  if (found.length > 1) return { multiple: found };
  const evidence = join(planDir, 'evidence', 'transcript.json');
  if (existsSync(evidence)) return { path: evidence };
  return {};
}

// A moved transcript must not turn a warning into a silent skip. Walk the reference tree for any
// transcript-shaped JSON outside the paths defaultTranscript() names, and name it for the caller.
function looseTranscripts() {
  const loose = [];
  const walk = (directory) => {
    let entries;
    try { entries = readdirSync(directory, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      const full = join(directory, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile() && /^transcript.*\.json$/iu.test(entry.name)) loose.push(full);
    }
  };
  walk(join(planDir, 'references'));
  return loose;
}

let transcriptPath;
if (transcriptArg !== undefined) {
  transcriptPath = resolve(transcriptArg);
} else {
  const found = defaultTranscript();
  if (found.multiple) {
    console.log(`plan-transcript — ${planPath}`);
    console.log('  skip  multiple reference transcripts; pass --transcript');
    for (const path of found.multiple) console.log(`        ${path}`);
    process.exit(0);
  }
  if (found.path === undefined) {
    const loose = looseTranscripts();
    if (loose.length > 0) {
      console.log(`plan-transcript — ${planPath}`);
      console.log('  error  transcript exists outside the checked path(s); pass --transcript <path>:');
      for (const path of loose) console.log(`        ${path}`);
      process.exit(2);
    }
  }
  transcriptPath = found.path ?? join(planDir, 'evidence', 'transcript.json');
}

let transcript;
try {
  transcript = JSON.parse(readFileSync(transcriptPath, 'utf8'));
} catch (error) {
  if (error.code === 'ENOENT') {
    console.log(`plan-transcript — ${planPath}`);
    console.log(`  skip  no transcript at ${transcriptPath}`);
    process.exit(0);
  }
  usage(`${transcriptPath}: ${error.message}`);
}

if (transcript?.format !== 'didoo.transcript@1') {
  usage(`${transcriptPath}: format is not didoo.transcript@1`);
}
if (!Array.isArray(transcript.passages)) usage(`${transcriptPath}: passages is not an array`);
for (const passage of transcript.passages) {
  if (typeof passage?.text !== 'string' || !Number.isFinite(passage.start_seconds)
      || !Number.isFinite(passage.end_seconds)) {
    usage(`${transcriptPath}: a passage needs text, start_seconds and end_seconds`);
  }
}

const warnings = [];
const declared = [];
console.log(`plan-transcript — ${planPath}`);
const speech = fidelityLedger?.variants?.[planKey]?.speech;
const declaredRewrite = speech?.state === 'change' && typeof speech.quote === 'string' && speech.quote.trim() !== '';
const turnText = plan.segments
  .flatMap((segment) => (Array.isArray(segment.turns) ? segment.turns : []))
  .map((turn) => turn?.text)
  .filter((text) => typeof text === 'string')
  .join(' ');
const spoken = normalize(turnText);

const byWording = new Map();
for (const passage of transcript.passages) {
  const key = normalize(passage.text);
  if (key === '') continue;
  if (!byWording.has(key)) byWording.set(key, []);
  byWording.get(key).push(passage);
}

let missing = 0;
for (const [key, passages] of byWording) {
  // A Latin/Russian word must not be satisfied by a longer word: "God" is not in "Godzilla".
  // CJK writes without spaces between words, so there the plain substring is the word match.
  const hasCjk = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(key);
  // Latin phrases are matched with a space on both sides; advancing by one lets adjacent
  // occurrences share that separator. CJK has no separator, so its occurrences must not overlap.
  const found = hasCjk
    ? countOccurrences(spoken, key)
    : countOccurrences(` ${spoken} `, ` ${key} `, 1);
  for (let index = found; index < passages.length; index += 1) {
    const passage = passages[index];
    (declaredRewrite ? declared : warnings).push(`missing transcript passage ${passage.start_seconds}–${passage.end_seconds} "${passage.text}" (found ${found} of ${passages.length} for this wording)`);
    missing += 1;
  }
}

if (transcript.passages.length === 0) {
  console.log('  ok    the transcript has no passages');
} else if (missing === 0) {
  console.log(`  ok    ${transcript.passages.length} transcript passage(s) present`);
} else {
  console.log(`  ${declaredRewrite ? 'declared rewrite' : 'warn '} ${missing} transcript passage(s) missing`);
}
if (declaredRewrite) console.log(`  reason: ${speech.quote}`);

for (const warning of warnings) console.log(`  warn  ${warning}`);
for (const line of declared) console.log(`  declared rewrite: ${line}`);
process.exit(strict && warnings.length > 0 ? 1 : 0);
