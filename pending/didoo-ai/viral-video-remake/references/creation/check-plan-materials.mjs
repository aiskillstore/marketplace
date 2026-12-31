#!/usr/bin/env node
// check-plan-materials — resolve and measure the bytes a plan's material ids name.
//
//   node check-plan-materials.mjs <plan.json> [--materials <dir>] [--json]
//
// Why this exists. A plan names materials by material id; nothing in the plan or the Source says how
// large or fast the file behind an id is. One run uploaded a 270×480, 5 fps look-study as a model
// reference and paid for takes before the provider refused it; another passed the 300-pixel width
// floor at 368×640 and then failed material review at 235,520 total pixels. The project's
// `materials/<id>.<ext>` directory is where the bytes live, so this gate resolves every id there,
// measures its real facts with ffprobe, and checks them before a paid request.
//
// It checks every `generation[].references[]` material and every `components[].material`; it does not
// judge whether a reference is the right creative choice, whether a person is present, whether the
// task's model accepts that many references (its ports do), or whether the plan's content is good.
// Those are the agent's and the user's decisions. A missing `ffprobe` is a failure, not a skip:
// it is the probe this gate reads.
//
// Exit 0 every material resolves or its gap is a warning, 1 a file the service would refuse, or an
// excerpt past its file, fails, 2 usage/IO/dependency. A material that does not resolve is a warning,
// not an error: the component can be left empty and the gap recorded. A file whose width, total pixels,
// fps or short edge is out of bounds is an error — the service refuses it and trimming cannot repair
// it. An excerpt that ends past the file is an error too: the media operation refuses a range beyond
// the file, so a warning here would only move the stop after the build had started.
//
// Reads: the plan, `<materials>/<id>.<ext>`, local `probeMedia` for a clip or audio file, and
// `ffprobe` for a still (a still can carry no duration; its format also
// separates a still from a video renamed with an image extension). Width, total pixels and fps are
// errors: the provider refuses those files and trimming cannot repair them. Duration is a warning:
// 2–15s per excerpt and 15s total are the plan envelope every model that takes video
// references accepts, but the canvas
// lets the user change it, and stage 2 adapts to the chosen model's port and records the result. The
// provider's client path uploads the bytes and submits the URL without reading duration, so this gate
// is the only measurement before a paid request — not a guarantee that the service accepts the file.

import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { probeMedia } from './media.mjs';

// The file facts a video reference must meet before a paid request. A provider review refused a 368×640
// file (235,520 px) while it passed the width floor; 407,696 is the provider's stated total-pixel floor.
// Width, total pixels and fps are errors. Duration is not refused on the client path — the provider
// uploads the bytes and submits the URL — so 2–15s is a warning: the plan envelope every
// model that takes video references accepts, adapted at build when the user edits past it. The named model's own port limits are
// separate and checked at build.
const VIDEO_REFERENCE = {
  minWidth: 300,
  maxWidth: 6000,
  minDuration: 2,
  maxDuration: 15,
  minFps: 23.976,
  maxFps: 60,
  minPixels: 407696,
};
// Every material the plan points at is ≤720p. The short edge is the resolution class: 720×1280 and
// 480×854 pass, 1080×1920 does not.
const MAX_SHORT_EDGE = 720;
// A probe reports `hasVideo: true` for a still image too (one frame), so the extension is
// the cheap kind guard and `ffprobe`'s format is the content guard: a video renamed `.png` must not be
// accepted as a still, and a still renamed `.mp4` must not be accepted as a clip.
const EXTENSIONS = {
  image: new Set(['.jpg', '.jpeg', '.png', '.webp', '.avif', '.gif', '.heic', '.heif', '.bmp', '.tif', '.tiff']),
  clip: new Set(['.mp4', '.mov', '.m4v', '.webm', '.mkv', '.avi', '.mpg', '.mpeg']),
  audio: new Set(['.wav', '.mp3', '.aac', '.flac', '.ogg', '.opus', '.aiff', '.aif']),
};
const STILL_FORMATS = new Set([
  'image2', 'jpeg_pipe', 'png_pipe', 'webp_pipe', 'gif', 'tiff_pipe', 'bmp_pipe', 'heif', 'avif',
]);

const args = process.argv.slice(2);

function usage(message) {
  console.error(message);
  console.error('usage: node check-plan-materials.mjs <plan.json> [--materials <dir>|--materials=<dir>] [--json]');
  process.exit(2);
}

let json = false;
let materialsArg;
let planPath;
for (let index = 0; index < args.length; index += 1) {
  const arg = args[index];
  if (arg === '--json') {
    json = true;
  } else if (arg === '--materials') {
    const value = args[index + 1];
    if (value === undefined || value.startsWith('--')) usage(`${arg} needs a value`);
    materialsArg = value;
    index += 1;
  } else if (arg.startsWith('--materials=')) {
    const value = arg.slice('--materials='.length);
    if (value === '') usage('--materials needs a value');
    materialsArg = value;
  } else if (arg.startsWith('-')) {
    usage(`unknown option ${arg}`);
  } else if (planPath !== undefined) {
    usage('one plan path only');
  } else {
    planPath = arg;
  }
}

if (planPath === undefined) usage('a plan path is required');

const planDir = dirname(resolve(planPath));
const materialsDir = resolve(materialsArg ?? join(planDir, 'materials'));
let raw;
try {
  raw = JSON.parse(readFileSync(planPath, 'utf8'));
} catch (error) {
  usage(`${planPath}: ${error.message}`);
}
const script = raw;
if (!script || typeof script !== 'object' || Array.isArray(script) || !Array.isArray(script.segments)) {
  usage(`${planPath}: top level must be a Script with segments`);
}

const problems = [];
const warnings = [];
const materials = new Map();
const reported = new Set();
const failedIds = new Set();
function report(key, message) {
  if (reported.has(key)) return;
  reported.add(key);
  failedIds.add(key.split(':')[0]);
  problems.push(message);
}

const noted = new Set();
const warnedIds = new Set();
function note(key, message) {
  if (noted.has(key)) return;
  noted.add(key);
  warnedIds.add(key.split(':')[0]);
  warnings.push(message);
}

function findFile(id) {
  if (typeof id !== 'string' || id === '' || id === '.' || id === '..'
      || id.includes('/') || id.includes('\\') || id.includes('\0')) {
    return { problem: `material id ${JSON.stringify(id)} is not a safe file name` };
  }
  let names;
  try {
    names = readdirSync(materialsDir, { withFileTypes: true })
      .filter((entry) => (entry.isFile() || entry.isSymbolicLink()) && entry.name.startsWith(`${id}.`))
      .map((entry) => entry.name);
  } catch {
    names = [];
  }
  if (names.length === 0) return { problem: `unresolved: ${materialsDir}/${id}.* does not exist` };
  if (names.length > 1) return { problem: `ambiguous: ${names.join(', ')} all claim ${id}` };
  return { file: join(materialsDir, names[0]) };
}

function probe(file) {
  try {
    return probeMedia(file);
  } catch (error) {
    if (error.code === 'ENOENT') {
      console.error('ffprobe is not on PATH; the media probe is the authority this gate reads');
      process.exit(2);
    }
    throw new Error(`media probe failed for ${file}: ${error.message}`);
  }
}

function probeImage(file) {
  let output;
  try {
    output = execFileSync('ffprobe', [
      '-v', 'error', '-select_streams', 'v:0',
      '-show_entries', 'format=format_name:stream=width,height,codec_name', '-of', 'json', file,
    ], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (error) {
    if (error.code === 'ENOENT') {
      console.error('ffprobe is not on PATH; a still image cannot be measured without it');
      process.exit(2);
    }
    const detail = `${error.stdout ?? ''}${error.stderr ?? ''}`.trim() || error.message;
    throw new Error(`ffprobe failed for ${file}: ${detail}`);
  }
  let facts;
  try { facts = JSON.parse(output); } catch { throw new Error(`ffprobe returned no JSON for ${file}`); }
  const stream = facts.streams?.[0];
  if (!stream || !Number.isFinite(stream.width) || !Number.isFinite(stream.height)) {
    throw new Error(`ffprobe found no picture in ${file}`);
  }
  return {
    width: stream.width,
    height: stream.height,
    duration: 0,
    frameRate: 0,
    hasVideo: true,
    hasAudio: false,
    format: String(facts.format?.format_name ?? ''),
    codec: String(stream.codec_name ?? ''),
  };
}

function addUse(id, kind, path, sourceTime, model) {
  if (typeof id !== 'string' || id === '') {
    problems.push(`${path} material has no id`);
    return;
  }
  if (!materials.has(id)) materials.set(id, { id, kind, uses: [] });
  const entry = materials.get(id);
  if (entry.kind !== kind) {
    failedIds.add(id);
    problems.push(`${path} material ${id} is ${kind} here and ${entry.kind} elsewhere`);
  }
  entry.uses.push({ path, kind, sourceTime, model });
}

const generation = Array.isArray(script?.generation) ? script.generation : [];
generation.forEach((take, index) => {
  const references = Array.isArray(take?.references) ? take.references : [];
  references.forEach((reference, refIndex) => {
    if (reference?.material?.id === undefined) return;
    addUse(reference.material.id, reference.material.kind,
      `generation[${index}].references[${refIndex}]`, reference.sourceTime, true);
  });
});
const segments = Array.isArray(script?.segments) ? script.segments : [];
segments.forEach((segment, segmentIndex) => {
  const components = Array.isArray(segment?.components) ? segment.components : [];
  components.forEach((component, componentIndex) => {
    if (component?.material?.id === undefined) return;
    addUse(component.material.id, component.material.kind,
      `segments[${segmentIndex}].components[${componentIndex}]`, component.sourceTime, false);
  });
});

function checkUse(entry, use, facts) {
  const where = use.path;
  const name = `${where} material ${entry.id} (${entry.file})`;
  const width = Number(facts.width);
  const height = Number(facts.height);
  const duration = Number(facts.duration);
  const fps = Number(facts.frameRate);
  const model = use.model === true;

  if (use.kind === 'clip') {
    if (facts.hasVideo !== true || !Number.isFinite(width) || !Number.isFinite(height)) {
      note(`${entry.id}:stream`, `${name}: no video stream`);
      return;
    }
    if (Math.min(width, height) > MAX_SHORT_EDGE) {
      report(`${entry.id}:short`, `${name}: short edge ${Math.min(width, height)} > ${MAX_SHORT_EDGE} (prepare ≤720p)`);
    }
    if (model) {
      if (width < VIDEO_REFERENCE.minWidth) report(`${entry.id}:width`, `${name}: width ${width} < ${VIDEO_REFERENCE.minWidth}`);
      if (width > VIDEO_REFERENCE.maxWidth) report(`${entry.id}:width`, `${name}: width ${width} > ${VIDEO_REFERENCE.maxWidth}`);
      if (!Number.isFinite(duration) || duration < VIDEO_REFERENCE.minDuration) note(`${entry.id}:duration`, `${name}: duration ${duration}s < ${VIDEO_REFERENCE.minDuration}s (outside the plan envelope; stage 2 adapts it to the model's port and records)`);
      if (duration > VIDEO_REFERENCE.maxDuration) note(`${entry.id}:duration`, `${name}: duration ${duration}s > ${VIDEO_REFERENCE.maxDuration}s (outside the plan envelope; stage 2 adapts it to the model's port and records)`);
      if (!Number.isFinite(fps) || fps < VIDEO_REFERENCE.minFps) report(`${entry.id}:fps`, `${name}: fps ${fps} < ${VIDEO_REFERENCE.minFps}`);
      if (fps > VIDEO_REFERENCE.maxFps) report(`${entry.id}:fps`, `${name}: fps ${fps} > ${VIDEO_REFERENCE.maxFps}`);
      if (width * height < VIDEO_REFERENCE.minPixels) report(`${entry.id}:pixels`, `${name}: ${width * height} px < ${VIDEO_REFERENCE.minPixels}`);
    }
  } else if (use.kind === 'image') {
    const formats = String(facts.format ?? '').split(',');
    if (!formats.some((format) => STILL_FORMATS.has(format))) {
      note(`${entry.id}:image`, `${name}: not a still image (${facts.format || 'unknown format'})`);
      return;
    }
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
      note(`${entry.id}:image`, `${name}: no image dimensions`);
      return;
    }
    if (Math.min(width, height) > MAX_SHORT_EDGE) {
      report(`${entry.id}:short`, `${name}: short edge ${Math.min(width, height)} > ${MAX_SHORT_EDGE} (prepare ≤720p)`);
    }
  } else if (use.kind === 'audio') {
    if (facts.hasAudio !== true) note(`${entry.id}:audio`, `${name}: no audio stream`);
  }

  // The file duration is rounded to the container's frame grid; 0.05s lets the last frame sit at the
  // file end. A still has duration 0, so any sourceTime on one fails here.
  if (use.sourceTime) {
    const start = Number(use.sourceTime.start);
    const end = Number(use.sourceTime.end);
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start) {
      report(`${entry.id}:source:${use.path}`, `${name}: sourceTime ${start}–${end} is not a positive increasing range`);
    } else {
      if (end > duration + 0.05) {
        report(`${entry.id}:source:${use.path}`, `${name}: sourceTime ends at ${end}s beyond the file's ${duration}s`);
      }
      if (model && use.kind === 'clip' && end - start < VIDEO_REFERENCE.minDuration) {
        note(`${entry.id}:excerpt`, `${name}: sourceTime ${end - start}s < ${VIDEO_REFERENCE.minDuration}s (outside the plan envelope; stage 2 adapts it to the model's port and records)`);
      }
      if (model && use.kind === 'clip' && end - start > VIDEO_REFERENCE.maxDuration) {
        note(`${entry.id}:excerpt`, `${name}: sourceTime ${end - start}s > ${VIDEO_REFERENCE.maxDuration}s (outside the plan envelope; stage 2 adapts it to the model's port and records)`);
      }
    }
  }
}

for (const entry of materials.values()) {
  const located = findFile(entry.id);
  if (located.problem) {
    entry.uses.forEach((use) => note(`${entry.id}:located`, `${use.path} material ${entry.id}: ${located.problem}`));
    continue;
  }
  entry.file = located.file;
  const extension = extname(entry.file).toLowerCase();
  if (!EXTENSIONS[entry.kind]?.has(extension)) {
    entry.uses.forEach((use) => note(`${entry.id}:extension`, `${use.path} material ${entry.id}: kind ${entry.kind} does not match ${extension || 'no extension'}`));
    continue;
  }
  let facts;
  try {
    facts = entry.kind === 'image' ? probeImage(located.file) : probe(located.file);
  } catch (error) {
    entry.uses.forEach((use) => note(`${entry.id}:probe`, `${use.path} material ${entry.id}: ${error.message}`));
    continue;
  }
  entry.width = facts.width;
  entry.height = facts.height;
  entry.duration = facts.duration;
  entry.fps = facts.frameRate;
  entry.uses.forEach((use) => checkUse(entry, use, facts));
}

const output = {
  format: 'didoo.plan-materials@1',
  ok: problems.length === 0,
  materials: Object.fromEntries([...materials.values()]
    .filter((entry) => entry.file !== undefined)
    .map((entry) => {
      const rel = relative(planDir, entry.file);
      return [entry.id, {
        file: rel.startsWith('..') ? entry.file : rel,
        kind: entry.kind,
        width: entry.width,
        height: entry.height,
        duration: entry.duration,
        fps: entry.fps,
      }];
    })),
  problems,
  warnings,
};

if (json) {
  process.stdout.write(`${JSON.stringify(output, null, 2)}\n`);
} else {
  console.log(`plan-materials — ${planPath}`);
  for (const entry of materials.values()) {
    // Audio carries no width, so `width === undefined` is not the probe's failure column for it.
    const facts = entry.file === undefined
      ? 'unresolved'
      : entry.kind === 'audio' && entry.duration !== undefined
        ? `${entry.duration}s`
        : entry.width === undefined
          ? 'probe failed'
          : `${entry.width}×${entry.height} ${entry.fps ?? '-'}fps ${entry.duration ?? '-'}s`;
    const failed = failedIds.has(entry.id);
    const warned = warnedIds.has(entry.id);
    console.log(`  ${failed ? 'x ' : warned ? '! ' : 'ok'}  ${entry.id} ${entry.kind} ${facts}`);
  }
  for (const problem of problems) console.log(`  x   ${problem}`);
  for (const warning of warnings) console.log(`  !   ${warning}`);
}

process.exit(problems.length === 0 ? 0 : 1);
