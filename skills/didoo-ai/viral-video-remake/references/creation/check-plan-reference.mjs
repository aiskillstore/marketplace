#!/usr/bin/env node
// check-plan-reference — name where a plan drops the reference span, aspect or measured shot coverage.
//
//   node check-plan-reference.mjs <plan.json> [--measure <path>] [--fidelity <path>]
//        [--json]
//
// Why it exists. A stage-1 plan for a 17-shot EzLife reference carried 8 passages and 9 picture
// windows, and only one of the reference's 16 measured cut points landed within ten frames of a
// window edge. Nothing at Exit named the gap, so it passed as a faithful structure. The measured
// numbers, the plan's picture spans and a recorded authorisation are all machine-readable.
//
// It checks, for the plan: total span against the reference probe within one second
// or one percent; aspect ratio against the measured picture ratio; and, unless `structure: change`
// is recorded, that every measured shot group (short shots merged as scaffold merges them) is
// covered. A picture covers each group its effective spans contain within the frame tolerance
// (`max(2, round(frameRate × 0.05))` frames): every `during` window, or the whole declaring segment
// when it has neither `during` nor `trigger` (spans of one component merge when their gap is within
// the frame tolerance). A picture timed only by `trigger` is noted and contributes no span. A
// `typography` entry on a window matching the group's span within that tolerance also carries it; a
// kept reference clip covers every group its span contains because its cuts live inside the
// material, not in windows. The same picture spans derive source coverage. Coverage is an input-span
// check: it does not prove a generated take cuts at the reference's internal boundaries. A recorded
// `structure: change` skips the measured-shot check; it still needs the user's quote, or it is a
// finding.
//
// It also derives, from each picture component's effective span and the measured shot groups, which
// reference shots it covers and whether a generated take carries a material image/clip input. That
// report is advice for the reader: a span covering a shot does not say whether the author intended
// to inherit or replace it, so it is not a plan field and not a failure.
//
// It does not check wording, content, whether a component is the right kind, camera or motion
// quality, whether the attached input is the right clip, `trigger`-timed pictures (word-bound
// timing is outside the measurement), user edits made after hand-over, whether an authorisation
// quote really authorises the change, or a reference shot-structure departure whose picture spans
// still cover every measured group. The quote is the stage-1 record; this gate only checks that
// one exists.
//
// Exit 0: no finding. Exit 1: a finding. Exit 2: usage, IO, or a malformed plan/measure/fidelity
// file. A missing default measure is not a failure: it is a reference-less plan, skip is printed,
// and the exit is 0.
//
// Reads: the plan JSON and, unless --measure says otherwise, <planDir>/evidence/ref-measure.json
// (`didoo.ref-measure@2`, written by measure-reference.mjs) and the optional
// <planDir>/evidence/fidelity.json (`didoo.fidelity@1`: { format, variants: { <plan file name>: { <dimension>:
// { state: "keep" | "change", quote?: user's words } } } }). Dimensions read here are `duration`,
// `aspect` and `structure`; other dimensions are allowed and ignored. No CLI, network or project.

import { existsSync, readFileSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { FRAME_RATES, isFrameRate } from './frame-rate-policy.mjs';

const DIMENSIONS = ['duration', 'aspect', 'structure'];

class UsageError extends Error {}

function parseAspect(value) {
  if (typeof value !== 'string') return null;
  const match = /^\s*(\d+(?:\.\d+)?)\s*[:/]\s*(\d+(?:\.\d+)?)\s*$/.exec(value);
  if (!match) return null;
  const a = Number(match[1]);
  const b = Number(match[2]);
  return a > 0 && b > 0 ? a / b : null;
}

function readJson(path, what) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    throw new UsageError(`${what} ${path}: ${error.message}`);
  }
}

function parseArgs(args) {
  const options = { json: false };
  const valueOptions = ['measure', 'fidelity'];
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === '--json') { options.json = true; continue; }
    if (arg.startsWith('--')) {
      const key = arg.split('=')[0].slice(2);
      if (!valueOptions.includes(key)) throw new UsageError(`unknown option ${arg.split('=')[0]}`);
      const value = arg.includes('=') ? arg.slice(arg.indexOf('=') + 1) : args[i += 1];
      if (value === undefined || value === '' || (!arg.includes('=') && value.startsWith('--'))) throw new UsageError(`--${key} needs a value`);
      options[key] = value;
      continue;
    }
    if (arg.startsWith('-')) throw new UsageError(`unknown option ${arg}`);
    if (options.plan !== undefined) throw new UsageError('one plan path only');
    options.plan = arg;
  }
  if (options.plan === undefined) throw new UsageError('a plan path is required');
  return options;
}

function checkLedger(ledger, planKey) {
  if (ledger.format !== 'didoo.fidelity@1') throw new UsageError('fidelity file must say format "didoo.fidelity@1"');
  if (ledger.variants !== undefined && (ledger.variants === null || typeof ledger.variants !== 'object' || Array.isArray(ledger.variants))) {
    throw new UsageError('fidelity file: variants must be an object keyed by plan file name');
  }
  const record = ledger.variants?.[planKey];
  if (record === undefined) return {};
  if (record === null || typeof record !== 'object' || Array.isArray(record)) throw new UsageError(`fidelity file: variants.${planKey} must be an object`);
  for (const [dimension, entry] of Object.entries(record)) {
    if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) throw new UsageError(`fidelity file: ${planKey}.${dimension} must be an object`);
    if (entry.state !== 'keep' && entry.state !== 'change') throw new UsageError(`fidelity file: ${planKey}.${dimension}.state must be "keep" or "change"`);
    if (entry.quote !== undefined && typeof entry.quote !== 'string') throw new UsageError(`fidelity file: ${planKey}.${dimension}.quote must be a string`);
  }
  return record;
}

// The same merge as scaffold: a picture window needs ceil(frameRate/2) frames, so shorter shots
// share a neighbour's window. Both sides derive these groups, otherwise the merged neighbour
// would be reported missing for losing its own edge.
function budgetGroups(shots, sourceFrames, endFrames, frameRate) {
  const groups = shots.map((shot, index) => ({
    first: shot.shot ?? index + 1,
    last: shot.shot ?? index + 1,
    shotStart: Math.round(shot.start / sourceFrames * endFrames),
    shotEnd: Math.round(shot.end / sourceFrames * endFrames),
  })).map((group) => ({ ...group, start: group.shotStart, end: group.shotEnd }));
  if (groups.length === 0) return groups;
  groups[0].start = 0;
  groups[groups.length - 1].end = endFrames;
  const minimum = Math.ceil(frameRate / 2);
  for (;;) {
    const index = groups.findIndex((group) => group.end - group.start < minimum);
    if (index < 0 || groups.length === 1) break;
    if (index > 0) {
      groups[index - 1].last = groups[index].last;
      groups[index - 1].end = groups[index].end;
      groups.splice(index, 1);
    } else {
      groups[1].first = groups[0].first;
      groups[1].start = groups[0].start;
      groups.splice(0, 1);
    }
  }
  return groups;
}

// A component's effective spans merge when it is on screen on both sides of a gap no wider than
// the frame tolerance: the picture then occupies the gap too. Wider gaps stay separate, so a
// picture at two distant moments does not cover the passage between them.
function mergeSpans(spans, tolerance) {
  const merged = [];
  for (const span of [...spans].sort((left, right) => left.a - right.a)) {
    const previous = merged[merged.length - 1];
    if (previous && span.a <= previous.b + tolerance) previous.b = Math.max(previous.b, span.b);
    else merged.push({ a: span.a, b: span.b });
  }
  return merged;
}

function spanCovers(span, start, end, tolerance) {
  return span.a <= start + tolerance && span.b >= end - tolerance;
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  const planPath = options.plan;
  const planDir = dirname(resolve(planPath));
  const plan = readJson(planPath, 'plan');
  if (plan === null || typeof plan !== 'object' || Array.isArray(plan) || !Array.isArray(plan.segments)) {
    throw new UsageError(`${planPath}: top level must be a Script with segments`);
  }
  const planKey = basename(planPath);

  const defaultMeasure = resolve(planDir, 'evidence/ref-measure.json');
  const measurePath = options.measure !== undefined ? resolve(options.measure) : defaultMeasure;
  if (!existsSync(measurePath)) {
    if (options.measure !== undefined) throw new UsageError(`measure file not found: ${options.measure}`);
    const reason = `no reference measure at ${measurePath} — a reference-less plan has nothing to hold`;
    if (options.json) console.log(JSON.stringify({ ok: true, skipped: true, reason, plan: planPath }, null, 2));
    else {
      console.log(`plan-reference — ${planPath}`);
      console.log(`  skip  ${reason}`);
    }
    return 0;
  }
  const measure = readJson(measurePath, 'measure');
  if (measure.format !== 'didoo.ref-measure@2' || !measure.video || !Array.isArray(measure.shots)) {
    throw new UsageError(`${measurePath}: not a didoo.ref-measure@2 file with video and shots; measure the reference again`);
  }
  const video = measure.video;
  if (!(video.frames > 0) || !(video.durationSeconds > 0) || !(video.width > 0) || !(video.height > 0)) {
    throw new UsageError(`${measurePath}: video frames, durationSeconds, width and height are required`);
  }
  if (!plan.timeline || !isFrameRate(plan.timeline.frameRate)
    || !plan.timeline.end || !Number.isFinite(plan.timeline.end.frames) || !(plan.timeline.end.frames > 0)) {
    throw new UsageError(`${planPath}: the plan needs timeline.frameRate (one of ${FRAME_RATES.join(', ')}) and timeline.end.frames`);
  }
  const frameRate = plan.timeline.frameRate;
  const endFrames = plan.timeline.end.frames;

  const fidelityPath = options.fidelity !== undefined ? resolve(options.fidelity) : resolve(planDir, 'evidence/fidelity.json');
  let ledger = {};
  if (options.fidelity !== undefined && !existsSync(fidelityPath)) throw new UsageError(`fidelity file not found: ${options.fidelity}`);
  if (existsSync(fidelityPath)) ledger = checkLedger(readJson(fidelityPath, 'fidelity'), planKey);

  const findings = [];
  const notes = [];
  const authorised = {};
  for (const dimension of DIMENSIONS) {
    const entry = ledger[dimension];
    const changed = entry?.state === 'change';
    authorised[dimension] = changed;
    if (changed && (typeof entry.quote !== 'string' || entry.quote.trim() === '')) {
      findings.push({
        code: 'authorisation-without-quote',
        message: `the plan's fidelity records a ${dimension} change without the user's words`,
        fix: `Put the user's exact words in the ${dimension}.quote, or set state to "keep"`,
      });
    }
  }

  // 1. Total span. The reference's own duration is the target unless the task named another span;
  // then the ledger's duration change (with the user's words) is what makes a different total valid.
  if (!authorised.duration) {
    const planSeconds = endFrames / frameRate;
    const tolerance = Math.max(1, video.durationSeconds * 0.01);
    if (Math.abs(planSeconds - video.durationSeconds) > tolerance) {
      findings.push({
        code: 'duration',
        message: `timeline.end is ${planSeconds.toFixed(2)}s; the measured reference is ${video.durationSeconds.toFixed(2)}s (tolerance ${tolerance.toFixed(2)}s or 1%)`,
        fix: 'Use the reference duration in timeline.end, or record the user-named duration as a duration change with their words in evidence/fidelity.json',
      });
    }
  }

  // 2. Aspect. Resolution is a task choice and not checked here.
  if (!authorised.aspect) {
    const planned = parseAspect(plan.meta?.aspect);
    if (planned === null) {
      findings.push({
        code: 'aspect',
        message: 'meta.aspect is missing or not a ratio',
        fix: 'Set meta.aspect to the measured picture ratio in ref-measure.json, or record an aspect change with the user quote',
      });
    } else {
      const reference = video.width / video.height;
      if (Math.abs(planned - reference) / reference > 0.005) {
        findings.push({
          code: 'aspect',
          message: `meta.aspect is ${plan.meta.aspect} (${planned.toFixed(4)}), but the measured reference is ${video.width}x${video.height} (${reference.toFixed(4)})`,
          fix: 'Set meta.aspect from the measured reference ratio, or record the task/user aspect as an aspect change with their words',
        });
      }
    }
  }

  // 3. Measured shots. Only picture slots count: music/sound, typography/overlay and word-trigger
  // timing are not shots. A placed clip carries its own cuts, so covering a span is enough for it.
  const segmentStart = new Map();
  const segmentEnd = new Map();
  for (const segment of Array.isArray(plan.segments) ? plan.segments : []) {
    if (segment && typeof segment.id === 'string' && Number.isFinite(segment.start?.frames)) {
      segmentStart.set(segment.id, segment.start.frames);
      if (Number.isFinite(segment.duration?.frames)) segmentEnd.set(segment.id, segment.start.frames + segment.duration.frames);
    }
  }
  const windowSpans = new Map();
  for (const window of Array.isArray(plan.windows) ? plan.windows : []) {
    if (!window || typeof window.id !== 'string') continue;
    if (!(window.from && window.to)) continue;
    if (!segmentStart.has(window.from.segment) || !segmentStart.has(window.to.segment)) continue;
    if (!Number.isFinite(window.from.start?.frames) || !Number.isFinite(window.to.start?.frames)) continue;
    const a = segmentStart.get(window.from.segment) + window.from.start.frames;
    const b = segmentStart.get(window.to.segment) + window.to.start.frames;
    if (b > a) windowSpans.set(window.id, { a, b });
  }
  const textWindows = new Map();
  for (const entry of Array.isArray(plan.typography) ? plan.typography : []) {
    for (const id of Array.isArray(entry?.during) ? entry.during : []) {
      const span = windowSpans.get(id);
      if (span) textWindows.set(id, span);
    }
  }
  const tolerance = Math.max(2, Math.round(frameRate * 0.05));
  for (const shot of measure.shots) {
    if (!Number.isFinite(shot.start) || !Number.isFinite(shot.end)) throw new UsageError(`${measurePath}: every shot needs start and end frames`);
  }
  const groups = budgetGroups(measure.shots, video.frames, endFrames, frameRate);
  const structure = {
    referenceShots: measure.shots.length,
    groups: 0,
    matched: 0,
    viaTypography: 0,
    viaKeptClip: 0,
    missing: 0,
    toleranceFrames: tolerance,
  };

  // One derivation feeds both checks. A picture's effective spans are each `during` window, or the
  // whole declaring passage when it has neither `during` nor `trigger`; trigger timing has no
  // measured position and is noted below. Do not reintroduce a whole-segment special case in the
  // structure loop: both loops read this list.
  const pictures = [];
  let triggerPictures = 0;
  for (const segment of Array.isArray(plan.segments) ? plan.segments : []) {
    const components = Array.isArray(segment?.components) ? segment.components : [];
    for (const component of components) {
      if (!component || typeof component !== 'object') continue;
      const kind = component.material?.kind;
      const isPlaceholder = Object.hasOwn(component, 'placeholder') && component.placeholder !== null && component.placeholder !== undefined;
      if (!(isPlaceholder || kind === 'image' || kind === 'clip')) continue;
      const during = Array.isArray(component.during) ? component.during : [];
      const trigger = Array.isArray(component.trigger) ? component.trigger : [];
      const spans = [];
      if (during.length > 0) {
        for (const id of during) {
          const span = windowSpans.get(id);
          if (span) spans.push(span);
        }
      } else if (trigger.length === 0) {
        const from = segmentStart.get(segment.id);
        const to = segmentEnd.get(segment.id);
        if (Number.isFinite(from) && Number.isFinite(to) && to > from) spans.push({ a: from, b: to });
      } else {
        triggerPictures += 1;
        continue;
      }
      if (spans.length === 0) continue;
      const merged = mergeSpans(spans, tolerance);
      const matched = groups.filter((group) => merged.some((span) => spanCovers(span, group.start, group.end, tolerance)));
      if (matched.length === 0) continue;
      pictures.push({
        kind: kind === 'clip' ? 'clip' : 'picture',
        component,
        placeholder: isPlaceholder ? component.placeholder : undefined,
        matched,
      });
    }
  }
  if (triggerPictures > 0) {
    notes.push(`${triggerPictures} picture slot(s) use trigger timing; word-bound timing is outside this window measurement`);
  }

  if (!authorised.structure) {
    const texts = [...textWindows.values()];
    structure.groups = groups.length;
    for (const group of groups) {
      const targetStart = group.start;
      const targetEnd = group.end;
      const label = group.first === group.last ? `shot ${group.first}` : `shots ${group.first}–${group.last}`;
      const direct = pictures.some((picture) => picture.kind === 'picture' && picture.matched.includes(group));
      if (direct) {
        structure.matched += 1;
        continue;
      }
      const viaText = texts.some((span) => Math.abs(span.a - targetStart) <= tolerance && Math.abs(span.b - targetEnd) <= tolerance);
      if (viaText) {
        structure.viaTypography += 1;
        structure.matched += 1;
        continue;
      }
      const viaClip = pictures.some((picture) => picture.kind === 'clip' && picture.matched.includes(group));
      if (viaClip) {
        structure.viaKeptClip += 1;
        structure.matched += 1;
        continue;
      }
      structure.missing += 1;
      findings.push({
        code: 'structure',
        message: `measured ${label} (target frames ${targetStart}–${targetEnd}, about ${(targetStart / frameRate).toFixed(2)}–${(targetEnd / frameRate).toFixed(2)}s; ${group.end - group.start} frame(s)) is not covered by any picture span, typography entry or kept clip`,
        fix: `Give the group a picture span covering it (a per-shot window, a spanning window, a no-timing picture filling its segment, or a kept clip), a typography entry on a window at that span, or record a structure change with the user quote`,
      });
    }
  }

  // 4. Source coverage is derived from the same picture spans. It is not a plan field: storing
  // shot numbers would only duplicate the spans, and a no-timing picture covers its whole segment
  // without a windows[] row to carry them. The report below is advice, not a finding: matching a
  // measured span does not prove the author meant to inherit it or that a clip is the right input.
  const sourceCoverage = {
    pictureComponents: 0,
    coveredShots: 0,
    generatedTakes: 0,
    withMaterialReference: 0,
    withoutMaterialReference: 0,
  };
  const generations = new Map();
  for (const generation of Array.isArray(plan.generation) ? plan.generation : []) {
    if (generation && typeof generation.id === 'string') generations.set(generation.id, generation);
  }
  const coveredShotNumbers = new Set();
  for (const picture of pictures) {
    sourceCoverage.pictureComponents += 1;
    for (const group of picture.matched) for (let shot = group.first; shot <= group.last; shot += 1) coveredShotNumbers.add(shot);
    if (picture.placeholder?.reason !== 'needs_performance') continue;
    sourceCoverage.generatedTakes += 1;
    const generation = generations.get(picture.component.id);
    const hasMaterial = Array.isArray(generation?.references) && generation.references.some((reference) => (
      reference?.material && (reference.material.kind === 'clip' || reference.material.kind === 'image')
    ));
    if (hasMaterial) {
      sourceCoverage.withMaterialReference += 1;
    } else {
      sourceCoverage.withoutMaterialReference += 1;
      notes.push(`take ${picture.component.id} covers measured shot(s) ${picture.matched.flatMap((group) => Array.from({ length: group.last - group.first + 1 }, (_, index) => group.first + index)).join(', ')} but carries no material image or clip in generation.references[]; check whether the reference is meant to be a model input — this is not a plan defect`);
    }
  }
  sourceCoverage.coveredShots = coveredShotNumbers.size;

  const result = {
    ok: findings.length === 0,
    skipped: false,
    plan: planPath,
    measure: measurePath,
    authorised,
    structure,
    sourceCoverage,
    findings,
    notes,
  };
  const exitCode = findings.length > 0 ? 1 : 0;

  if (options.json) {
    console.log(JSON.stringify(result, null, 2));
    return exitCode;
  }

  console.log(`plan-reference — ${planPath}`);
  for (const dimension of DIMENSIONS) {
    if (authorised[dimension]) {
      const quote = ledger[dimension]?.quote?.trim();
      console.log(`  ok    ${dimension}: change recorded${quote ? ` — user words: "${quote}"` : ' without a user quote'}`);
    }
  }
  if (!authorised.duration) {
    const planSeconds = endFrames / frameRate;
    const tolerance = Math.max(1, video.durationSeconds * 0.01);
    const holds = Math.abs(planSeconds - video.durationSeconds) <= tolerance;
    console.log(`  ${holds ? 'ok  ' : 'FAIL'}  duration: plan ${planSeconds.toFixed(2)}s vs measured ${video.durationSeconds.toFixed(2)}s (tolerance ${tolerance.toFixed(2)}s or 1%)`);
  }
  if (!authorised.aspect) {
    const planned = parseAspect(plan.meta?.aspect);
    if (planned !== null) {
      const reference = video.width / video.height;
      const holds = Math.abs(planned - reference) / reference <= 0.005;
      console.log(`  ${holds ? 'ok  ' : 'FAIL'}  aspect: ${plan.meta.aspect} vs measured ${video.width}x${video.height} (${reference.toFixed(4)})`);
    }
  }
  if (!authorised.structure) {
    console.log(`  ${structure.missing === 0 ? 'ok  ' : 'FAIL'}  structure: ${structure.referenceShots} measured shot(s) in ${structure.groups} budget group(s); ${structure.matched} covered (${structure.matched - structure.viaKeptClip - structure.viaTypography} by picture spans, ${structure.viaTypography} by typography, ${structure.viaKeptClip} by kept clips), ${structure.missing} missing; tolerance ±${structure.toleranceFrames} frame(s)`);
  }
  if (sourceCoverage.pictureComponents > 0) {
    console.log(`  info  source coverage: ${sourceCoverage.pictureComponents} picture component(s) match ${sourceCoverage.coveredShots} measured shot(s); ${sourceCoverage.generatedTakes} generated take(s), ${sourceCoverage.withMaterialReference} carry a material image or clip`);
  }
  for (const finding of findings) {
    console.log(`  FAIL  ${finding.message}`);
    console.log(`        fix: ${finding.fix}`);
  }
  for (const note of notes) console.log(`  note  ${note}`);
  console.log(`  ${findings.length === 0 ? 'ok' : 'blocked'}: ${findings.length} finding(s)`);
  return exitCode;
}

try {
  process.exitCode = main();
} catch (error) {
  if (error instanceof UsageError) {
    console.error(`check-plan-reference: ${error.message}`);
    console.error('usage: node check-plan-reference.mjs <plan.json> [--measure <path>] [--fidelity <path>] [--json]');
    process.exitCode = 2;
  } else {
    throw error;
  }
}
