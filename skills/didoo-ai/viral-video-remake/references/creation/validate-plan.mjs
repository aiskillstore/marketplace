#!/usr/bin/env node
// validate-plan — check one stage-1 plan.json against the plan's rule checklist.
//
//   node validate-plan.mjs <plan.json> [--template] [--json]
//
// Deterministic, offline, dependency-free. It checks the rule checklist (its length is `CONTRACT_CHECKS`), the closed value sets and the
// notation and marker-placement rules, so a plan can be checked with one command instead of a
// hand-written script per run.
//
// Rules that cannot be decided from the file alone are reported as `skip` with the reason, never
// silently dropped: rule 15 is a consumer behaviour, and "z shares one scale" is a design property.
//
// Beyond the rule checklist, warnings describe a shape the rules accept but a reader should look at. One compares a
// take request with the window it fills. `generation[].duration` is
// a request, not the passage's length: a take may legally be shorter than its window and end into the
// backdrop, and a take with no `during`/`trigger` fills its declaring segment. Without the warning a
// 15s take in a 15.08s segment left the last 2 frames uncovered while every rule passed. It is a
// warning, not an error — a short take can be intentional, and a user may drag a passage longer than
// its request — so it reports the frames and leaves the response to the stage: stage 1 sizes the
// request to cover the passage, and stage 2 may re-time a visible speaking take to its native
// performance or record the tail. It does not
// judge `trigger`-timed takes, whose window length is only an estimate in stage 1.
//
// The reference envelope is a warning for the same reason: a `sourceTime` excerpt of 2–15s and a 15s
// total are what every model that takes video references accepts, but the plan is written
// before the model is chosen and the user can still change the excerpt. An excerpt outside it is
// legal — stage 2 adapts it to the chosen model's port and records the result — so this reports the
// envelope. Ordering is not an envelope case: the media operation refuses a range whose end is at or
// before its start, so that stays an error.
//
// Another asks whether anything is bound to a frame at all: the other half of the take pairing, since
// `take coverage` reads a take's request against its window and this reads the window against the
// passage. A plan that merges passages and leaves each take on its old, shorter window falls between
// every rule — one run shipped 4.03 s of backdrop in a 10.23 s film that way. Spoken wording is
// the content of a voice-only passage, so it needs no picture; in a passage that declares a picture,
// nothing but that picture and its cards covers the show. A passage with only a sound is not a gap
// either, because the sound is its content.
//
// A fourth reads full-frame clips against each other: two that share one span leave the lower one
// invisible unless the higher clip of the pair ramps opacity, so the cut the author meant is one
// stacked picture. It groups across the plan, because a window may be bound from another segment,
// and reads moving pictures only: a still or a clip may carry alpha the plan cannot state, and a
// shorter take over a picture below it is the tail `take coverage` already owns, so it asks rather
// than refuses.
//
// One error has no checklist rule behind it: a role-backed spoken passage that declares takes needs a voiced
// take. A take with audio on carries it; a passage with no take at all is narrated from that avatar.
// Every take over it silent leaves the film playing the passage silent. A turn with no `role` is
// narration (the turn rule): a visible take that actually says it carries its native sound; absent
// one, stage 2 speaks it with the execution config's speech model (voice is an execution parameter).
// Either way its silent takes are not a defect here; actual take audio is checked at build.
// A `sound` component used only for a music bed or effect is not a voice path; a supplied voice
// performance's own audio ownership is separate. A role with an empty `avatarId` cannot speak and
// is an error under rule 12. Stage 2's coverage guard finds the silence only after a
// Source exists, and a frame cannot show it, so the plan is the last cheap place to name it.
//
// Exit code: 0 all rules pass, 1 any error, 2 usage/IO problem.

import { readFileSync } from 'node:fs';

// The paragraph 2.2 language list lives in `./languages.mjs`: this rule and the page the agent
// reads use one table. The whitelist is read here too: `typography[].style.font` names a family,
// and a bad family, weight or italic would silently fall back in the film.
import { LANGUAGE_CODES } from './languages.mjs';
import { FONTS, GENERIC_FAMILIES } from './font-families.mjs';
// The typography, character and generation closed sets live in `./plan-closed-sets.mjs`: the page states them for
// lookup, and this file enforces them.
import { CLOSED } from './plan-closed-sets.mjs';
// The project frame rate is a delivery policy; the validator, reference gate and scaffold read its
// allowed set from one module so they cannot disagree about whether a plan is legal.
import { FRAME_RATES, isFrameRate } from './frame-rate-policy.mjs';
// The contract version lives in one module: the local assembler must refuse the same versions this
// validator refuses.
import { PLAN_CONTRACT_VERSION as CONTRACT_VERSION } from './plan-version.mjs';
// The plan's aspect grammar and resolution tiers live with the canvas derivation in plan-canvas.mjs;
// the local assembler reads that same module, so validation and output cannot disagree.
import { ASPECT_VALUE, RESOLUTION_SHORT_EDGE } from './plan-canvas.mjs';
// Where a marker may sit: the plan's wording is copied into a Script verbatim, so the compiler's
// lexical units decide. One reader answers both the marker inventory and its placement.
import { ANCHOR_NAME_SOURCE, anchorsIn, boundaryBreaks, maskEscapes, plainWording } from './plan-text.mjs';

const GEOMETRY = /^-?\d+(?:\.\d+)?%,\s*-?\d+(?:\.\d+)?%$/;
const PERCENT = /^-?\d+(?:\.\d+)?%$/;   // one canvas-relative axis, as `motion` states it
// `pos` is a point on the film, so both of its axes are shares of the picture. The grammar accepts a
// sign because the same reader also parses `motion`'s offsets.
const posNumbers = (pos) => String(pos).split(',').map((axis) => Number.parseFloat(axis));
const COLOR = /^#(?:[0-9A-Fa-f]{6}|[0-9A-Fa-f]{8})$/;   // plus "transparent", which the example uses
// The material kinds the plan fixes: a still, a clip, a sound.
const MATERIAL_KINDS = ['image', 'clip', 'audio'];
// The fields the plan used for material before `material` existed. A plan carrying one is a
// plan written against the old shape, and the field-preservation rule must not hide that.
const RETIRED_MATERIAL_FIELDS = ['refImage', 'refClip', 'refAudio', 'assetId'];

// One time value, the double-unit shape the plan asks for everywhere.
const timeShape = (value) => value !== null && typeof value === 'object'
  && Number.isInteger(value?.frames) && typeof value?.seconds === 'number' && Number.isFinite(value.seconds);

// The anchor grammar: a name is one the upstream selection grammar accepts, hyphen included.
const ANCHOR_NAME = new RegExp(`^${ANCHOR_NAME_SOURCE}$`);
// Window lengths in frames, read off the one span resolution below so a length and a span cannot
// disagree about the same window.
function windowFrameLengths(script, segments) {
  const lengths = new Map();
  for (const [id, span] of windowSpans(script, segments)) lengths.set(id, span.to - span.from);
  return lengths;
}

// The absolute frame span each named window covers. A window is stored against its endpoints'
// segments, so one resolution serves every rule that asks where an element appears: the take rules
// and the coverage rule must agree about what a window is, or they report the same frame twice.
function windowSpans(script, segments) {
  const segmentStart = new Map(segments.map((segment) => [segment?.id, Number(segment?.start?.frames) || 0]));
  const spans = new Map();
  for (const window of (Array.isArray(script?.windows) ? script.windows : [])) {
    const from = segmentStart.get(window?.from?.segment);
    const to = segmentStart.get(window?.to?.segment);
    const fromFrames = Number(window?.from?.start?.frames);
    const toFrames = Number(window?.to?.start?.frames);
    if (!Number.isFinite(from) || !Number.isFinite(to)) continue;
    if (!Number.isFinite(fromFrames) || !Number.isFinite(toFrames)) continue;
    const start = from + fromFrames;
    const end = to + toFrames;
    if (end > start) spans.set(window?.id, { from: start, to: end });
  }
  return spans;
}

// The spans one element occupies. A `during` list names windows; anything else — no binding at all,
// an empty `trigger`, or a `trigger` whose anchors only estimate a length — fills its declaring
// segment, which is the only answer this file can place without the words' alignment.
function spansOf(component, segment, windows) {
  const own = { from: segment?.start?.frames ?? 0, to: (segment?.start?.frames ?? 0) + (segment?.duration?.frames ?? 0) };
  if (Array.isArray(component?.during) && component.during.length > 0) {
    return [...new Set(component.during)].map((id) => windows.get(id)).filter(Boolean);
  }
  return [own];
}

function overlaps(spans, segment) {
  const from = segment?.start?.frames ?? 0;
  const to = from + (segment?.duration?.frames ?? 0);
  return spans.some((span) => span.from < to && span.to > from);
}

// A picture shot window is one that a component carrying a picture uses through `during`. A
// sound-only window and a typography/overlay window are not shots; `trigger` windows have only an
// estimated length, so they are outside the rule. The set is built from the existing component
// data instead of adding a plan field.
function pictureWindowIds(segments) {
  const ids = new Set();
  let triggerCount = 0;
  const components = segments.flatMap((segment) => (Array.isArray(segment?.components) ? segment.components : []));
  for (const component of components) {
    const picture = component?.placeholder !== undefined
      || component?.material?.kind === 'image'
      || component?.material?.kind === 'clip';
    if (!picture) continue;
    const during = Array.isArray(component?.during) ? component.during : [];
    for (const id of during) if (typeof id === 'string') ids.add(id);
    if (!during.length && Array.isArray(component?.trigger) && component.trigger.length > 0) triggerCount += 1;
  }
  return { ids, triggerCount };
}

// The rule count this validator implements — the length of the rule checklist.
const CONTRACT_CHECKS = 22;
// The model's request range and reference caps are not here: the task names the model, so no single
// range is the plan's, and the chosen model's ports apply before any paid request.

const args = process.argv.slice(2);
const asJson = args.includes('--json');
// `plan.example.json` teaches the shape with `<...>` placeholder wording, which is not plan notation.
// That one file is checked with --template so the other rules still guard it.
const templateWording = args.includes('--template');
let file;
for (const arg of args) {
  if (arg === '--json' || arg === '--template') continue;
  if (arg.startsWith('-')) {
    console.error(`unknown option ${arg}`);
    process.exit(2);
  }
  if (file !== undefined) {
    console.error('one plan path only');
    process.exit(2);
  }
  file = arg;
}
if (!file) {
  console.error('usage: node validate-plan.mjs <plan.json> [--template] [--json]');
  process.exit(2);
}

let raw;
try {
  raw = JSON.parse(readFileSync(file, 'utf8'));
} catch (e) {
  console.error(`cannot read ${file}: ${e.message}`);
  process.exit(2);
}

const results = [];
const ok = (rule, detail) => results.push({ rule, state: 'ok', detail });
const skip = (rule, detail) => results.push({ rule, state: 'skip', detail });
const warn = (rule, detail) => results.push({ rule, state: 'warn', detail });
const bad = (rule, detail) => results.push({ rule, state: 'fail', detail });

const script = raw;
const isScript = script !== null && typeof script === 'object' && !Array.isArray(script);
// The contract version lives inside each Script, so a top-level map of plans carries no version to
// compare. Refuse that shape here; otherwise the report reads as a Script missing required entries.
const looksLikePlanSet = isScript
  && !('meta' in script) && !('timeline' in script) && !('segments' in script)
  && Object.values(script).some((value) => value !== null && typeof value === 'object' && !Array.isArray(value)
    && ('meta' in value || 'timeline' in value || 'segments' in value));
if (!isScript) {
  bad('1 top-level', 'the plan must be a Script object');
} else if (looksLikePlanSet) {
  bad('1 top-level', 'top level is a set of plans; a plan file must hold one Script');
} else {
  try {
  // ── required top-level entries
  for (const key of ['meta', 'timeline', 'segments']) {
    if (!(key in script)) bad('1 top-level', `${key} is missing`);
  }
  // A malformed shape is reported once here, then the rules read only what is actually usable. Before
  // this, an object where an array belongs stopped the file with a stack trace: no rule line, and in
  // --json mode no report at all.
  const shapeProblems = [];
  const list = (value) => (Array.isArray(value) ? value : []);
  const listAt = (value, where) => {
    if (value === undefined) return [];
    if (Array.isArray(value)) return value;
    shapeProblems.push(`${where} must be an array`);
    return [];
  };
  const segments = listAt(script.segments, 'segments');
  const typography = listAt(script.typography, 'typography');

  // Where a typography entry paints with its own binding. Its `trigger`/`during` is one occurrence and
  // a component whose `styleId` points at it is another, so rule 8 and the coverage warning
  // must read this one answer. A named trigger runs from its anchor's segment to the segment that
  // closes it (a point anchor ends with its own segment); `trigger: []` is the film; `during` names
  // exact window spans.
  function typographyPaintSpans(script, segments, filmEnd) {
    const spans = [];
    const windows = windowSpans(script, segments);
    const openAt = new Map();
    const closeAt = new Map();
    segments.forEach((segment, i) => list(segment?.turns).forEach((turn) => {
      for (const anchor of anchorsIn(turn?.text)) {
        if (anchor.open) openAt.set(anchor.name, i);
        else closeAt.set(anchor.name, i);
      }
    }));
    const segmentSpan = (i) => {
      const segment = segments[i];
      const from = Number(segment?.start?.frames);
      const to = from + Number(segment?.duration?.frames);
      return Number.isFinite(from) && Number.isFinite(to) ? { from, to } : undefined;
    };
    for (const entry of list(script.typography)) {
      if (Array.isArray(entry?.during) && entry.during.length > 0) {
        for (const id of new Set(entry.during)) {
          const span = windows.get(id);
          if (span !== undefined) spans.push(span);
        }
        continue;
      }
      if (!Array.isArray(entry?.trigger)) continue;
      if (entry.trigger.length === 0) {
        if (Number.isFinite(filmEnd)) spans.push({ from: 0, to: filmEnd });
        continue;
      }
      for (const name of new Set(entry.trigger.map((value) => String(value)))) {
        const open = openAt.get(name);
        if (open === undefined) continue;
        const close = closeAt.get(name) ?? open;
        const from = segmentSpan(open)?.from;
        const to = segmentSpan(close)?.to;
        if (Number.isFinite(from) && Number.isFinite(to) && to > from) spans.push({ from, to });
      }
    }
    return spans;
  }
  const generation = listAt(script.generation, 'generation');
  const characters = listAt(script.character, 'character');
  if (script.windows !== undefined && !Array.isArray(script.windows)) shapeProblems.push(`${'windows'} must be an array`);
  // The rules read these as objects; a string or array here would otherwise be read as "no fields" and
  // pass.
  for (const key of ['meta', 'timeline', 'backdrop']) {
    if (script[key] !== undefined && (script[key] === null || typeof script[key] !== 'object' || Array.isArray(script[key]))) {
      shapeProblems.push(`${key} must be an object`);
    }
  }
  segments.forEach((segment, i) => {
    if (!segment || typeof segment !== 'object' || Array.isArray(segment)) {
      shapeProblems.push(`${`segments[${i}]`} must be an object`);
      return;
    }
    for (const key of ['components', 'turns']) {
      if (segment[key] !== undefined && !Array.isArray(segment[key])) shapeProblems.push(`${`segments[${i}].${key}`} must be an array`);
    }
  });
  generation.forEach((entry, i) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      shapeProblems.push(`${`generation[${i}]`} must be an object`);
      return;
    }
    if (entry.references !== undefined && !Array.isArray(entry.references)) shapeProblems.push(`${`generation[${i}].references`} must be an array`);
  });
  if (shapeProblems.length) shapeProblems.forEach((d) => bad('shape', d));
  // The backdrop rule: `backdrop` is optional, but when it is given its colour is required — that is the
  // colour a reserved passage shows through, and a half-written backdrop would render as nothing.
  if (script.backdrop !== undefined
    && (!script.backdrop || typeof script.backdrop !== 'object' || Array.isArray(script.backdrop)
      || typeof script.backdrop.background !== 'string' || script.backdrop.background.trim() === '')) {
    bad('1 top-level', `${'backdrop.background'} is missing — a backdrop without its colour draws nothing`);
  }
  // The plan carries spoken wording, not a displayed subtitle. A field from the retired caption
  // surface is refused rather than ignored: the field-preservation rule otherwise preserves unknown fields, and a user
  // could keep believing the plan still shows the words it used to.
  if (script.captionStyle !== undefined) {
    bad('1 top-level', `${'captionStyle'} is retired — the plan carries spoken wording, not a displayed subtitle; delete it`);
  }
  const anyWording = segments.some((segment) => list(segment?.turns).some((turn) => plainWording(turn?.text) !== ''));
  const timeline = script.timeline ?? {};
  const end = timeline.end;
  const fps = timeline.frameRate;

  // ── 2 total length: present, whole frames, and consistent with the seconds it states
  if (!isFrameRate(fps)) bad('2 end', `${'timeline.frameRate'} must be one of ${FRAME_RATES.join(', ')}`);
  else if (!end || typeof end !== 'object' || Array.isArray(end)) {
    bad('2 end', `${'timeline.end'} is missing — the total length is required`);
  } else {
    const problems = [];
    if (!Number.isInteger(end.frames) || end.frames <= 0) problems.push(`${'timeline.end.frames'} ${JSON.stringify(end.frames)} must be a positive integer`);
    if (typeof end.seconds !== 'number' || !Number.isFinite(end.seconds) || end.seconds <= 0) problems.push(`${'timeline.end.seconds'} ${JSON.stringify(end.seconds)} must be a positive number`);
    if (!problems.length) {
      const expect = end.seconds * fps;
      const diff = Math.abs(end.frames - expect);
      if (diff > 1) problems.push(`${'timeline.end'} frames ${end.frames} vs seconds ${end.seconds}×${fps} = ${expect.toFixed(1)} (${diff.toFixed(1)} frames apart)`);
    }
    if (problems.length) problems.forEach((d) => bad('2 end', d));
    else ok('2 end', `frames ${end.frames} = ${end.seconds}s × ${fps}fps`);
  }

  // ── 3 segment timing
  {
    const problems = [];
    let cursor = 0;
    let sum = 0;
    segments.forEach((s, i) => {
      const p = `segments[${i}]`;
      if (!s || typeof s !== 'object') { problems.push(`${p} is not an object`); return; }
      const st = s.start ?? {};
      const du = s.duration ?? {};
      // The segment rule: the passages are one contiguous tape, so this start is the previous end.
      if (st.frames < cursor - 1) problems.push(`${p}.start.frames ${st.frames} overlaps the previous segment ending ${cursor}`);
      else if (st.frames > cursor + 1) problems.push(`${p}.start.frames ${st.frames} leaves a gap after ${cursor} — segments tile [0, timeline.end]`);
      if (Number.isFinite(fps) && Math.abs(st.seconds - st.frames / fps) * fps > 1) {
        problems.push(`${p}.start.seconds ${st.seconds} ≠ ${st.frames}/${fps}`);
      }
      if (Number.isFinite(fps) && Math.abs(du.frames - du.seconds * fps) > 1) {
        problems.push(`${p}.duration.frames ${du.frames} ≠ ${du.seconds}×${fps}`);
      }
      if (!(du.frames > 0)) problems.push(`${p}.duration.frames must be positive`);
      cursor += du.frames || 0;
      sum += du.frames || 0;
    });
    if (Number.isFinite(end?.frames) && Math.abs(sum - end.frames) > 1) {
      problems.push(`Σ duration.frames ${sum} ≠ end.frames ${end.frames}`);
    }
    if (problems.length) problems.forEach((d) => bad('3 timeline', d));
    else ok('3 timeline', `${segments.length} segments, ${sum} frames, no gap or overlap`);
  }

  // ── 4 a material names one kind and one id
  {
    const problems = [];
    segments.forEach((s, i) => list(s?.components).forEach((c, j) => {
      const where = `segments[${i}].components[${j}]`;
      const kind = c?.material?.kind;
      // The plan names material by id, never by path: one `material` object is the one source a
      // component has, and its `kind` decides which rules apply to it.
      if (c?.material !== undefined) {
        if (!c.material || typeof c.material !== 'object' || Array.isArray(c.material)) {
          problems.push(`${`${where}.material`} must be {kind, id}`);
        } else {
          if (!MATERIAL_KINDS.includes(kind)) problems.push(`${`${where}.material.kind`} ${JSON.stringify(kind)} must be one of ${MATERIAL_KINDS.join(', ')}`);
          if (typeof c.material.id !== 'string' || c.material.id.trim() === '') problems.push(`${`${where}.material.id`} must be a non-empty string`);
          else if (c.material.id.includes('://')) problems.push(`${`${where}.material.id`} looks like a URL — write the material id, not the URL`);
        }
      }
      for (const key of RETIRED_MATERIAL_FIELDS) {
        if (c[key] !== undefined) problems.push(`${`${where}.${key}`} is not a field any more — write material`);
      }
      if (c?.type === 'sound' && c?.placeholder === undefined && c?.material === undefined) {
        problems.push(`${where} is a sound component without a material — it would place nothing`);
      }
      if (c?.level !== undefined && c?.type !== 'sound') problems.push(`${`${where}.level`} is only meaningful on a sound component`);
      const st = c?.sourceTime;
      if (st !== undefined && c?.material === undefined) problems.push(`${`${where}.sourceTime`} is given without a material`);
      if (kind === 'image' && st !== undefined) problems.push(`${`${where}.sourceTime`} is not for an image — a still has no timeline`);
      if (kind === 'clip' && st === undefined) problems.push(`${`${where}.sourceTime`} is missing although the material is a clip — the used range cannot be inferred`);
      if (st === undefined) return;
      if (!st || typeof st !== 'object' || Array.isArray(st)) {
        problems.push(`${`${where}.sourceTime`} must be {start, end, speed?, loop?}`);
        return;
      }
      if (!Number.isFinite(st.start) || !Number.isFinite(st.end)) {
        problems.push(`${`${where}.sourceTime`} needs numeric start and end, got ${JSON.stringify(st)}`);
        return;
      }
      if (!(st.end > st.start)) problems.push(`${`${where}.sourceTime`} [${st.start}, ${st.end}] does not increase`);
      if (st.speed !== undefined && !(Number.isFinite(st.speed) && st.speed > 0)) {
        problems.push(`${`${where}.sourceTime.speed`} ${JSON.stringify(st.speed)} must be a positive number`);
      }
      if (st.loop !== undefined && typeof st.loop !== 'boolean') {
        problems.push(`${`${where}.sourceTime.loop`} ${JSON.stringify(st.loop)} must be true or false`);
      }
      const audio = c?.type === 'sound' || kind === 'audio';
      if (audio && st.speed !== undefined) problems.push(`${`${where}.sourceTime.speed`} is only for a picture clip — a sound clip plays at its native speed`);
      if (audio && st.loop !== undefined) problems.push(`${`${where}.sourceTime.loop`} is only for a picture clip — a sound clip never loops`);
    }));
    // One id names one material. A frame or a track taken from a clip is a different material with
    // its own id, so the same id cannot be a still on one slot and a clip in a generation reference:
    // the renderer would draw one and the stage-2 fetch would take the other. Shape alone proves the
    // contradiction, so this needs no asset library. An id or kind another rule already refuses is
    // skipped here rather than reported twice.
    const seenMaterial = new Map();
    const noteMaterial = (material, where) => {
      if (!material || typeof material !== 'object' || Array.isArray(material)) return;
      const { kind, id } = material;
      if (!MATERIAL_KINDS.includes(kind)) return;
      if (typeof id !== 'string' || id.trim() === '' || id.includes('://')) return;
      const previous = seenMaterial.get(id);
      if (previous === undefined) { seenMaterial.set(id, { kind, where }); return; }
      if (previous.kind === kind) return;
      problems.push(`${where} gives ${JSON.stringify(id)} kind ${JSON.stringify(kind)}, but ${previous.where} gives it ${JSON.stringify(previous.kind)} — one id names one material, so a frame or a track taken from it needs its own id`);
    };
    segments.forEach((s, i) => list(s?.components).forEach((c, j) => {
      noteMaterial(c?.material, `segments[${i}].components[${j}].material`);
    }));
    generation.forEach((g, i) => list(g?.references).forEach((r, j) => {
      noteMaterial(r?.material, `generation[${i}].references[${j}].material`);
    }));

    if (problems.length) problems.forEach((d) => bad('4 material', d));
    else ok('4 material', 'every material names one kind and one id, and its range is increasing');
  }

  // ── 5 placeholder shape
  {
    const problems = [];
    // A still's reference is a component id, not a material id: the bytes and their id are
    // already resolved for that component, so a name that misses it cannot reach the image model.
    const imageComponents = new Set();
    segments.forEach((s) => list(s?.components).forEach((c) => {
      if (typeof c?.id === 'string' && c.id !== '' && c?.material?.kind === 'image') imageComponents.add(c.id);
    }));
    // A same-id generation request makes this slot a video take, not a generated still. If both kinds
    // of reference were allowed on one component, stage 2 would read the generation inputs and the
    // still inputs would never reach any model.
    const generatedIds = new Set(generation.map((g) => g?.id).filter(Boolean));
    segments.forEach((s, i) => list(s?.components).forEach((c, j) => {
      const where = `segments[${i}].components[${j}]`;
      if (!c?.placeholder) return;
      const frames = c.placeholder.frames;
      if (!Array.isArray(frames) || frames.length < 1) problems.push(`${`${where}.placeholder.frames`} needs ≥1 entry`);
      // `reason` is what stage 2 dispatches on: `needs_performance` decides whether a generation entry
      // is required, and whether this slot may carry a motion. Absent or misspelt, both answers go wrong
      // silently, so the string is required and non-empty.
      if (typeof c.placeholder.reason !== 'string' || c.placeholder.reason.trim() === '') {
        problems.push(`${`${where}.placeholder.reason`} must be a non-empty string — stage 2 dispatches on it`);
      }
      list(frames).forEach((f, k) => {
        if (!GEOMETRY.test(String(f?.pos))) problems.push(`${`${where}.placeholder.frames[${k}].pos`} ${JSON.stringify(f?.pos)} is not "x%,y%"`);
        if (!GEOMETRY.test(String(f?.size))) problems.push(`${`${where}.placeholder.frames[${k}].size`} ${JSON.stringify(f?.size)} is not "x%,y%"`);
      });
      // A placeholder says this slot has no picture yet, so no material may sit beside it: that
      // would be the picture the placeholder is waiting for.
      if (c.material !== undefined) problems.push(`${where} carries both placeholder and material`);
      // References belong only to a picture slot stage 2 fills with an image model. A performance
      // take takes its inputs from generation[].references, and a device slot is drawn by a project
      // component; accepting them here would leave a field no stage reads.
      const refs = c.placeholder.references;
      if (refs !== undefined) {
        const refWhere = `${where}.placeholder.references`;
        if (!Array.isArray(refs)) problems.push(`${refWhere} must be an array of component ids`);
        else {
          if (c.placeholder.reason === 'needs_performance' || c.placeholder.device !== undefined) {
            problems.push(`${refWhere} is only for a generated picture slot — a performance take uses generation[].references and a device slot draws its own component`);
          }
          if (generatedIds.has(c.id)) {
            problems.push(`${refWhere} also has a same-id generation entry — that makes this a video take; its inputs belong in generation[].references`);
          }
          refs.forEach((id, k) => {
            const atRef = `${refWhere}[${k}]`;
            if (typeof id !== 'string' || id.trim() === '') {
              problems.push(`${atRef} must be a non-empty component id`);
            } else if (id === c.id) {
              problems.push(`${atRef} names its own slot — a generated still cannot reference itself`);
            } else if (!imageComponents.has(id)) {
              problems.push(`${atRef} "${id}" names no component with an image material in this plan — a still's reference is a component id, not a material id`);
            }
          });
        }
      }
    }));
    if (problems.length) problems.forEach((d) => bad('5 placeholder', d));
    else ok('5 placeholder', 'every placeholder has frames and no material');
  }

  // ── 6 z everywhere
  {
    const problems = [];
    segments.forEach((s, i) => list(s?.components).forEach((c, j) => {
      if (!Number.isFinite(c?.z)) problems.push(`${`segments[${i}].components[${j}].z`} is missing or not a number`);
    }));
    typography.forEach((t, i) => {
      if (!Number.isFinite(t?.z)) problems.push(`${`typography[${i}].z`} is missing or not a number`);
    });
    if (problems.length) problems.forEach((d) => bad('6 z', d));
    else ok('6 z', 'every component and typography entry carries a stacking order');
    skip('6 z scale', 'that both share one scale is a design property, not decidable from the file');
  }

  // ── 7 anchor bindings: one name is one anchor, every binding names one, and closes pair with opens
  {
    const problems = [];
    const opens = new Map();
    const closes = [];
    segments.forEach((s, i) => list(s?.turns).forEach((t, j) => {
      for (const anchor of anchorsIn(t?.text)) {
        if (anchor.open) opens.set(anchor.name, (opens.get(anchor.name) ?? 0) + 1);
        else closes.push([anchor.name, i, j]);
      }
    }));
    for (const [name, count] of opens) {
      if (count > 1) problems.push(`anchor @${name} appears ${count} times — the plan requires the name to be unique`);
    }
    for (const [name, i, j] of closes) {
      if (!opens.has(name)) problems.push(`${`segments[${i}].turns[${j}].text`} closes "@/${name}" with no "@${name}" in this plan — stage 2 reports an unclosed Section`);
    }
    const bindings = [
      ...typography.map((t, i) => ({ owner: `typography[${i}]`, trigger: t?.trigger, during: t?.during, required: true, clip: false, sourceTime: undefined })),
      ...segments.flatMap((s, i) => list(s?.components).map((c, j) => ({ owner: `segments[${i}].components[${j}]`, trigger: c?.trigger, during: c?.during, required: false, clip: c?.material?.kind === 'clip', sourceTime: c?.sourceTime }))),
    ];
    const owners = new Map();
    const segmentById = new Map(segments.map((segment, i) => [segment?.id, { segment, i }]));
    const windowIds = new Set();
    const windowLengths = windowFrameLengths(script, segments);

    // ── windows: a named, shareable, cross-segment time range, stored relative to its segments
    if (script.windows !== undefined && !Array.isArray(script.windows)) {
      problems.push(`${'windows'} must be an array`);
    } else {
      const resolveEndpoint = (endpoint, where, role) => {
        if (!endpoint || typeof endpoint !== 'object' || Array.isArray(endpoint)) {
          problems.push(`${where} must be { segment, start }`);
          return null;
        }
        const found = segmentById.get(endpoint.segment);
        if (typeof endpoint.segment !== 'string' || found === undefined) {
          problems.push(`${`${where}.segment`} ${JSON.stringify(endpoint?.segment)} does not name a segment`);
          return null;
        }
        if (!timeShape(endpoint.start)) {
          problems.push(`${`${where}.start`} must be {frames: integer, seconds: number}`);
          return null;
        }
        const start = endpoint.start;
        if (!(start.frames >= 0)) problems.push(`${`${where}.start`} must not be negative`);
        const segmentFrames = found.segment?.duration?.frames;
        const lastSegment = found.i === segments.length - 1;
        if (Number.isFinite(segmentFrames) && start.frames > segmentFrames + 1) {
          problems.push(`${`${where}.start`} ${start.frames} runs past its segment's ${segmentFrames} frames`);
        }
        // Canonical boundary form: from uses the next segment's 0; to uses the previous segment's end.
        if (Number.isFinite(segmentFrames)) {
          if (role === 'from' && start.frames === segmentFrames && lastSegment) {
            problems.push(`${where} starts at the film end — no window can begin there`);
          } else if (role === 'from' && start.frames === segmentFrames && !lastSegment) {
            problems.push(`${where} starts at a segment boundary — use the next segment's start:0, not the previous segment's end`);
          } else if (role === 'to' && start.frames === 0 && found.i > 0) {
            problems.push(`${where} ends at a segment boundary — use the previous segment's end, not the next segment's start:0`);
          }
        }
        if (Number.isFinite(fps) && Math.abs(start.seconds * fps - start.frames) > 1) {
          problems.push(`${`${where}.start`} seconds ${start.seconds} does not match frames ${start.frames} (frames is the truth; keep seconds within one frame of it)`);
        }
        return (found.segment?.start?.frames ?? 0) + start.frames;
      };
      const reportWindowIds = new Set();
      list(script.windows).forEach((window, i) => {
        const where = `windows[${i}]`;
        if (typeof window?.id !== 'string' || !ANCHOR_NAME.test(window.id)) {
          problems.push(`${`${where}.id`} ${JSON.stringify(window?.id)} must match ${ANCHOR_NAME_SOURCE}`);
        } else if (windowIds.has(window.id) || reportWindowIds.has(window.id)) {
          problems.push(`${`${where}.id`} "${window.id}" is used twice`);
        }
        if (typeof window?.id === 'string') reportWindowIds.add(window.id);
        const fromAbs = resolveEndpoint(window?.from, `${where}.from`, 'from');
        const toAbs = resolveEndpoint(window?.to, `${where}.to`, 'to');
        if (fromAbs !== null && toAbs !== null) {
          if (!(fromAbs < toAbs)) problems.push(`${where} from ${fromAbs} frames is not before to ${toAbs} frames`);
          else if (typeof window?.id === 'string' && ANCHOR_NAME.test(window.id)) {
            windowIds.add(window.id);
          }
        }
      });
    }

    for (const binding of bindings) {
      const where = `${binding.owner}.trigger`;
      // A kept clip has a fixed source length: it needs one during window, never word anchors.
      if (binding.clip && binding.trigger !== undefined) {
        problems.push(`${where} uses a kept clip — a kept clip needs one \`during\` window, not \`trigger\``);
        continue;
      }
      if (binding.clip && binding.during === undefined) {
        problems.push(`${`${binding.owner}.during`} is required when the component keeps a clip — one window, whose length is the source range at its speed unless \`loop\` is on`);
        continue;
      }
      // A timed element is bound one way: word anchors (trigger) or named windows (during).
      if (binding.during !== undefined) {
        if (binding.trigger !== undefined) {
          problems.push(`${`${binding.owner}.during`} and \`trigger\` are both given — an element is timed by one or the other`);
          continue;
        }
        if (!Array.isArray(binding.during) || binding.during.length === 0) {
          problems.push(`${`${binding.owner}.during`} must be a non-empty array of window ids`);
          continue;
        }
        if (binding.during.some((id) => typeof id !== 'string')) {
          problems.push(`${`${binding.owner}.during`} must hold window ids (strings)`);
          continue;
        }
        const ids = [...new Set(binding.during)];
        if (binding.clip && ids.length > 1) {
          problems.push(`${`${binding.owner}.during`} names ${ids.length} windows although the component keeps a clip — a kept clip has one source range; use one component per appearance`);
        }
        for (const id of ids) {
          if (!windowIds.has(id)) {
            problems.push(`${`${binding.owner}.during`} "${id}" does not name a window in windows[]`);
            continue;
          }
          const st = binding.sourceTime;
          if (binding.clip && st && typeof st === 'object' && !Array.isArray(st)
            && Number.isFinite(st.start) && Number.isFinite(st.end) && Number.isFinite(fps)) {
            const speed = Number.isFinite(st.speed) && st.speed > 0 ? st.speed : 1;
            const sourceFrames = ((st.end - st.start) * fps) / speed;
            const windowFrames = windowLengths.get(id);
            // A loop makes the window length a choice: longer replays the range, shorter truncates it.
            // Without one the window is the source range at its speed, and nothing else.
            if (st.loop !== true && Number.isFinite(windowFrames) && Math.abs(windowFrames - sourceFrames) > 1) {
              problems.push(`${`${binding.owner}.during`} window "${id}" is ${windowFrames} frames but sourceTime is ${(sourceFrames / fps).toFixed(2)} s at ${speed}× — they must match unless \`loop\` is on`);
            }
          }
        }
        continue;
      }
      if (binding.trigger === undefined) {
        if (binding.required) problems.push(`${where} is missing — a timed element is bound by \`trigger\` (word anchors) or \`during\` (named windows); \`[]\` shows a typography entry for the whole film, so bind it rather than deleting the entry`);
        continue;
      }
      // One shape only: an array of anchor names. For a component, empty is the whole segment; for a
      // typography entry it is the whole film, which is a binding, not the absence of one.
      if (!Array.isArray(binding.trigger)) {
        const hint = typeof binding.trigger === 'string' || typeof binding.trigger === 'number'
          ? ` — write ${JSON.stringify([binding.trigger])}, not ${JSON.stringify(binding.trigger)}`
          : binding.required
            ? ' — write [] only when the card shows for the whole film'
            : ' — omit it (or write []) to show it for the whole segment';
        problems.push(`${where} must be an array of anchor names${hint}`);
        continue;
      }
      const names = [...new Set(binding.trigger.map((name) => String(name)))];
      if (names.length === 0) continue;   // [] means the whole piece; rule 7 accepts it for typography
      if (binding.clip && names.length > 1) {
        problems.push(`${where} names ${names.length} windows although the component keeps a clip — a kept clip has one source range; use one component per appearance`);
      }
      for (const name of names) {
        if (!opens.has(name)) {
          problems.push(`${where} "${name}" does not name an anchor the wording carries (found: ${[...opens.keys()].join(', ') || 'none'})`);
        }
        owners.set(name, [...(owners.get(name) ?? []), binding.owner]);
      }
    }
    for (const [name, list] of owners) {
      if (list.length > 1) warn('7 trigger', `"${name}" is bound by ${list.join(' and ')} — legal, confirm they appear together`);
    }
    if (problems.length) problems.forEach((d) => bad('7 trigger/during', d));
    else ok('7 trigger/during', `${bindings.length} element(s) bind carried anchors (${opens.size} anchor(s)) and ${windowIds.size} window(s)`);
  }

  // ── 8 every segment carries content: a component, spoken wording, or a typography card
  {
    // Spoken wording is content even where it has no picture: markers are removed and escapes kept
    // literal. A card is the third case: its own window is an occurrence, so a segment with no
    // component and no wording can still show one.
    const problems = [];
    const cardSpans = typographyPaintSpans(script, segments, Number(timeline?.end?.frames));
    segments.forEach((s, i) => {
      if ((s?.components?.length ?? 0) >= 1) return;
      const hasWording = list(s?.turns).some((turn) => plainWording(turn?.text) !== '');
      if (hasWording) return;
      const from = Number(s?.start?.frames);
      const to = from + Number(s?.duration?.frames);
      const hasCard = Number.isFinite(from) && Number.isFinite(to)
        && cardSpans.some((span) => span.from < to && span.to > from);
      if (!hasCard) problems.push(`${`segments[${i}]`} has no component, no spoken wording and no typography card — nothing would show there`);
    });
    if (problems.length) problems.forEach((d) => bad('8 content', d));
    else ok('8 content', 'every segment carries a component, spoken wording or a typography card');
  }

  // ── 9 desc wherever reserved or generated
  {
    const genIds = new Set(generation.map((g) => g?.id).filter(Boolean));
    const problems = [];
    segments.forEach((s, i) => list(s?.components).forEach((c, j) => {
      const reserved = Boolean(c?.placeholder) || genIds.has(c?.id);
      if (reserved && !String(c?.desc ?? '').trim()) {
        problems.push(`${`segments[${i}].components[${j}].desc`} is empty although it is reserved or generated`);
      }
    }));
    if (problems.length) problems.forEach((d) => bad('9 desc', d));
    else ok('9 desc', 'every reserved or generated component carries a desc');
  }

  // ── 10 role / character / reference integrity
  {
    const names = new Set();
    // A reference is a cast: the model is asked to put this role on screen or give it a voice, so the
    // rule needs the role itself, not only its name.
    const byName = new Map();
    const problems = [];
    const notes = [];
    characters.forEach((character, i) => {
      const where = `character[${i}]`;
      if (typeof character?.name !== 'string' || character.name.length === 0 || character.name.trim().length === 0) {
        problems.push(`${`${where}.name`} must be a non-empty string`);
      } else if (names.has(character.name)) {
        problems.push(`${`${where}.name`} "${character.name}" is used twice`);
      } else {
        names.add(character.name);
        byName.set(character.name, character);
      }
      // An empty `avatarId` is a role that neither appears nor speaks. The plan keeps only the role
      // definition; stage 2 resolves nothing for it, and rule 12 refuses any spoken turn assigned to
      // it. Inventing an id would be worse than the gap, so the shape check asks only for a string.
      if (typeof character?.avatarId !== 'string') {
        problems.push(`${`${where}.avatarId`} must be a string`);
      } else if (character.avatarId !== '' && character.avatarId.trim() !== character.avatarId) {
        // The empty string is the silent role; any other id goes to the backend by exact string.
        // Whitespace around an id would resolve to nothing, and an all-whitespace id would be treated
        // as voiced here but as silent by the stage-2 coverage guard.
        problems.push(`${`${where}.avatarId`} must be an avatar id or an empty string — not whitespace around one`);
      }
    });
    segments.forEach((segment, i) => list(segment?.turns).forEach((turn, j) => {
      if (turn?.role !== undefined && !names.has(turn.role)) {
        problems.push(`${`segments[${i}].turns[${j}].role`} "${turn.role}" is not a character name (have: ${[...names].join(', ') || 'none'})`);
      }
    }));
    generation.forEach((request, i) => {
      const references = request?.references;
      if (references !== undefined && !Array.isArray(references)) {
        problems.push(`${`generation[${i}].references`} must be an array`);
        return;
      }
      let clipCount = 0;
      let clipSeconds = 0;
      list(references).forEach((reference, k) => {
        const where = `generation[${i}].references[${k}]`;
        const hasMaterial = reference?.material !== undefined;
        const hasCharacter = reference?.character !== undefined;
        if ([hasMaterial, hasCharacter].filter(Boolean).length !== 1) {
          problems.push(`${where} must carry exactly one of material or character`);
          return;
        }
        if (hasMaterial) {
          const material = reference.material;
          const kind = material?.kind;
          if (!material || typeof material !== 'object' || Array.isArray(material)) {
            problems.push(`${`${where}.material`} must be {kind, id}`);
            return;
          }
          if (kind !== 'image' && kind !== 'clip') {
            problems.push(`${`${where}.material.kind`} ${JSON.stringify(kind)} must be image or clip — a sound is not a model input`);
          }
          if (typeof material.id !== 'string' || material.id.trim() === '') {
            problems.push(`${`${where}.material.id`} must be a non-empty string`);
          } else if (material.id.includes('://')) {
            problems.push(`${`${where}.material.id`} looks like a URL — write the material id, not the URL`);
          }
          if (kind === 'clip') {
            clipCount += 1;
            const range = reference.sourceTime;
            if (range === null || typeof range !== 'object' || Array.isArray(range)) {
              problems.push(`${`${where}.sourceTime`} is required with a clip material: {start, end} in seconds`);
            } else {
              const start = range.start;
              const end = range.end;
              if (typeof start !== 'number' || !Number.isFinite(start) || start < 0) {
                problems.push(`${`${where}.sourceTime.start`} must be a non-negative number of seconds`);
              }
              if (typeof end !== 'number' || !Number.isFinite(end)) {
                problems.push(`${`${where}.sourceTime.end`} must be a number of seconds`);
              }
              if (typeof start === 'number' && typeof end === 'number' && Number.isFinite(start) && Number.isFinite(end)) {
                const length = end - start;
                if (!(end > start)) {
                  problems.push(`${`${where}.sourceTime`} must end after it starts (${start}–${end})`);
                } else {
                  clipSeconds += length;
                  if (length < 2 || length > 15) {
                    notes.push(`${`${where}.sourceTime`} covers ${length}s, outside the 2–15s envelope — stage 2 adapts it to the chosen model's port and records the result`);
                  }
                }
              }
              for (const unsupported of ['speed', 'loop']) {
                if (range[unsupported] !== undefined) {
                  problems.push(`${`${where}.sourceTime.${unsupported}`} is not allowed on a reference excerpt`);
                }
              }
            }
          } else if (reference?.sourceTime !== undefined) {
            problems.push(`${`${where}.sourceTime`} is only valid with a clip material`);
          }
        }
        if (hasCharacter) {
          if (reference?.sourceTime !== undefined) problems.push(`${`${where}.sourceTime`} is only valid with a clip material`);
          if (typeof reference.character !== 'string') {
            problems.push(`${`${where}.character`} must be a character name string`);
          } else if (!names.has(reference.character)) {
            problems.push(`${`${where}.character`} "${reference.character}" is not a character name (have: ${[...names].join(', ') || 'none'})`);
          } else if (byName.get(reference.character).avatarId === '') {
            problems.push(`${`${where}.character`} "${reference.character}" has no avatar — that role neither appears nor speaks, so a take cannot reference it`);
          }
        }
      });
      if (clipSeconds > 15) {
        notes.push(`${`generation[${i}].references`} clip excerpts total ${clipSeconds}s, above the 15s envelope — stage 2 adapts them to the chosen model's port and records the result`);
      }
    });
    if (problems.length) problems.forEach((d) => bad('10 role/character', d));
    else ok('10 role/character', `${characters.length} character(s), every role/reference resolves`);
    notes.forEach((d) => warn('10 role/character', d));
  }

  // ── 11 no prompt: direction lives on the component's desc
  {
    const problems = [];
    generation.forEach((g, i) => { if ('prompt' in (g ?? {})) problems.push(`${`generation[${i}].prompt`} must not exist — direction lives in the component's desc`); });
    if (problems.length) problems.forEach((d) => bad('11 prompt', d));
    else ok('11 prompt', `no prompt in ${generation.length} request(s) — direction lives in the component's desc`);
  }

  // ── 12 speech: a turn that says something has a voice
  // An empty `avatarId` marks a role that neither appears nor speaks. With no display layer, its
  // words could not reach the film, so a non-empty turn under such a role is a defect. A roleless
  // turn is the Segment's own narration and is not subject to this rule.
  {
    const problems = [];
    segments.forEach((segment, i) => list(segment?.turns).forEach((turn, j) => {
      if (plainWording(turn?.text) === '' || turn?.role === undefined) return;
      const role = characters.find((entry) => entry?.name === turn.role);
      if (role?.avatarId === '') {
        problems.push(`${`segments[${i}].turns[${j}].role`} "${turn.role}" has no avatar — the role neither appears nor speaks, so its words cannot enter the film; drop the turn or use a voiced role or narration`);
      }
    }));
    if (problems.length) problems.forEach((d) => bad('12 speech', d));
    else ok('12 speech', 'every spoken role has a voice or no words');
  }

  // ── card fit and wording
  // A card's look and box are both plan data, so this check can only judge the wording as written. A turn marker inside a card is painted rather than read: mechanical from the file, and
  // silent until someone looks at the frame. Overflow is the user's composition choice (`overflow` and
  // `maxLines` are plan fields), not a capacity verdict this file can make without font metrics.
  if (templateWording) skip('card', 'the file is a shape template, whose `<...>` is placeholder wording');
  else {
    const warnings = [];
    // A shape template's remaining `<...>` is not wording a script can set, so it is left out of the
    // count instead of being measured as if a viewer would read it. Only a lower-case placeholder is
    // one: a real plan's wording carries no angle brackets, and a card paints whatever characters it
    // carries.
    const isShape = (text) => /<[a-z][^>]*>/u.test(String(text ?? ''));
    // The anchors the plan actually declares, so a card carrying one is notation rather than a
    // literal at sign; an undeclared `@handle` the wording means to paint is not this rule's business.
    const declared = new Set();
    segments.forEach((segment) => list(segment?.turns).forEach((turn) => {
      for (const anchor of anchorsIn(turn?.text ?? '')) declared.add(anchor.name);
    }));
    // What a card would paint as characters: the marks a turn reads as notation.
    const cardNotation = (text) => {
      const found = new Set();
      for (const match of text.matchAll(/(?<!\\)<[^>]*>/gu)) found.add(match[0]);
      for (const anchor of anchorsIn(text)) if (declared.has(anchor.name)) found.add(`@${anchor.name}`);
      return [...found];
    };
    // A typography entry's own window and a styleId component's window are independent occurrences.
    // When both draw the same card at the same geometry, the plan asks for it twice; stage 2 must
    // draw both (the plan is the content authority), but the plan stage is where the user can still
    // see and change that choice. Comparing declared lists, not anchor-resolved times, avoids
    // inventing equality across a trigger and a during that may resolve differently.
    //
    // `trigger: []` is the whole film, so it is coverage rather than one window and
    // every instance of the wording falls inside it. Reading it as an empty list compares it against
    // every component's window and misses them all, which is the one shape the user most needs named:
    // a stat card drawn over the whole film and again in two passages.
    const occurrenceKey = (entry) => {
      if (Array.isArray(entry?.during)) return `during:${entry.during.map(String).sort().join(',')}`;
      if (Array.isArray(entry?.trigger)) return `trigger:${entry.trigger.map(String).sort().join(',')}`;
      return undefined;
    };
    const wholeFilm = (entry) => Array.isArray(entry?.trigger) && entry.trigger.length === 0;
    const sharedOccurrences = new Map();
    segments.forEach((segment) => list(segment?.components).forEach((component) => {
      if (typeof component?.styleId !== 'string') return;
      const entryIndex = typography.findIndex((entry) => entry?.id === component.styleId);
      if (entryIndex < 0) return;
      const entry = typography[entryIndex];
      const sameWindow = occurrenceKey(component) !== undefined && occurrenceKey(component) === occurrenceKey(entry);
      if (!sameWindow && !wholeFilm(entry)) return;
      if ((component?.pos ?? entry?.pos) !== entry?.pos || (component?.size ?? entry?.size) !== entry?.size) return;
      const ids = sharedOccurrences.get(entryIndex) ?? [];
      ids.push(String(component.id));
      sharedOccurrences.set(entryIndex, ids);
    }));
    typography.forEach((t, i) => {
      const text = String(t?.text ?? '');
      if (isShape(text)) return;
      // A card is one plain text, so a turn mark in it changes the picture rather than the grouping.
      for (const mark of cardNotation(text)) {
        warnings.push(`${`typography[${i}].text`} carries ${JSON.stringify(mark)} — a card's text is drawn as written, so those characters are painted; turn notation does not apply to a card`);
      }
      const shared = sharedOccurrences.get(i);
      if (shared !== undefined) {
        warnings.push(`${`typography[${i}]`} and ${shared.map((id) => `component ${JSON.stringify(id)}`).join(', ')} both render this card in the same window and place — the plan asks for two occurrences, and stage 2 draws both; if one card was intended, change the plan in stage 1 (different window or place, or remove one occurrence)`);
      }
      if (t?.maxLines !== undefined && t?.overflow !== 'ellipsis') {
        const mode = t?.overflow ?? 'visible';
        warnings.push(`${`typography[${i}].maxLines`} is set with overflow ${JSON.stringify(mode)} — ${mode} has no line cap, so stage 2 omits max-lines; the plan author can use overflow "ellipsis" for a line cap or drop maxLines`);
      }
    });
    if (warnings.length) warnings.forEach((detail) => warn('card', detail));
    else ok('card', `${typography.length} typography entry(ies) carry no turn notation`);
  }

  // ── 13 generation duration
  {
    const problems = [];
    generation.forEach((g, i) => {
      const secs = Number(g?.duration);
      // The span may exceed the named model's per-request maximum: the plan is written before the
      // model is chosen, and stage 2 tiles the span at that maximum. Only a
      // non-positive, non-integer value is a plan the renderer cannot start from.
      if (!Number.isFinite(secs) || !Number.isInteger(secs) || secs < 1) {
        problems.push(`${`generation[${i}].duration`} ${JSON.stringify(g?.duration)} must be a positive whole number of seconds`);
      }
      if (typeof g?.duration !== 'string') problems.push(`${`generation[${i}].duration`} must be a string`);
      // The checklist's execution-configuration rule: the execution configuration is the task's, not the plan's. The backend stores the
      // design as an opaque string, so a provider or a model written here would never be checked before
      // it was paid for.
      for (const key of ['provider', 'kind', 'resolution', 'model']) {
        if (key in (g ?? {})) problems.push(`${`generation[${i}].${key}`} must not exist — execution parameters come from the task`);
      }
      if (g?.generateAudio !== undefined && typeof g.generateAudio !== 'boolean') problems.push(`${`generation[${i}].generateAudio`} must be true or false`);
    });
    if (problems.length) problems.forEach((d) => bad('13 generation', d));
    else ok('13 generation', `${generation.length} request(s), positive whole seconds, no execution parameters`);
  }

  // ── generation entries name a component of this plan, and a reserved performance has one
  {
    const problems = [];
    const componentIds = new Set();
    segments.forEach((s, i) => list(s?.components).forEach((c, j) => {
      const where = `segments[${i}].components[${j}].id`;
      if (!c?.id) problems.push(`${where} is missing`);
      else if (componentIds.has(c.id)) problems.push(`${where} "${c.id}" is used twice`);
      componentIds.add(c?.id);
    }));
    const generated = new Set();
    const seen = new Set();
    generation.forEach((g, i) => {
      const where = `generation[${i}].id`;
      if (!g?.id) { problems.push(`${where} is missing`); return; }
      if (seen.has(g.id)) problems.push(`${where} "${g.id}" is used twice`);
      seen.add(g.id);
      generated.add(g.id);
      if (!componentIds.has(g.id)) problems.push(`${where} "${g.id}" names no component of this plan`);
    });
    segments.forEach((s, i) => list(s?.components).forEach((c, j) => {
      if (c?.placeholder?.reason === 'needs_performance' && !generated.has(c.id)) {
        problems.push(`${`segments[${i}].components[${j}].placeholder.reason`} waits for performance, but no generation entry names "${c.id}" — add a same-id generation; with no presenter use references: [] or stop, and never invent an avatar`);
      }
    }));
    if (problems.length) problems.forEach((d) => bad('generation links', d));
    else ok('generation links', `${generation.length} request(s) name components of this plan`);
  }

  // ── take coverage (warning only — see the file header)
  {
    const windowLengths = windowFrameLengths(script, segments);
    const componentById = new Map();
    segments.forEach((s) => list(s?.components).forEach((c) => {
      if (typeof c?.id !== 'string' || c.id === '') return;
      if (!componentById.has(c.id)) componentById.set(c.id, { component: c, segment: s });
    }));
    const warnings = [];
    let checked = 0;
    let estimated = 0;
    generation.forEach((g, i) => {
      const found = componentById.get(g?.id);
      if (found === undefined) return;
      const { component, segment } = found;
      const secs = Number(g?.duration);
      // Rule 13 reports non-positive and non-integer spans; a span over the named model's per-request
      // maximum is legal (stage 2 tiles it), so it still gets compared with its window here.
      if (!Number.isInteger(secs) || secs < 1) return;
      if (!Number.isFinite(fps) || fps <= 0) return;
      // A trigger-timed take's window is interpolated from word counts; stage 1 only estimates it, so
      // comparing it here would report a gap the aligned plan may not have.
      if (Array.isArray(component?.trigger) && component.trigger.length > 0) {
        estimated += 1;
        return;
      }
      let windows;
      if (Array.isArray(component?.during) && component.during.length > 0) {
        windows = [...new Set(component.during)].map((id) => ({ id, frames: windowLengths.get(id) }));
      } else {
        windows = [{ id: undefined, frames: segment?.duration?.frames }];
      }
      windows = windows.filter((w) => Number.isFinite(w.frames) && w.frames > 0);
      if (!windows.length) return; // rule 7 or 3 has already reported the missing length
      const requestFrames = Math.round(secs * fps);
      const short = windows
        .filter((w) => requestFrames + 1 < w.frames)
        .map((w) => ({ ...w, gap: w.frames - requestFrames }));
      checked += 1;
      if (!short.length) return;
      const worst = short.reduce((a, b) => (b.gap > a.gap ? b : a));
      const windowText = worst.id === undefined
        ? `component ${JSON.stringify(component?.id)} binds no window, so the take fills its ${worst.frames}-frame segment`
        : `window "${worst.id}" (${worst.frames} frames)`;
      const emptyTrigger = Array.isArray(component?.trigger) && component.trigger.length === 0;
      const remedy = worst.id === undefined
        ? emptyTrigger
          ? 'Remove the empty `trigger` and give it a `during` window for the part it covers'
          : 'Bind the take to a `during` window for the part it covers'
        : short.length > 1
          ? 'Point the take at take-specific `during` windows for the parts they cover'
          : 'Point the take at a take-specific `during` window for the part it covers';
      const others = short.length > 1 ? ` (${short.length} windows are short)` : '';
      warnings.push(`${`generation[${i}].duration`} covers ${secs}s (${requestFrames} frames), but ${windowText} is longer than the span${others} — the last ${worst.gap} frames show what is behind the take. ${remedy}; stage 1 sizes the span to cover the passage, while stage 2 tiles only the span it is given, so a user-lengthened window keeps its tail and the delivery records those frames.`);
    });
    if (warnings.length) warnings.forEach((d) => warn('take coverage', d));
    else {
      const parts = [];
      if (checked) parts.push(`${checked} take request(s) cover their windows`);
      if (estimated) parts.push(`${estimated} trigger-timed take(s) not compared (their window length is estimated)`);
      ok('take coverage', generation.length === 0 ? 'no take requests' : parts.length ? parts.join('; ') : 'no comparable take requests');
    }
  }

  // ── coverage gaps: a frame nothing is bound to shows the backdrop
  // What paints: a picture or a card. A passage that carries spoken wording is a voice-only narration
  // passage: the voice is its content and the backdrop is intended, so it closes no image gap. A
  // passage that declares a picture must cover its own time with that picture or a card.
  // A `sound` paints nothing and never closes a gap; a `trigger` window is only estimated here, so a
  // card bound that way counts at segment resolution (its anchor's segment to its close) rather than
  // inventing a frame this file cannot place; and a gap under half a second is rounding, not design.
  // It warns because the plan lets a passage leave colour to the backdrop, and only the author
  // knows which empty stretch was meant.
  {
    const fps = Number(timeline?.frameRate);
    const filmEnd = Number(timeline?.end?.frames);
    if (!Number.isFinite(fps) || fps <= 0 || !Number.isFinite(filmEnd)) {
      // A film with no usable length has nothing to be measured against; rule 2 owns that fault.
      skip('coverage gaps', 'timeline.frameRate or timeline.end is not usable; rule 2 reports it');
    } else {
      const windows = windowSpans(script, segments);
      const paints = (component) => component?.type === 'media' || component?.type === 'overlay'
        || component?.placeholder !== undefined || component?.styleId !== undefined;
      const componentSpans = [];
      segments.forEach((segment) => list(segment?.components).forEach((component) => {
        if (paints(component)) componentSpans.push(...spansOf(component, segment, windows));
      }));
      // Every typography entry paints where its own binding says; rule 8 reads the same resolution.
      const typographySpans = typographyPaintSpans(script, segments, filmEnd);
      const minimum = Math.ceil(fps * 0.5);
      const warnings = [];
      let checked = 0;
      segments.forEach((segment, i) => {
        const from = Number(segment?.start?.frames);
        const to = from + Number(segment?.duration?.frames);
        if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from) return;
        const hasWording = list(segment?.turns).some((turn) => plainWording(turn?.text) !== '');
        // A picture counts here only where its own window overlaps this passage: a component may be
        // declared in one segment and bound to a window in another.
        const hasCard = typographySpans.some((span) => span.from < to && span.to > from);
        const hasPicture = componentSpans.some((span) => span.from < to && span.to > from) || hasCard;
        // A passage with no component, no wording and no card is rule 8's finding, not a gap.
        if (list(segment?.components).length === 0 && !hasWording && !hasCard) return;
        // Spoken wording is content by itself: the voice is its content and the backdrop is intended.
        if (hasWording && !hasPicture) return;
        // A passage with only a sound is not an empty passage (`plan-values.md`): the sound is its
        // content and the backdrop is the intended picture, so it reports no gap. A sound inside a
        // passage that also has a picture still closes nothing.
        const hasSound = list(segment?.components).some((component) => component?.type === 'sound'
          && spansOf(component, segment, windows).some((span) => span.from < to && span.to > from));
        if (!hasPicture && !hasWording && hasSound) return;
        checked += 1;
        const covered = [];
        const clip = (span) => {
          if (span.from < to && span.to > from) covered.push([Math.max(span.from, from), Math.min(span.to, to)]);
        };
        componentSpans.forEach(clip);
        typographySpans.forEach(clip);
        covered.sort((left, right) => left[0] - right[0]);
        const gaps = [];
        let cursor = from;
        for (const [start, end] of covered) {
          if (start > cursor) gaps.push([cursor, Math.min(start, to)]);
          cursor = Math.max(cursor, end);
        }
        if (cursor < to) gaps.push([cursor, to]);
        const visible = gaps.filter(([start, end]) => end - start >= minimum);
        if (visible.length === 0) return;
        const text = visible
          .map(([start, end]) => `${start}–${end} (${((end - start) / fps).toFixed(2)}s)`)
          .join(', ');
        warnings.push(`${`segments[${i}]`} has nothing bound at ${text} — the film shows the backdrop there; in stage 1 bind a window over that stretch, shorten the passage, or keep the gap deliberately, and in stage 2 keep the plan's time and record the tail`);
      });
      if (warnings.length) warnings.forEach((detail) => warn('coverage gaps', detail));
      else ok('coverage gaps', checked === 0 ? 'no passage to cover' : `${checked} passage(s) bound end to end`);
    }
  }

  // ── stacked clips: full-frame moving pictures that share one span
  // Two clips may share a span only when the higher one is a transition over the lower; a pair with
  // the same span and no opacity ramp on its higher clip leaves the lower one invisible until the
  // upper's range ends. A top flash over four opaque clips does not hide the four. That is how four
  // clips meant as four cuts became one stack in a 16.4 s film while every rule passed. The group
  // is per plan, because a component may be declared in one segment and bound to a window in
  // another; spans are compared exactly, because a window is an integer frame interval. It reads
  // moving pictures only: a still may carry alpha, and a shorter take over a picture below it is the
  // tail `take coverage` already owns. It cannot see alpha inside a clip, so a pair that blends
  // through it warns like any other; the plan lets components overlap by design (`z`), and only
  // the author knows whether the pair is a blend.
  {
    const fps = Number(timeline?.frameRate);
    const windows = windowSpans(script, segments);
    // A clip carries `pos`/`size`, never `frames`; a multi-panel device is a placeholder, and a
    // placeholder carries no material, so a clip cannot be one.
    const fullFrame = (component) => {
      const [x, y] = posNumbers(component?.pos ?? '');
      const [w, h] = posNumbers(component?.size ?? '');
      return x === 0 && y === 0 && w === 100 && h === 100;
    };
    // Each overlay needs its own opacity ramp: the higher clip of a pair is the one that must fade,
    // because a lower ramp sits under an opaque top and is never seen. A slide or a scale is a move
    // this file cannot read, so it still warns.
    const blends = (component) => {
      const motion = component?.motion;
      if (motion === undefined || motion === null || typeof motion !== 'object') return false;
      return (motion.from?.opacity ?? 1) !== (motion.to?.opacity ?? 1);
    };
    const groups = new Map();
    segments.forEach((segment) => list(segment?.components).forEach((component) => {
      if (component?.type !== 'media' || component?.material?.kind !== 'clip') return;
      if (!fullFrame(component) || !Number.isInteger(component.z)) return;
      spansOf(component, segment, windows).forEach((span) => {
        const key = `${span.from}:${span.to}`;
        if (!groups.has(key)) groups.set(key, { span, members: [] });
        groups.get(key).members.push({ id: component.id, z: component.z, blend: blends(component) });
      });
    }));
    const warnings = [];
    for (const { span, members } of groups.values()) {
      if (members.length < 2) continue;
      // Sort low to high and read each pair: the higher clip must fade. A top flash over four opaque
      // clips therefore still reports the four; a chain where every overlay fades is a blend.
      const ordered = [...members].sort((left, right) => left.z - right.z);
      let stackTop = -1;
      for (let i = ordered.length - 1; i > 0; i -= 1) {
        if (ordered[i].z === ordered[i - 1].z || !ordered[i].blend) { stackTop = i; break; }
      }
      if (stackTop < 0) continue;
      // The stack is the higher clip of the broken pair and everything under it; a valid transition
      // above that pair is not one of the clips the author meant as separate cuts.
      const stacked = ordered.slice(0, stackTop + 1);
      const ids = stacked.map((member) => member.id).join(', ');
      const seconds = Number.isFinite(fps) && fps > 0 ? ` (${((span.to - span.from) / fps).toFixed(2)}s)` : '';
      warnings.push(`${'windows'} has ${stacked.length} full-frame clips on ${span.from}–${span.to}${seconds}: ${ids} — only the top one paints until its range ends; give each its own window, or declare the transition with \`motion\` opacity`);
    }
    if (warnings.length) warnings.forEach((detail) => warn('stacked clips', detail));
    else ok('stacked clips', 'no two full-frame clips share one span');
  }

  // ── take audio: a role-backed spoken passage that declares takes needs one of them to carry the voice
  // A roleless turn is narration (the turn rule): a visible take that actually says it carries its
  // native sound; absent one, stage 2 speaks it with the execution config's speech model. Either way
  // its silent takes are not a defect here. A role-backed passage whose every take has `generateAudio: false` has no
  // voice, so the film plays silent although its plan states words. Stage 2's coverage guard reports
  // that only after a Source exists; at the plan stage the fix is one field. A take with no character
  // reference can still speak — its prompt carries the passage's dialogue (a TextVideo performance) —
  // so the audio flag is the signal this file can read, not the cast. A `sound` component that
  // supplies only music or effects never decides this check; supplied voice ownership is separate.
  {
    const problems = [];
    const componentById = new Map();
    segments.forEach((s) => list(s?.components).forEach((c) => {
      if (typeof c?.id !== 'string' || c.id === '' || componentById.has(c.id)) return;
      componentById.set(c.id, { component: c, segment: s });
    }));
    // A take declared in one passage can cover another through a `during` window; resolve the spans
    // once so a spanning take counts for every passage it covers.
    const windows = windowSpans(script, segments);
    let checked = 0;
    segments.forEach((s, i) => {
      const speakers = [];
      list(s?.turns).forEach((turn) => {
        if (plainWording(turn?.text) === '') return;
        if (turn?.role === undefined) return; // narration: native take or speech model speaks it
        const role = characters.find((entry) => entry?.name === turn.role);
        if (role !== undefined) speakers.push(role.name);
      });
      if (speakers.length === 0) return;
      const takes = list(s?.components).filter((c) => c?.placeholder?.reason === 'needs_performance');
      if (takes.length === 0) return;
      checked += 1;
      const voiced = generation.some((request) => {
        if (request?.generateAudio === false) return false;
        const found = componentById.get(request?.id);
        return found !== undefined && overlaps(spansOf(found.component, found.segment, windows), s);
      });
      if (voiced) return;
      problems.push(`${`segments[${i}]`} carries wording ${[...new Set(speakers)].join(', ')} speaks, but every take over it has \`generateAudio: false\` — the film plays that passage silent; give one take the audio, or drop the takes so narration fills it`);
    });
    if (problems.length) problems.forEach((d) => bad('take audio', d));
    else if (checked === 0) ok('take audio', 'no role-backed spoken passage with takes');
    else ok('take audio', `${checked} role-backed spoken passage(s) with takes are voiced`);
  }

  // ── 15 units
  {
    const problems = [];
    // Stacking is an integer position, not a fraction: a component's `z` and a typography entry's
    // `z` are both positions on the one scale; the plan keeps it non-negative.
    const stacking = (value, where) => {
      if (value === undefined) return;
      if (!Number.isInteger(value) || value < 0) problems.push(`${where} ${JSON.stringify(value)} must be a non-negative integer`);
    };
    segments.forEach((s, i) => list(s?.components).forEach((c, j) => stacking(c?.z, `segments[${i}].components[${j}].z`)));
    typography.forEach((t, i) => stacking(t?.z, `typography[${i}].z`));

    segments.forEach((s, i) => list(s?.components).forEach((c, j) => {
      if (c?.pos !== undefined && !GEOMETRY.test(String(c.pos))) problems.push(`${`segments[${i}].components[${j}].pos`} ${JSON.stringify(c.pos)} is not "x%,y%"`);
      if (c?.size !== undefined && !GEOMETRY.test(String(c.size))) problems.push(`${`segments[${i}].components[${j}].size`} ${JSON.stringify(c.size)} is not "x%,y%"`);
    }));
    typography.forEach((t, i) => {
      const where = (field) => `typography[${i}].${field}`;
      if (t?.pos !== undefined && !GEOMETRY.test(String(t.pos))) problems.push(`${where('pos')} ${JSON.stringify(t.pos)} is not "x%,y%"`);
      if (t?.size !== undefined && !GEOMETRY.test(String(t.size))) problems.push(`${where('size')} ${JSON.stringify(t.size)} is not "x%,y%"`);
      // Old keys are refused rather than tolerated: the field-preservation rule would leave a
      // card with no look at all instead of reporting why.
      for (const retired of ['template', 'scale']) {
        if (t?.[retired] !== undefined) problems.push(`${where(retired)} is no longer a plan field; a card's look lives in style`);
      }
    });
    // A malformed colour reaches the renderer twice: as the film's clearColor and as a card's fill.
    if (script.backdrop?.background !== undefined && !COLOR.test(String(script.backdrop.background))) {
      problems.push(`${'backdrop.background'} ${JSON.stringify(script.backdrop.background)} is not #RRGGBB or #RRGGBBAA`);
    }
    const RESOLUTION = Object.keys(RESOLUTION_SHORT_EDGE);
    if (script.meta?.resolution !== undefined && !RESOLUTION.includes(script.meta.resolution)) {
      problems.push(`${'meta.resolution'} ${JSON.stringify(script.meta.resolution)} ∉ {${RESOLUTION.join(',')}}`);
    }
    if (script.meta?.aspect !== undefined) {
      // The aspect grammar is stated here once for the units check.
      const ratio = ASPECT_VALUE.exec(String(script.meta.aspect));
      if (!ratio || !(Number(ratio[1]) > 0) || !(Number(ratio[2]) > 0)) {
        problems.push(`${'meta.aspect'} ${JSON.stringify(script.meta.aspect)} is not a ratio like "9:16" or "9/16"`);
      }
    }
    if (problems.length) problems.forEach((d) => bad('15 units', d));
    else ok('15 units', 'colors, geometry, stacking order, resolution and font sizes use the plan units');
  }

  skip('15 tolerance', 'unknown type tolerance is consumer behaviour, not a property of this file');

  // ── notation: turns carry no angle brackets, names follow the grammar, a literal at sign is
  //    escaped, and no painted wording carries a JSON escape
  if (templateWording) skip('notation', 'the file is a shape template, whose `<...>` is placeholder wording');
  else {
    const problems = [];
    let checked = 0;
    segments.forEach((s, i) => list(s?.turns).forEach((t, j) => {
      const text = String(t?.text ?? '');
      checked++;
      const folded = maskEscapes(text);
      if (folded.includes('||')) {
        problems.push(`${`segments[${i}].turns[${j}].text`} carries "||" — the cue-break notation belonged to the retired subtitle layer; remove it from the spoken wording`);
      }
      if (/\{![^{}]*\}/u.test(folded)) {
        problems.push(`${`segments[${i}].turns[${j}].text`} carries an emphasis marker — it styled the retired subtitle layer; remove it from the spoken wording`);
      }
      for (const m of text.matchAll(/(?<!\\)<([^>]*)>/g)) {
        const where = `segments[${i}].turns[${j}].text`;
        problems.push(`${where} carries "${m[0]}" — a plan's wording carries no angle brackets: a pause is the segment's duration, not notation; a literal < is escaped as \\<`);
      }
      // The anchor grammar: a name the plan accepts must be one stage 2 can select. Braces only delimit it, so one
      // grammar covers both.
      for (const anchor of anchorsIn(text)) {
        if (ANCHOR_NAME.test(anchor.name)) continue;
        problems.push(`${`segments[${i}].turns[${j}].text`} names anchor "${anchor.name}" — an anchor name matches ${ANCHOR_NAME_SOURCE}`);
      }
      // The anchor grammar: every unescaped "@" begins an anchor; a literal at sign is escaped as "\@".
      const strayAt = maskEscapes(text)
        .replace(/@\{[^}]*\}/g, ' ')
        .replace(/@\/[A-Za-z_][A-Za-z0-9_-]*/g, ' ')
        .replace(/@[A-Za-z_][A-Za-z0-9_-]*!?/g, ' ');
      if (strayAt.includes('@')) {
        problems.push(`${`segments[${i}].turns[${j}].text`} carries an unescaped "@" that begins no anchor — write \\@ for a literal at sign`);
      }
    }));
    // A JSON escape that survived the write is painted as those characters. `\@` and `\<` are the
    // notation's own escapes, so only the letters a JSON writer leaves behind are refused.
    const escaped = /\\[unrt]/gu;
    segments.forEach((s, i) => list(s?.turns).forEach((t, j) => {
      for (const m of String(t?.text ?? '').matchAll(escaped)) {
        problems.push(`${`segments[${i}].turns[${j}].text`} carries ${JSON.stringify(m[0])} — a plan's wording is painted as written, so write the character itself, not a JSON escape`);
      }
    }));
    typography.forEach((t, i) => {
      for (const m of String(t?.text ?? '').matchAll(escaped)) {
        problems.push(`${`typography[${i}].text`} carries ${JSON.stringify(m[0])} — a plan's wording is painted as written, so write the character itself, not a JSON escape`);
      }
    });
    if (problems.length) problems.forEach((d) => bad('notation', d));
    else ok('notation', `${checked} turns carry no angle brackets and use legal anchor names; ${typography.length} card(s) carry no JSON escape`);
  }

  // ── anchors: a marker is zero width, so it has an address only between words. Stage 2 may not
  //    move one, so a plan that puts it inside a word is a defect rather than something to notice.
  if (templateWording) skip('anchors', 'the file is a shape template, whose `<...>` is placeholder wording');
  else {
    const problems = [];
    let placed = 0;
    segments.forEach((s, i) => list(s?.turns).forEach((t, j) => {
      const text = String(t?.text ?? '');
      placed += anchorsIn(text).length;
      for (const inside of boundaryBreaks(text).anchors) {
        problems.push(`${`segments[${i}].turns[${j}].text`} places an anchor inside "${inside.unit}" — an anchor sits between words, so write it after the word and its punctuation, or before the next word`);
      }
    }));
    if (problems.length) problems.forEach((d) => bad('anchors', d));
    else ok('anchors', `${placed} anchor(s) sit between words`);
  }

  // ── required fields (presence, not shape)
  {
    const problems = [];
    const ids = new Set();
    typography.forEach((t, i) => {
      if (typeof t?.id !== 'string' || t.id.trim() === '') problems.push(`${`typography[${i}].id`} is missing`);
      else if (ids.has(t.id)) problems.push(`${`typography[${i}].id`} "${t.id}" is used twice`);
      ids.add(t?.id);
      if (typeof t?.text !== 'string' || t.text.trim() === '') problems.push(`${`typography[${i}].text`} is missing or empty`);
      // A card has no delegated look: the style is plan data and stage 2 exports it directly. A
      // missing or malformed style would leave stage 2 inventing a look the user never saw.
      const where = (field) => `typography[${i}].style.${field}`;
      const style = t?.style;
      if (style === null || typeof style !== 'object' || Array.isArray(style)) {
        problems.push(`${`typography[${i}].style`} is required — a card states its own look`);
        return;
      }
      const STYLE_KEYS = ['font', 'weight', 'italic', 'fontSize', 'color', 'opacity', 'letterSpacing', 'lineHeight', 'stroke', 'shadow', 'box'];
      for (const key of Object.keys(style)) {
        if (!STYLE_KEYS.includes(key)) problems.push(`${where(key)} is not a style field`);
      }
      const family = style.font;
      const known = typeof family === 'string' && Object.hasOwn(FONTS, family);
      if (!known || GENERIC_FAMILIES.includes(family)) {
        problems.push(`${where('font')} ${JSON.stringify(family)} is not a family in the font whitelist`);
      }
      if (known) {
        const face = FONTS[family];
        if (!Number.isInteger(style.weight) || style.weight < face.min || style.weight > face.max) {
          problems.push(`${where('weight')} ${JSON.stringify(style.weight)} must be an integer in ${face.min}–${face.max} for ${family}`);
        }
        if (style.italic !== undefined) {
          if (typeof style.italic !== 'boolean') problems.push(`${where('italic')} must be a boolean`);
          else if (style.italic && !face.italic) problems.push(`${where('italic')} is true but ${family} ships no italic face — italic is never synthesised`);
        }
      }
      if (typeof style.fontSize !== 'string' || !PERCENT.test(style.fontSize) || !(Number.parseFloat(style.fontSize) > 0)) {
        problems.push(`${where('fontSize')} ${JSON.stringify(style.fontSize)} must be a positive percentage of the canvas width`);
      }
      if (style.color === undefined || !COLOR.test(String(style.color))) problems.push(`${where('color')} ${JSON.stringify(style.color)} is not #RRGGBB or #RRGGBBAA`);
      if (style.opacity !== undefined && !(Number.isFinite(style.opacity) && style.opacity >= 0 && style.opacity <= 1)) {
        problems.push(`${where('opacity')} ${JSON.stringify(style.opacity)} must be inside [0, 1]`);
      }
      if (style.letterSpacing !== undefined && !Number.isFinite(style.letterSpacing)) problems.push(`${where('letterSpacing')} must be a number`);
      if (style.lineHeight !== undefined && !(Number.isFinite(style.lineHeight) && style.lineHeight > 0)) problems.push(`${where('lineHeight')} must be a positive number`);
      if (style.stroke !== undefined) {
        for (const key of Object.keys(style.stroke ?? {})) if (!['widthEm', 'color'].includes(key)) problems.push(`${where('stroke')}.${key} is not a stroke field`);
        if (!(Number.isFinite(style.stroke?.widthEm) && style.stroke.widthEm >= 0)) problems.push(`${where('stroke')}.widthEm must be a non-negative number`);
        if (!COLOR.test(String(style.stroke?.color))) problems.push(`${where('stroke')}.color is not #RRGGBB or #RRGGBBAA`);
      }
      if (style.shadow !== undefined) {
        for (const key of Object.keys(style.shadow ?? {})) if (!['xEm', 'yEm', 'blurEm', 'color'].includes(key)) problems.push(`${where('shadow')}.${key} is not a shadow field`);
        for (const key of ['xEm', 'yEm', 'blurEm']) if (!Number.isFinite(style.shadow?.[key])) problems.push(`${where('shadow')}.${key} must be a number`);
        if (!COLOR.test(String(style.shadow?.color))) problems.push(`${where('shadow')}.color is not #RRGGBB or #RRGGBBAA`);
      }
      if (style.box !== undefined) {
        for (const key of Object.keys(style.box ?? {})) if (!['color', 'paddingXEm', 'paddingYEm', 'radiusEm'].includes(key)) problems.push(`${where('box')}.${key} is not a box field`);
        if (!COLOR.test(String(style.box?.color))) problems.push(`${where('box')}.color is not #RRGGBB or #RRGGBBAA`);
        for (const key of ['paddingXEm', 'paddingYEm', 'radiusEm']) if (!(Number.isFinite(style.box?.[key]) && style.box[key] >= 0)) problems.push(`${where('box')}.${key} must be a non-negative number`);
      }
      if (typeof t?.layout !== 'string' || t.layout.trim() === '') problems.push(`${`typography[${i}].layout`} is missing — use point or area`);
      if (t?.align !== undefined && !CLOSED.align.includes(t.align)) problems.push(`${`typography[${i}].align`} ${JSON.stringify(t.align)} ∉ {${CLOSED.align.join(',')}}`);
      if (t?.align !== undefined && t.layout !== 'area') problems.push(`${`typography[${i}].align`} needs layout area — a point card has no wrap box to align in`);
      if (t?.overflow !== undefined && !CLOSED.overflow.includes(t.overflow)) problems.push(`${`typography[${i}].overflow`} ${JSON.stringify(t.overflow)} ∉ {${CLOSED.overflow.join(',')}}`);
      if (t?.overflow !== undefined && t.layout !== 'area') problems.push(`${`typography[${i}].overflow`} needs layout area — a point card has no wrap box to overflow`);
      if (t?.maxLines !== undefined && !(Number.isInteger(t.maxLines) && t.maxLines > 0)) problems.push(`${`typography[${i}].maxLines`} must be a positive integer`);
      if (t?.maxLines !== undefined && t.layout !== 'area') problems.push(`${`typography[${i}].maxLines`} needs layout area — a point card does not wrap`);
      if (typeof t?.pos !== 'string' || t.pos.trim() === '') problems.push(`${`typography[${i}].pos`} is missing`);
      if (t?.layout === 'area' && (typeof t?.size !== 'string' || t.size.trim() === '')) problems.push(`${`typography[${i}].size`} is required when layout is area`);
    });
    // A styleId that names no typography entry would be a dangling style at build time.
    const typographyIds = new Set(typography.map((entry) => entry?.id).filter(Boolean));
    segments.forEach((s, i) => list(s?.components).forEach((c, j) => {
      const style = c?.styleId;
      if (style === undefined) return;
      if (typeof style !== 'string' || style.trim() === '') problems.push(`${`segments[${i}].components[${j}].styleId`} is empty`);
      else if (!typographyIds.has(style)) problems.push(`${`segments[${i}].components[${j}].styleId`} "${style}" names no typography entry — restore that entry, or re-point the instance knowing it changes what the card says`);
    }));
    // The field table marks these R; a missing one is not a shape problem, it is an absent entry.
    if (typeof script.meta?.title !== 'string' || script.meta.title.trim() === '') {
      problems.push(`${'meta.title'} is missing`);
    }
    if (typeof script.meta?.aspect !== 'string' || script.meta.aspect.trim() === '') {
      problems.push(`${'meta.aspect'} is missing`);
    }

    // The contract version: a plan of another version is refused rather than guessed at.
    if (script.meta?.contract !== CONTRACT_VERSION) {
      problems.push(`${'meta.contract'} ${JSON.stringify(script.meta?.contract ?? null)} must be "${CONTRACT_VERSION}"`);
    }
    // A piece with spoken wording names a language. It selects the timing rate and stage 2's
    // alignment language; the speech model comes from execution configuration. A wordless piece has
    // nothing to speak.
    if (anyWording && typeof script.meta?.language !== 'string') {
      problems.push(`${'meta.language'} is missing — a piece with spoken wording names the language it speaks`);
    }
    const segmentIds = new Set();
    segments.forEach((s, i) => {
      const id = s?.id;
      if (typeof id !== 'string' || id.trim() === '') problems.push(`${`segments[${i}].id`} is missing`);
      else if (segmentIds.has(id)) problems.push(`${`segments[${i}].id`} "${id}" is used twice`);
      else segmentIds.add(id);
      if (typeof s?.name !== 'string' || s.name.trim() === '') problems.push(`${`segments[${i}].name`} is missing`);
      if (!timeShape(s?.start)) problems.push(`${`segments[${i}].start`} is not {frames: integer, seconds: number}`);
      if (!timeShape(s?.duration)) problems.push(`${`segments[${i}].duration`} is not {frames: integer, seconds: number}`);
      const turns = s?.turns;
      if (turns !== undefined && !Array.isArray(turns)) {
        problems.push(`${`segments[${i}].turns`} must be an array ([] when the segment has no dialogue)`);
      } else if (list(turns).length === 0) {
        // A wordless segment: nothing to say. Legal.
      } else {
        turns.forEach((turn, j) => {
          const where = `segments[${i}].turns[${j}].text`;
          if (typeof turn?.text !== 'string') problems.push(`${where} is missing — every turn needs the wording it speaks`);
          // A turn carries spoken wording; a turn holding only markers carries no word either.
          else if (plainWording(turn.text) === '') problems.push(`${where} carries no spoken wording — a turn needs at least one word; drop the turn, or write \`turns: []\` when the segment says nothing`);
        });
      }
      list(s?.components).forEach((c, j) => {
        if (typeof c?.type !== 'string' || c.type.trim() === '') problems.push(`${`segments[${i}].components[${j}].type`} is missing`);
      });
    });
    if (problems.length) problems.forEach((d) => bad('required', d));
    else ok('required', `${typography.length} typography entries, ${segments.length} segments and their components carry the required entries`);
  }

  // ── closed values (a consumer rejects these before any rendering)
  {
    const problems = [];
    // A language outside this deployment's set would fail after the speech model had been paid for,
    // so it is rejected here with the same gate as the other closed sets.
    if (script.meta?.language !== undefined && !LANGUAGE_CODES.includes(script.meta.language)) {
      problems.push(`${'meta.language'} ${JSON.stringify(script.meta.language)} ∉ {${LANGUAGE_CODES.join(', ')}}`);
    }
    typography.forEach((t, i) => {
      if (t?.layout !== undefined && !CLOSED.layout.includes(t.layout)) problems.push(`${`typography[${i}].layout`} ${JSON.stringify(t.layout)} ∉ {${CLOSED.layout.join(',')}}`);
      // A point card has no wrap box, so `align` would name an alignment nothing can honour; the
      // closed set alone cannot see that, and a silently ignored field would look like a legal plan.
    });
    if (problems.length) problems.forEach((d) => bad('closed values', d));
    else ok('closed values', 'every field that takes a closed set carries a legal value');
  }


  // ── 18 a picture's own motion stays inside the window it animates
  {
    const problems = [];
    // The renderer interpolates linearly between two states; there is no easing on the plan. `rotate`
    // is not a state field either, so a plan that carries one is a plan the render cannot honour.
    const IDENTITY = { x: 0, y: 0, scale: 1, opacity: 1 };
    const STATE_KEYS = ['x', 'y', 'scale', 'opacity'];
    const windowLengths = windowFrameLengths(script, segments);
    const state = (value, where) => {
      if (value === undefined) return { ...IDENTITY };
      if (!value || typeof value !== 'object' || Array.isArray(value)) {
        problems.push(`${where} must be an object`);
        return null;
      }
      // One state is a closed value: a key the plan does not name is a typo the render cannot
      // carry out. Reporting it beats dropping it, which would leave the motion silently shorter
      // than it reads.
      for (const key of Object.keys(value)) {
        if (!STATE_KEYS.includes(key)) problems.push(`${`${where}.${key}`} is not a motion state field — a state is {x, y, scale, opacity}`);
      }
      const axis = (name) => {
        const raw = value[name];
        if (raw === undefined) return 0;
        if (typeof raw !== 'string' || !PERCENT.test(raw)) {
          problems.push(`${`${where}.${name}`} ${JSON.stringify(raw)} must be a percentage string like "5%"`);
          return 0;
        }
        return Number.parseFloat(raw);
      };
      const scale = value.scale === undefined ? 1 : value.scale;
      if (!Number.isFinite(scale) || !(scale > 0)) problems.push(`${`${where}.scale`} ${JSON.stringify(scale)} must be a positive number`);
      const opacity = value.opacity === undefined ? 1 : value.opacity;
      if (!Number.isFinite(opacity) || opacity < 0 || opacity > 1) problems.push(`${`${where}.opacity`} ${JSON.stringify(opacity)} must be inside [0, 1]`);
      return { x: axis('x'), y: axis('y'), scale: Number(scale), opacity: Number(opacity) };
    };
    const PICTURE_KINDS = ['image', 'clip'];
    segments.forEach((segment, index) => list(segment?.components).forEach((component, position) => {
      if (component?.motion === undefined) return;
      const where = `segments[${index}].components[${position}].motion`;
      const value = component.motion;
      if (!value || typeof value !== 'object' || Array.isArray(value)) {
        problems.push(`${where} must be {from?, to, anchor?, duration?}`);
        return;
      }
      const frames = Array.isArray(component?.placeholder?.frames) ? component.placeholder.frames : [];
      // A performance take is generated with the camera the desc asked for; a motion on top of it
      // would move a picture whose shot nobody authored. A picture slot is different: the still the
      // renderer places there is a real picture by the time stage 2 runs.
      if (component?.placeholder?.reason === 'needs_performance') {
        problems.push(`${where} is on a performance take — that shot is generated from \`desc\`; write the camera move there`);
      } else if (component?.placeholder === undefined && !PICTURE_KINDS.includes(component?.material?.kind)) {
        problems.push(`${where} needs a picture to move — a picture material (kind image or clip) or a picture slot`);
      }
      // A split-screen slot publishes one Frame per panel, so "the picture's own motion" has no
      // single subject.
      if (frames.length > 1) {
        problems.push(`${where} is on a slot with ${frames.length} frames — a multi-frame device has no one picture to move; animate its panels in stage 2`);
      }
      // Rule 19 already refuses a material whose kind disagrees with the component's type, so an audio
      // material always arrives here as a sound component: testing the type is enough.
      if (component?.type === 'sound') problems.push(`${where} is on a sound component — sound has no picture to move`);
      const wordTimed = Array.isArray(component?.trigger) && component.trigger.length > 0;
      const from = state(value.from, `${where}.from`);
      let to = null;
      if (value.to === undefined) problems.push(`${`${where}.to`} is required`);
      else to = state(value.to, `${where}.to`);
      if (from && to && from.x === to.x && from.y === to.y && from.scale === to.scale
        && from.opacity === to.opacity) {
        problems.push(`${where} starts and ends in the same state — a motion has to move or fade the picture`);
      }
      const anchor = value.anchor ?? 'window';
      if (wordTimed && anchor !== 'window') problems.push(`${where} is timed by word anchors — its window length is only an estimate in stage 1, so only a whole-window motion (anchor "window") can use it`);
      if (!CLOSED.motionAnchor.includes(anchor)) {
        problems.push(`${`${where}.anchor`} ${JSON.stringify(anchor)} ∉ {${CLOSED.motionAnchor.join(',')}}`);
      } else if (anchor === 'window') {
        if (value.duration !== undefined) problems.push(`${`${where}.duration`} is only for anchor start or end — a window motion runs across the whole window`);
      } else if (!timeShape(value.duration)) {
        problems.push(`${`${where}.duration`} is required for anchor ${anchor} and must be {frames: integer, seconds: number}`);
      } else {
        const duration = value.duration.frames;
        if (!(duration > 0)) problems.push(`${`${where}.duration.frames`} must be positive`);
        if (!(value.duration.seconds > 0)) problems.push(`${`${where}.duration.seconds`} must be positive`);
        if (Number.isFinite(fps) && Math.abs(duration - value.duration.seconds * fps) > 1) {
          problems.push(`${`${where}.duration.frames`} ${duration} ≠ ${value.duration.seconds}×${fps}`);
        }
        const during = Array.isArray(component?.during) ? [...new Set(component.during)] : null;
        const limits = during && during.length
          ? during.map((id) => windowLengths.get(id)).filter((limit) => Number.isFinite(limit))
          : [Number(segment?.duration?.frames)].filter((limit) => Number.isFinite(limit));
        for (const limit of limits) {
          // A start- or end-anchored ramp keeps the other state for the rest of the window, and that
          // hold is a Pose of its own: a ramp as long as the window puts the hold on the same frame as
          // the ramp's end, which the renderer refuses ("collapses or is out of order"). A change
          // across the whole window is `anchor: "window"`.
          if (duration > limit) problems.push(`${`${where}.duration.frames`} ${duration} is longer than the ${limit}-frame window it animates`);
          else if (duration === limit) problems.push(`${`${where}.duration.frames`} ${duration} is the whole ${limit}-frame window — a ${anchor}-anchored ramp needs a hold after it; use anchor "window" for a change across the whole window`);
        }
      }
    }));
    if (problems.length) problems.forEach((d) => bad('18 motion', d));
    else ok('18 motion', 'every picture motion sits on a picture, stays inside its window and changes something');
  }

  // ── 19 material shapes: a material sits on its component type, and a picture has a box
  {
    const problems = [];
    segments.forEach((s, i) => list(s?.components).forEach((c, j) => {
      const where = `segments[${i}].components[${j}]`;
      const has = (key) => c?.[key] !== undefined;
      const kind = c?.material?.kind;
      if (has('material')) {
        if (c?.type === 'media' && kind !== 'image' && kind !== 'clip') {
          problems.push(`${where} shows a picture, so its material kind must be image or clip`);
        }
        if (c?.type === 'sound' && kind !== 'audio') {
          problems.push(`${where} plays a sound, so its material kind must be audio`);
        }
        if (c?.type !== 'media' && c?.type !== 'sound') {
          problems.push(`${where} carries material but its type is neither "media" (picture) nor "sound" (audio)`);
        }
      }
      if (has('styleId')) {
        if (has('material')) problems.push(`${where} carries both styleId and a material`);
        if (has('placeholder')) problems.push(`${where} carries both styleId and a placeholder`);
        if (c?.type !== 'overlay') {
          problems.push(`${where} carries styleId but its type is not "overlay"`);
        }
      }
      const picture = kind === 'image' || kind === 'clip';
      if (picture && (!has('pos') || !has('size'))) {
        problems.push(`${where} shows a picture but has no pos and size`);
      }
      // A `styleId` instance may leave its geometry to the entry: both `pos` and `size` fall back
      // because a card's `pos` is now the same top-left corner a component states. Several instances
      // omitting `pos` overlap at one place — a legal composition, not a shape to reject.
    }));
    if (problems.length) problems.forEach((d) => bad('19 material shapes', d));
    else ok('19 material shapes', 'every material sits on its component type and every picture has a box');
  }

  // ── 20 a reserved picture box stays empty: a picture that spans its passage may not sit above the
  // frame a performance will be generated into. Supplied material belongs in a Frame of its own, and a
  // picture stretched over the reserved box reads as the finished film while the take the plan asked
  // for — and paid for — never appears. Only the shape this file can decide is checked: the picture
  // spans its passage (no `trigger`, no `during`), and either it contains a reserved frame and sits
  // above the take, or it sits inside the union of the slot's `frames[]` and below a take that fills
  // the passage. Partial overlap, a windowed slot, a take shorter than the passage, and a picture
  // whose own window is shorter than the slot's, are design questions for the plan author.
  {
    const problems = [];
    // Malformed geometry reads as "no rectangle" here. That is safe only because an earlier check already fails a
    // component whose `pos`/`size` is not a percentage pair: without that rule this branch would skip
    // the comparison and report a plan clean that draws a picture over a reserved frame.
    const rect = (pos, size) => {
      const [x, y] = String(pos ?? '').split(',').map((v) => v.trim());
      const [w, h] = String(size ?? '').split(',').map((v) => v.trim());
      if (![x, y, w, h].every((v) => PERCENT.test(v ?? ''))) return null;
      return { x: parseFloat(x), y: parseFloat(y), w: parseFloat(w), h: parseFloat(h) };
    };
    const contains = (outer, inner) => outer.x <= inner.x && outer.y <= inner.y
      && outer.x + outer.w >= inner.x + inner.w && outer.y + outer.h >= inner.y + inner.h;
    // The take is one video over the union of the slot's `frames[]` (the placeholder rules), not one
    // picture per frame: a still in the gutter between two panels is behind the take too.
    const union = (frames) => {
      const rects = list(frames).map((frame) => rect(frame?.pos, frame?.size)).filter(Boolean);
      if (rects.length === 0) return null;
      const x = Math.min(...rects.map((r) => r.x));
      const y = Math.min(...rects.map((r) => r.y));
      const right = Math.max(...rects.map((r) => r.x + r.w));
      const bottom = Math.max(...rects.map((r) => r.y + r.h));
      return { x, y, w: right - x, h: bottom - y };
    };
    // A take whose slot has no window of its own fills its whole segment only while its request
    // lasts: a 4s take in a 6s passage leaves the tail showing what is behind it, so a picture there
    // does reach the film and is not this rule's defect. A slot with `during`/`trigger` fills only
    // that window; outside it the picture is visible.
    const takeFillsPassage = (slot, segment) => {
      if (slot?.during !== undefined) return false;
      if (Array.isArray(slot?.trigger) && slot.trigger.length > 0) return false;
      const request = generation.find((g) => g?.id === slot?.id);
      if (request === undefined) return false;
      const seconds = Number(request.duration);
      const frames = seconds * fps;
      return Number.isFinite(frames) && frames >= Number(segment?.duration?.frames);
    };
    segments.forEach((segment, i) => {
      const components = list(segment?.components);
      const slots = components.filter((c) => c?.placeholder?.reason === 'needs_performance');
      // `trigger: []` means whole-film visible, so it covers as surely as no trigger at all.
      const spans = (c) => c?.during === undefined
        && (c?.trigger === undefined || (Array.isArray(c.trigger) && c.trigger.length === 0));
      const pictures = components.filter((c) => (c?.material?.kind === 'image' || c?.material?.kind === 'clip')
        && spans(c));
      for (const slot of slots) {
        const area = union(slot?.placeholder?.frames);
        for (const picture of pictures) {
          const outer = rect(picture?.pos, picture?.size);
          if (!outer) continue;
          // A missing `z` is not "below": rule 6 already refuses it, and reading NaN as a side would
          // report a cover the file cannot actually place.
          const zKnown = Number.isFinite(Number(picture?.z)) && Number.isFinite(Number(slot?.z));
          const above = Number(picture?.z) > Number(slot?.z);
          let covered = false;
          for (const frame of list(slot?.placeholder?.frames)) {
            const inner = rect(frame?.pos, frame?.size);
            if (!inner) continue;
            if (above && contains(outer, inner)) {
              problems.push(`${`segments[${i}].components`} ${JSON.stringify(picture?.id)} (z ${picture.z}) covers the reserved frame of ${JSON.stringify(slot?.id)} (z ${slot.z}) — that picture hides a take the plan asks to generate`);
              covered = true;
              break;
            }
          }
          if (covered) continue;
          // Below the slot the take covers the union of its frames: the picture must sit inside that
          // area, and the take must fill the passage. A larger picture stays visible around an inset
          // take, which is composition rather than a cover.
          if (zKnown && !above && area !== null && contains(area, outer) && takeFillsPassage(slot, segment)) {
            problems.push(`${`segments[${i}].components`} ${JSON.stringify(picture?.id)} sits inside the take's reserved area of ${JSON.stringify(slot?.id)} and below it — the take fills that area for the whole passage, so this picture never reaches the film and only fills the preview`);
          }
        }
      }
    });
    if (problems.length) problems.forEach((d) => bad('20 reserved frame', d));
    else ok('20 reserved frame', 'no picture covers a frame a performance is generated into');
  }

  // ── 21 segment length: a segment is a passage, not a shot. A shorter picture change belongs in a
  // window; allowing it here would make the segment/passage distinction in the plan unenforceable.
  {
    const problems = [];
    if (!Number.isFinite(fps) || fps <= 0) {
      skip('21 segment length', 'timeline.frameRate is not usable; rule 2 reports it');
    } else {
      segments.forEach((segment, i) => {
        const frames = Number(segment?.duration?.frames);
        if (Number.isFinite(frames) && frames > 0 && frames < fps) {
          const seconds = (frames / fps).toFixed(2);
          problems.push(`${`segments[${i}].duration`} is ${frames} frames (${seconds}s) — a segment must be at least 1 second (${fps} frames); a shorter picture change is a shot window, not a segment`);
        }
      });
      if (problems.length) problems.forEach((d) => bad('21 segment length', d));
      else ok('21 segment length', 'every segment is at least one second');
    }
  }

  // ── 22 picture shot window: the plan's readable-shot floor. It is a product rule, not a compiler
  // limit: the compiler accepts a non-empty exact-frame window. Sound-only and typography/overlay
  // windows are not shots; a `trigger` window's length is estimated in stage 1.
  {
    const problems = [];
    if (!Number.isFinite(fps) || fps <= 0) {
      skip('22 picture window', 'timeline.frameRate is not usable; rule 2 reports it');
    } else {
      const minimum = Math.ceil(fps / 2);
      const lengths = windowFrameLengths(script, segments);
      const { ids, triggerCount } = pictureWindowIds(segments);
      for (const id of ids) {
        const frames = lengths.get(id);
        if (!Number.isFinite(frames)) continue; // rule 7 reports the missing/invalid window
        if (frames < minimum) {
          const seconds = (frames / fps).toFixed(2);
          problems.push(`${'windows'} "${id}" is ${frames} frames (${seconds}s) — a picture shot window must be at least 0.5 second (${minimum} frames at ${fps}fps); merge it into a neighbouring shot or extend it`);
        }
      }
      if (problems.length) problems.forEach((d) => bad('22 picture window', d));
      if (triggerCount) warn('22 picture window', `${triggerCount} trigger-timed picture component(s) have only an estimated window; the half-second floor is not checked — use a during window if the shot must be checked`);
      if (!problems.length && !triggerCount) ok('22 picture window', 'every picture shot window is at least half a second');
    }
  }

  } catch (e) {
    // Last resort: a shape the checks above did not anticipate. Report it as a plan defect rather than
    // letting the process die without a rule line or a --json payload.
    bad('shape', `the validator stopped: ${e.message}`);
  }
}

// ---------------------------------------------------------------- report

const filter = (state) => results.filter((r) => r.state === state);
const errors = filter('fail');
const warnings = filter('warn');

if (asJson) {
  console.log(JSON.stringify({ file, contractChecks: CONTRACT_CHECKS, errors: errors.length, warnings: warnings.length, results }, null, 2));
} else {
  console.log(`\nvalidate-plan — ${file}`);
  for (const r of results) {
    if (r.state === 'ok') console.log(`  ok    ${r.rule}  ${r.detail}`);
    else if (r.state === 'skip') console.log(`  skip  ${r.rule}  ${r.detail}`);
    else if (r.state === 'warn') console.log(`  warn  ${r.rule}  ${r.detail}`);
    else console.log(`  FAIL  ${r.rule}  ${r.detail}`);
  }
  console.log(`\n  ${errors.length} error(s), ${warnings.length} warning(s)`);
}

process.exit(errors.length ? 1 : 0);
