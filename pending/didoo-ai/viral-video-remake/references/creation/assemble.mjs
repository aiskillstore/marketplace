#!/usr/bin/env node
// assemble — validate one plan's returned units and write its final MP4.
//
//   node assemble.mjs <plan.json> --manifest <file> --out <file> [--force] [--json]
//
// The plan is the content authority; its timeline and segment times are targets. The manifest names
// the files returned for this plan and the segments each file covers:
//
//   {
//     "format": "didoo.assembly@1",
//     "units": [
//       { "segments": ["hook"], "file": "returns/hook.mp4" },
//       { "segments": ["proof", "close"], "file": "returns/proof-close.mp4" }
//     ]
//   }
//
// Files resolve relative to the manifest. Units may be listed in any order; their segment arrays
// must be contiguous in plan order, and together they must cover every segment exactly once.
//
// The unit video is copied, never re-encoded here. The final audio track is decoded from every unit,
// trimmed or padded to the sample count implied by its measured frame count, joined, and encoded
// once as AAC-LC 48 kHz stereo. The output profile is `didoo.delivery@1`.
//
// It checks: the plan contract version, each unit's canvas, display aspect, zero starts and
// sound/picture alignment, packet-level constant project frame rate, H.264 High/yuv420p, progressive
// SDR BT.709 limited, no rotation, matching codec parameters, a first-packet keyframe, exactly one
// video stream, one final audio track and final faststart. It measures each unit's actual frame count
// and sums those counts for the final; plan target durations are not used as expected frame counts.
// It refuses a --out that aliases the plan, manifest or an input unit. It does not run the full plan
// validator, judge content, repair a non-conforming unit, or enforce plan target durations.
//
// Exit: 0 assembled; 1 the plan, returned units, or final file breaks the assembly contract; 2
// usage, unreadable or malformed local input, missing ffprobe/ffmpeg, or another I/O failure. No
// --strict. Missing tools are failures, never a skip.
//
// Reads: the plan and manifest JSON, the unit files, ffprobe and ffmpeg on PATH. Writes only --out and
// files in its own temporary directory, which it removes.

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  closeSync, existsSync, mkdtempSync, openSync, readFileSync, readSync, renameSync, rmSync,
  realpathSync, statSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { FRAME_RATES, isFrameRate } from './frame-rate-policy.mjs';
import { canvasOf, RESOLUTION_SHORT_EDGE } from './plan-canvas.mjs';
import { PLAN_CONTRACT_VERSION } from './plan-version.mjs';

const TOOL = 'assemble';
const ASSEMBLY_FORMAT = 'didoo.assembly@1';
const DELIVERY_PROFILE = 'didoo.delivery@1';
const AUDIO_RATE = 48000;
const AUDIO_CHANNELS = 2;
const AUDIO_BITRATE = '192k';
// MP4 edit lists and container rounding can leave a sub-frame offset; a later picture or sound
// start changes the target timeline.
const STREAM_START_TOLERANCE = 0.002;
// AAC priming is about one 1024-sample frame at 48 kHz; allow that and container rounding, not a
// measurable shift between picture and sound.
const AUDIO_ALIGNMENT_TOLERANCE = 0.025;

const USAGE = 'usage: node assemble.mjs <plan.json> --manifest <file> --out <file> [--force] [--json]';

class UsageError extends Error {}
class AssemblyError extends Error {}

function round(value, places) {
  return Number(value.toFixed(places));
}

function parseArgs(args) {
  const options = { force: false, json: false };
  const valueOptions = ['manifest', 'out'];
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === '--force') { options.force = true; continue; }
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
  if (options.manifest === undefined) throw new UsageError('--manifest is required');
  if (options.out === undefined) throw new UsageError('--out is required');
  return options;
}

function readJson(path, what) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    throw new UsageError(`${what} ${path}: ${error.message}`);
  }
}

function runBinary(command, args, what, { cwd = undefined } = {}) {
  const result = spawnSync(command, args, {
    cwd,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  if (result.error) {
    if (result.error.code === 'ENOENT') throw new UsageError(`${command} is required on PATH`);
    throw new UsageError(`${what}: ${result.error.message}`);
  }
  if (result.status !== 0) {
    const detail = String(result.stderr ?? '').trim().split('\n').slice(-3).join(' | ');
    throw new UsageError(`${what}: ${detail || `${command} exited ${result.status}`}`);
  }
  return result.stdout ?? '';
}

function ffprobe(args, what) {
  if (args.length === 0) throw new UsageError(`${what}: no media path`);
  const file = args[args.length - 1];
  const out = runBinary('ffprobe', ['-v', 'error', ...args.slice(0, -1), '-of', 'json', file], what);
  try {
    return JSON.parse(out);
  } catch (error) {
    throw new UsageError(`${what}: ffprobe returned no usable JSON (${error.message})`);
  }
}

function parseRate(text) {
  if (typeof text !== 'string') return undefined;
  const [numerator, denominator] = text.split('/').map(Number);
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) return Number(text);
  return numerator / denominator;
}

function planShape(plan) {
  if (plan?.meta?.contract !== PLAN_CONTRACT_VERSION) {
    throw new AssemblyError(`plan meta.contract must be "${PLAN_CONTRACT_VERSION}"`);
  }
  const fps = plan?.timeline?.frameRate;
  if (!isFrameRate(fps)) throw new AssemblyError(`plan timeline.frameRate must be one of ${FRAME_RATES.join(', ')}`);
  const segments = plan.segments;
  if (!Array.isArray(segments) || segments.length === 0) throw new AssemblyError('plan segments must be a non-empty array');
  const seen = new Set();
  const parsed = segments.map((segment, index) => {
    const id = segment?.id;
    if (typeof id !== 'string' || id === '') throw new AssemblyError(`plan segments[${index}].id is missing`);
    if (seen.has(id)) throw new AssemblyError(`plan segment id "${id}" is used more than once`);
    seen.add(id);
    const frames = segment?.duration?.frames;
    if (!Number.isInteger(frames) || frames <= 0) throw new AssemblyError(`plan segment "${id}" has no positive integer duration.frames`);
    return { id, index };
  });
  const declared = plan?.timeline?.end?.frames;
  if (!Number.isInteger(declared) || declared <= 0) throw new AssemblyError('plan timeline.end.frames must be a positive integer');
  const canvas = canvasOf(plan.meta);
  if (canvas === undefined) {
    const tier = plan.meta?.resolution ?? '720p';
    if (!Object.hasOwn(RESOLUTION_SHORT_EDGE, tier)) throw new AssemblyError(`plan meta.resolution ${JSON.stringify(tier)} is not a supported canvas tier`);
    throw new AssemblyError(`plan meta.aspect ${JSON.stringify(plan.meta?.aspect ?? null)} is not a positive ratio`);
  }
  return {
    fps,
    segments: parsed,
    canvas,
  };
}

function readManifest(path, plan) {
  const manifest = readJson(path, 'manifest');
  if (manifest === null || typeof manifest !== 'object' || Array.isArray(manifest)) throw new UsageError(`${path}: manifest must be an object`);
  if (manifest.format !== ASSEMBLY_FORMAT) throw new UsageError(`${path}: manifest format must be "${ASSEMBLY_FORMAT}"`);
  if (!Array.isArray(manifest.units) || manifest.units.length === 0) throw new UsageError(`${path}: manifest needs a non-empty units array`);
  const byId = new Map(plan.segments.map((segment) => [segment.id, segment]));
  const units = manifest.units.map((unit, index) => {
    if (unit === null || typeof unit !== 'object' || Array.isArray(unit)) throw new UsageError(`${path}: units[${index}] must be an object`);
    if (typeof unit.file !== 'string' || unit.file === '') throw new UsageError(`${path}: units[${index}].file must be a non-empty path`);
    if (!Array.isArray(unit.segments) || unit.segments.length === 0 || unit.segments.some((id) => typeof id !== 'string' || id === '')) {
      throw new UsageError(`${path}: units[${index}].segments must be a non-empty array of segment ids`);
    }
    const indices = unit.segments.map((id) => {
      const segment = byId.get(id);
      if (!segment) throw new AssemblyError(`units[${index}] names segment "${id}", which is not in the plan`);
      return segment.index;
    });
    for (let i = 1; i < indices.length; i += 1) {
      if (indices[i] !== indices[i - 1] + 1) throw new AssemblyError(`units[${index}] segment list is not a contiguous run in plan order`);
    }
    const file = resolve(dirname(resolve(path)), unit.file);
    if (!existsSync(file)) throw new UsageError(`units[${index}]: file not found: ${unit.file}`);
    return {
      file,
      segments: unit.segments,
      indices,
      start: indices[0],
    };
  });
  units.sort((a, b) => a.start - b.start);
  const covered = new Set();
  let cursor = 0;
  for (const unit of units) {
    if (unit.start < cursor) throw new AssemblyError(`units overlap at segment "${plan.segments[unit.start].id}"`);
    if (unit.start > cursor) throw new AssemblyError(`no returned unit covers segment "${plan.segments[cursor].id}"`);
    for (const id of unit.segments) {
      if (covered.has(id)) throw new AssemblyError(`segment "${id}" is covered by more than one unit`);
      covered.add(id);
    }
    if (unit.indices.some((index) => index < cursor)) throw new AssemblyError('a segment is covered twice or out of plan order');
    cursor = unit.start + unit.indices.length;
  }
  if (cursor !== plan.segments.length) throw new AssemblyError(`no returned unit covers segment "${plan.segments[cursor].id}"`);
  for (const segment of plan.segments) if (!covered.has(segment.id)) throw new AssemblyError(`no returned unit covers segment "${segment.id}"`);
  return units;
}

function videoProbe(file) {
  return ffprobe([
    '-show_data', '-show_entries',
    'format=duration,start_time:stream=codec_type,codec_name,profile,level,pix_fmt,width,height,r_frame_rate,avg_frame_rate,color_range,color_space,color_transfer,color_primaries,field_order,time_base,sample_rate,channels,channel_layout,duration,start_time,sample_aspect_ratio,display_aspect_ratio,chroma_location,codec_tag_string,bits_per_raw_sample,extradata:stream_side_data=rotation',
    file,
  ], `cannot probe ${file}`);
}

function videoFrameCount(file) {
  const report = ffprobe([
    '-count_frames', '-select_streams', 'v:0', '-show_entries', 'stream=nb_read_frames', file,
  ], `cannot count frames in ${file}`);
  const frames = Number(report.streams?.[0]?.nb_read_frames);
  if (!Number.isInteger(frames)) throw new UsageError(`cannot count frames in ${file}`);
  return frames;
}

function videoPacketTimestamps(file) {
  const report = ffprobe([
    '-select_streams', 'v:0', '-show_entries', 'packet=pts', file,
  ], `cannot read video packet timestamps in ${file}`);
  return (report.packets ?? []).map((packet) => Number(packet.pts));
}

// The advertised r_frame_rate and avg_frame_rate can both say the plan rate while packet PTS still
// vary. Only the packet timeline proves the unit and the final film are CFR. One tick is the
// smallest timestamp step, so a frame gap may differ from the fractional expected value only by
// that rounding; packets arrive in decode order and are sorted before comparison.
function verifyConstantFrameRate(file, video, frames, fps) {
  const timestamps = videoPacketTimestamps(file);
  if (timestamps.length !== frames) throw new AssemblyError(`${file}: ${timestamps.length} video packets, expected ${frames}`);
  if (timestamps.some((value) => !Number.isFinite(value))) throw new AssemblyError(`${file}: video packets need finite timestamps`);
  const [numerator, denominator] = String(video.time_base ?? '').split('/').map(Number);
  if (!(numerator > 0 && denominator > 0)) throw new UsageError(`${file}: video time base is not usable`);
  const expectedGap = (denominator / numerator) / fps;
  const sorted = [...timestamps].sort((a, b) => a - b);
  for (let i = 1; i < sorted.length; i += 1) {
    const gap = sorted[i] - sorted[i - 1];
    if (Math.abs(gap - expectedGap) > 1 + 1e-9) {
      throw new AssemblyError(`${file}: video packet timestamps are not constant at ${fps} fps (gap ${gap} ticks, expected ${expectedGap})`);
    }
  }
}

function firstVideoPacket(file) {
  const report = ffprobe([
    '-select_streams', 'v:0', '-read_intervals', '%+#1', '-show_entries', 'packet=flags', file,
  ], `cannot read the first video packet of ${file}`);
  const packet = report.packets?.[0];
  if (!packet) throw new UsageError(`no video packet in ${file}`);
  return String(packet.flags ?? '');
}

function ratioValue(text) {
  if (typeof text !== 'string') return undefined;
  const parts = text.split(/[:/]/).map(Number);
  if (parts.length !== 2 || !parts.every(Number.isFinite) || parts[1] <= 0) return undefined;
  return parts[0] / parts[1];
}

function extradataDigest(extradata) {
  if (typeof extradata !== 'string' || extradata === '') return '';
  return createHash('sha256').update(extradata).digest('hex').slice(0, 16);
}

function videoRotation(video) {
  for (const sideData of video.side_data_list ?? []) {
    if (sideData?.rotation === undefined) continue;
    const rotation = Number(sideData.rotation);
    if (!Number.isFinite(rotation) || rotation !== 0) return sideData.rotation;
  }
  return 0;
}

function verifyStartTimes(report, video, audio, what) {
  const formatStart = Number(report.format?.start_time ?? 0);
  if (!Number.isFinite(formatStart) || Math.abs(formatStart) > STREAM_START_TOLERANCE) {
    throw new AssemblyError(`${what}: container starts at ${report.format?.start_time ?? 'unknown'}, expected 0`);
  }
  const videoStart = Number(video.start_time ?? 0);
  if (!Number.isFinite(videoStart) || Math.abs(videoStart) > STREAM_START_TOLERANCE) {
    throw new AssemblyError(`${what}: video starts at ${video.start_time ?? 'unknown'}, expected 0`);
  }
  if (audio === null) return;
  const audioStart = Number(audio.start_time ?? 0);
  if (!Number.isFinite(audioStart)) throw new AssemblyError(`${what}: audio start time is not available`);
  if (Math.abs(audioStart - videoStart) > AUDIO_ALIGNMENT_TOLERANCE) {
    throw new AssemblyError(`${what}: audio starts at ${audio.start_time} relative to video at ${video.start_time}; audio must begin with the video`);
  }
}

function verifyVideoFields(video, plan, what) {
  const fail = (message) => { throw new AssemblyError(`${what}: ${message}`); };
  if (video.codec_name !== 'h264') fail('video must be H.264');
  if (video.profile !== 'High') fail('video must use the H.264 High profile');
  if (video.pix_fmt !== 'yuv420p') fail('video must be 8-bit 4:2:0 yuv420p');
  if (video.bits_per_raw_sample !== undefined && video.bits_per_raw_sample !== ''
    && video.bits_per_raw_sample !== 'N/A' && Number(video.bits_per_raw_sample) !== 8) {
    fail('video must use 8-bit samples');
  }
  if (video.width !== plan.canvas.width || video.height !== plan.canvas.height) {
    fail(`video is ${video.width}x${video.height}, expected ${plan.canvas.width}x${plan.canvas.height}`);
  }
  const sampleAspect = video.sample_aspect_ratio;
  if (sampleAspect !== undefined && sampleAspect !== '' && sampleAspect !== 'N/A' && sampleAspect !== '0:1') {
    const value = ratioValue(sampleAspect);
    if (!Number.isFinite(value) || Math.abs(value - 1) > 1e-6) {
      fail(`video sample aspect ratio is ${sampleAspect}, expected 1:1`);
    }
  }
  const displayAspect = ratioValue(video.display_aspect_ratio);
  if (displayAspect !== undefined) {
    const expected = plan.canvas.width / plan.canvas.height;
    if (Math.abs(displayAspect - expected) > 0.002) {
      fail(`video display aspect ratio is ${video.display_aspect_ratio}, expected the ${plan.canvas.width}x${plan.canvas.height} canvas`);
    }
  }
  const rotation = videoRotation(video);
  if (rotation !== 0) fail(`video has rotation ${rotation}; expected none`);
  if (video.field_order !== 'progressive') fail('video must be progressive');
  if (video.color_range !== 'tv') fail('video must be limited range');
  if (video.color_space !== 'bt709') fail('video color matrix must be BT.709');
  if (video.color_transfer !== 'bt709') fail('video transfer must be BT.709');
  if (video.color_primaries !== 'bt709') fail('video primaries must be BT.709');
  const rRate = parseRate(video.r_frame_rate);
  const aRate = parseRate(video.avg_frame_rate);
  if (Math.abs(rRate - plan.fps) > 1e-6 || Math.abs(aRate - plan.fps) > 1e-6) {
    fail(`video frame rate is ${video.r_frame_rate}/${video.avg_frame_rate}, expected ${plan.fps}`);
  }
}

function videoSignature(video) {
  return [
    video.codec_name, video.profile, String(video.level ?? ''), video.pix_fmt, video.width, video.height,
    video.r_frame_rate, video.avg_frame_rate, video.color_range, video.color_space, video.color_transfer,
    video.color_primaries, video.field_order, video.time_base, video.codec_tag_string,
    video.chroma_location, extradataDigest(video.extradata),
  ].join('|');
}

function probeUnit(unit, plan, expectedSignature) {
  const report = videoProbe(unit.file);
  const videos = (report.streams ?? []).filter((stream) => stream.codec_type === 'video');
  const audios = (report.streams ?? []).filter((stream) => stream.codec_type === 'audio');
  if (videos.length !== 1) throw new AssemblyError(`${unit.file}: one video stream is required, found ${videos.length}`);
  if (audios.length > 1) throw new AssemblyError(`${unit.file}: at most one audio stream is allowed, found ${audios.length}`);
  const video = videos[0];
  verifyVideoFields(video, plan, unit.file);
  verifyStartTimes(report, video, audios[0] ?? null, unit.file);
  const signature = videoSignature(video);
  if (expectedSignature !== undefined && signature !== expectedSignature) {
    throw new AssemblyError(`${unit.file}: video parameters differ from the other units (${signature} vs ${expectedSignature})`);
  }
  // A plan duration is a target; the returned unit's measured count is what drives the join.
  const frames = videoFrameCount(unit.file);
  if (frames <= 0) throw new AssemblyError(`${unit.file}: video has no positive frame count`);
  verifyConstantFrameRate(unit.file, video, frames, plan.fps);
  if (!firstVideoPacket(unit.file).includes('K')) throw new AssemblyError(`${unit.file}: the first video frame is not a keyframe`);
  return { signature, hasAudio: audios.length === 1, frames };
}

function concatLine(file) {
  return `file '${file.replace(/'/g, "'\\''")}'`;
}

function encodeAudio(units, plan, tempDir) {
  const args = ['-nostdin', '-v', 'error', '-y'];
  const filters = [];
  const labels = [];
  let inputIndex = 0;
  for (const [index, unit] of units.entries()) {
    if (unit.hasAudio) {
      args.push('-i', unit.file);
      labels.push(`[a${index}]`);
      filters.push(`[${inputIndex}:a:0]aresample=${AUDIO_RATE},aformat=sample_fmts=fltp:sample_rates=${AUDIO_RATE}:channel_layouts=stereo,apad,atrim=end_sample=${unit.actualFrames * AUDIO_RATE / plan.fps},asetpts=PTS-STARTPTS[a${index}]`);
    } else {
      args.push('-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo');
      labels.push(`[a${index}]`);
      filters.push(`[${inputIndex}:a]aformat=sample_fmts=fltp:sample_rates=${AUDIO_RATE}:channel_layouts=stereo,apad,atrim=end_sample=${unit.actualFrames * AUDIO_RATE / plan.fps},asetpts=PTS-STARTPTS[a${index}]`);
    }
    inputIndex += 1;
  }
  if (labels.length > 1) {
    filters.push(`${labels.join('')}concat=n=${labels.length}:v=0:a=1[aout]`);
  }
  const outputLabel = labels.length > 1 ? '[aout]' : labels[0];
  args.push(
    '-filter_complex', filters.join(';'),
    '-map', outputLabel,
    '-vn', '-c:a', 'aac', '-b:a', AUDIO_BITRATE, '-ar', String(AUDIO_RATE), '-ac', String(AUDIO_CHANNELS),
    join(tempDir, 'audio.m4a'),
  );
  runBinary('ffmpeg', args, 'audio encoding failed');
}

function encodeVideo(units, tempDir) {
  const files = units.map((unit, index) => {
    const target = `video-${String(index).padStart(4, '0')}.mp4`;
    runBinary('ffmpeg', [
      '-nostdin', '-v', 'error', '-y', '-i', unit.file, '-map', '0:v:0', '-c:v', 'copy', '-an',
      join(tempDir, target),
    ], `video extraction failed for ${unit.file}`);
    return target;
  });
  writeFileSync(join(tempDir, 'concat.txt'), `${files.map((file) => concatLine(file)).join('\n')}\n`);
  runBinary('ffmpeg', [
    '-nostdin', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', 'concat.txt',
    '-map', '0:v:0', '-c:v', 'copy', '-an', join(tempDir, 'video.mp4'),
  ], 'video concatenation failed', { cwd: tempDir });
}

function mp4Faststart(file) {
  const size = statSync(file).size;
  const fd = openSync(file, 'r');
  try {
    let offset = 0;
    let sawMoov = false;
    let sawMdat = false;
    while (offset + 8 <= size) {
      const header = Buffer.alloc(16);
      const read = readSync(fd, header, 0, 16, offset);
      if (read < 8) break;
      let boxSize = header.readUInt32BE(0);
      const type = header.toString('ascii', 4, 8);
      if (boxSize === 1) {
        if (read < 16) break;
        boxSize = header.readUInt32BE(8) * 0x100000000 + header.readUInt32BE(12);
      } else if (boxSize === 0) {
        boxSize = size - offset;
      }
      if (boxSize < 8) return false;
      if (type === 'moov' && !sawMoov) sawMoov = true;
      if (type === 'mdat' && !sawMdat) sawMdat = true;
      if (sawMoov && !sawMdat) return true;
      offset += boxSize;
    }
    return false;
  } finally {
    closeSync(fd);
  }
}

function verifyFinal(file, plan, expectedFrames) {
  const report = videoProbe(file);
  const videos = (report.streams ?? []).filter((stream) => stream.codec_type === 'video');
  const audios = (report.streams ?? []).filter((stream) => stream.codec_type === 'audio');
  if (videos.length !== 1) throw new AssemblyError(`final file: one video stream is required, found ${videos.length}`);
  if (audios.length !== 1) throw new AssemblyError(`final file: one audio stream is required, found ${audios.length}`);
  const video = videos[0];
  const audio = audios[0];
  verifyVideoFields(video, plan, 'final file');
  verifyStartTimes(report, video, audio, 'final file');
  const frames = videoFrameCount(file);
  if (frames !== expectedFrames) throw new AssemblyError(`final file: video frame count is ${frames}, expected ${expectedFrames}`);
  verifyConstantFrameRate(file, video, frames, plan.fps);
  if (audio.codec_name !== 'aac') throw new AssemblyError('final audio must be AAC');
  if (audio.profile !== 'LC') throw new AssemblyError('final audio must be AAC-LC');
  if (Number(audio.sample_rate) !== AUDIO_RATE) throw new AssemblyError(`final audio sample rate is ${audio.sample_rate}, expected ${AUDIO_RATE}`);
  if (Number(audio.channels) !== AUDIO_CHANNELS) throw new AssemblyError(`final audio has ${audio.channels} channel(s), expected ${AUDIO_CHANNELS}`);
  if (audio.channel_layout !== 'stereo') throw new AssemblyError(`final audio channel layout is ${audio.channel_layout}, expected stereo`);
  const audioDuration = Number(audio.duration);
  const expectedSeconds = expectedFrames / plan.fps;
  if (!Number.isFinite(audioDuration) || Math.abs(audioDuration - expectedSeconds) > 0.05) {
    throw new AssemblyError(`final audio duration is ${audio.duration}, expected ${expectedSeconds} seconds`);
  }
  if (!mp4Faststart(file)) throw new AssemblyError('final MP4 does not have its moov atom before mdat (faststart)');
  return { video, audio };
}

function sameFile(left, right) {
  const leftStat = statSync(left);
  const rightStat = statSync(right);
  if (leftStat.dev === rightStat.dev && leftStat.ino !== 0 && rightStat.ino !== 0) {
    return leftStat.ino === rightStat.ino;
  }
  return realpathSync(left) === realpathSync(right);
}

function assertOutputIsSeparate(outPath, planPath, manifestPath, units) {
  // The atomic rename must never replace an input of this run, even under --force.
  const protectedFiles = [
    ['the plan file', planPath],
    ['the manifest file', manifestPath],
    ...units.map((unit) => [`the unit covering ${unit.segments.join(', ')}`, unit.file]),
  ];
  for (const [label, file] of protectedFiles) {
    if (outPath === file) throw new UsageError(`--out must not overwrite ${label}: ${outPath}`);
    if (existsSync(outPath) && existsSync(file) && sameFile(outPath, file)) {
      throw new UsageError(`--out must not overwrite ${label}: ${outPath}`);
    }
  }
}

function assemble(options) {
  const planPath = resolve(options.plan);
  const manifestPath = resolve(options.manifest);
  const outPath = resolve(options.out);
  const plan = readJson(planPath, 'plan');
  if (plan === null || typeof plan !== 'object' || Array.isArray(plan)) throw new UsageError(`${planPath}: top level must be a Script object`);
  const planShapeResult = planShape(plan);
  const units = readManifest(manifestPath, planShapeResult);
  assertOutputIsSeparate(outPath, planPath, manifestPath, units);
  if (existsSync(outPath)) {
    if (!statSync(outPath).isFile()) throw new UsageError(`${options.out} is not a regular file`);
    if (!options.force) throw new UsageError(`${options.out} already exists; pass --force to replace it`);
  }
  const outDir = dirname(outPath);
  if (!existsSync(outDir)) throw new UsageError(`output directory does not exist: ${outDir}`);
  const tempDir = mkdtempSync(join(tmpdir(), 'didoo-assemble-'));
  const staging = join(outDir, `.${basename(outPath)}.${process.pid}.${Date.now()}.mp4`);
  try {
    let signature;
    let actualFrames = 0;
    for (const unit of units) {
      const result = probeUnit(unit, planShapeResult, signature);
      signature ??= result.signature;
      unit.hasAudio = result.hasAudio;
      unit.actualFrames = result.frames;
      actualFrames += result.frames;
    }
    encodeVideo(units, tempDir);
    encodeAudio(units, planShapeResult, tempDir);
    runBinary('ffmpeg', [
      '-nostdin', '-v', 'error', '-y', '-i', join(tempDir, 'video.mp4'), '-i', join(tempDir, 'audio.m4a'),
      '-map', '0:v:0', '-map', '1:a:0', '-c', 'copy', '-movflags', '+faststart', '-f', 'mp4', staging,
    ], 'final mux failed');
    verifyFinal(staging, planShapeResult, actualFrames);
    renameSync(staging, outPath);
    const summary = {
      ok: true,
      out: outPath,
      deliveryProfile: DELIVERY_PROFILE,
      frameRate: planShapeResult.fps,
      frames: actualFrames,
      seconds: round(actualFrames / planShapeResult.fps, 2),
      canvas: `${planShapeResult.canvas.width}x${planShapeResult.canvas.height}`,
      units: units.length,
      audio: { codec: 'aac', profile: 'LC', sampleRate: AUDIO_RATE, channels: AUDIO_CHANNELS, bitrate: AUDIO_BITRATE },
    };
    return summary;
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
    rmSync(staging, { force: true });
  }
}

try {
  const options = parseArgs(process.argv.slice(2));
  const summary = assemble(options);
  if (options.json) console.log(JSON.stringify(summary, null, 2));
  else {
    console.log(`${TOOL}: ${summary.out}`);
    console.log(`  ${summary.frameRate}fps, ${summary.frames} frames (${summary.seconds}s), ${summary.canvas}, ${summary.units} unit(s)`);
    console.log(`  delivery profile ${summary.deliveryProfile}; audio AAC-LC ${summary.audio.sampleRate}Hz stereo ${summary.audio.bitrate}`);
  }
} catch (error) {
  if (error instanceof UsageError) {
    console.error(`${TOOL}: ${error.message}`);
    console.error(USAGE);
    process.exitCode = 2;
  } else if (error instanceof AssemblyError) {
    console.error(`${TOOL}: ${error.message}`);
    process.exitCode = 1;
  } else if (typeof error?.code === 'string' && typeof error?.syscall === 'string') {
    // Node filesystem failures arrive as raw errors with a syscall; they are I/O failures, not contract failures.
    console.error(`${TOOL}: ${error.message}`);
    process.exitCode = 2;
  } else {
    throw error;
  }
}
