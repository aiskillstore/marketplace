#!/usr/bin/env node
// Local media evidence for reading a reference in stage 1.
//
//   node references/creation/media.mjs probe <file> [--json]
//   node references/creation/media.mjs cut <file> --start <s> --end <s> --to <clip.mp4>
//   node references/creation/media.mjs frames <file> (--at <s,...> | --start <s> --end <s> [--every <s> | --frames <n>]) --to <dir>
//   node references/creation/media.mjs tile <file> (--at <s,...> | --start <s> --end <s> [--every <s> | --frames <n>]) --columns <n> --to <grid.jpg>
//   node references/creation/media.mjs tiles <file> (--at <s,...> | --start <s> --end <s> [--every <s> | --frames <n>]) --columns <n> --rows <n> --to <dir>
//
// Reads: the file through ffprobe/ffmpeg, which must be on PATH. File-writing commands write only
// their --to path, plus a time manifest for frames, tile and tiles, and temporary files; each refuses
// an existing destination. A frames or pages directory carries times.json; a single grid carries a
// .times.json beside it. The manifests record each entry's actual selected source time; frames and
// grids carry no burned-in labels.

import { execFileSync, spawnSync } from 'node:child_process';
import {
  copyFileSync, existsSync, mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const TOOL = 'media';
const HERE = fileURLToPath(import.meta.url);

function fail(message) {
  throw new Error(message);
}

function run(command, args) {
  try {
    return execFileSync(command, args, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      maxBuffer: 16 * 1024 * 1024,
    });
  } catch (error) {
    const detail = `${error.stderr ?? ''}`.trim().split('\n').slice(-2).join(' | ') || error.message;
    const failure = new Error(`${command} failed: ${detail}`);
    failure.code = error.code;
    throw failure;
  }
}

function number(value, option) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) fail(`${option} must be a non-negative number`);
  return parsed;
}

function positive(value, option) {
  const parsed = number(value, option);
  if (parsed <= 0) fail(`${option} must be greater than zero`);
  return parsed;
}

function option(argv, name) {
  const index = argv.indexOf(name);
  return index === -1 ? undefined : argv[index + 1];
}

function has(argv, name) {
  return argv.includes(name);
}

function round(value, places = 3) {
  return Number(Number(value).toFixed(places));
}

export function probeMedia(file) {
  const source = resolve(file);
  let raw;
  try {
    raw = run('ffprobe', [
      '-v', 'error',
      '-show_entries', 'format=duration,start_time:stream=codec_type,width,height,r_frame_rate:stream_disposition=attached_pic',
      '-of', 'json',
      source,
    ]);
  } catch (error) {
    error.message = `${source}: ${error.message}`;
    throw error;
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    fail(`${source}: ffprobe returned no readable JSON`);
  }
  const video = parsed.streams?.find((stream) => stream.codec_type === 'video' && stream.disposition?.attached_pic !== 1);
  const audio = parsed.streams?.some((stream) => stream.codec_type === 'audio') ?? false;
  const duration = Number(parsed.format?.duration);
  const start = Number(parsed.format?.start_time);
  const startTime = Number.isFinite(start) ? start : 0;
  if (!Number.isFinite(duration) || duration <= 0) fail(`${source}: duration is unavailable`);
  if (video === undefined && !audio) fail(`${source}: no audio or video stream`);
  if (video === undefined) return { path: source, duration: round(duration), startTime, hasVideo: false, hasAudio: audio };
  if (video.width === undefined || video.height === undefined) fail(`${source}: video dimensions are unavailable`);
  const ratio = String(video.r_frame_rate ?? '').split('/');
  const rate = Number(ratio[0]) / Number(ratio[1] ?? 1);
  return {
    path: source,
    duration: round(duration),
    startTime,
    hasVideo: true,
    width: video.width,
    height: video.height,
    frameRate: Number.isFinite(rate) && rate > 0 ? round(rate) : 0,
    hasAudio: audio,
  };
}

function timesFor(argv, facts) {
  const at = option(argv, '--at');
  if (at !== undefined) {
    if (has(argv, '--start') || has(argv, '--end') || has(argv, '--every') || has(argv, '--frames')) {
      fail('choose --at or a --start/--end sample, not both');
    }
    const items = at.split(',');
    if (items.some((item) => item.trim() === '')) fail('--at needs a time for each sample');
    const values = items.map((item) => number(item.trim(), '--at'));
    if (values.length === 0) fail('--at needs at least one time');
    if (values.some((value) => value > facts.duration + 0.05)) fail('--at is outside the file');
    return values;
  }
  const start = option(argv, '--start') === undefined ? 0 : number(option(argv, '--start'), '--start');
  const end = option(argv, '--end') === undefined ? facts.duration : number(option(argv, '--end'), '--end');
  if (end <= start) fail('--end must be greater than --start');
  if (end > facts.duration + 0.05) fail(`--end ${end}s is beyond the ${facts.duration}s file`);
  const every = option(argv, '--every');
  const frames = option(argv, '--frames');
  if (every !== undefined && frames !== undefined) fail('choose --every or --frames, not both');
  const values = [];
  if (every !== undefined) {
    const step = positive(every, '--every');
    for (let value = start; value < end - 1e-9; value += step) values.push(round(value));
  } else if (frames !== undefined) {
    const count = Number(frames);
    if (!Number.isSafeInteger(count) || count < 1) fail('--frames must be a positive integer');
    for (let index = 0; index < count; index += 1) {
      values.push(round(start + (end - start) * (index + 0.5) / count));
    }
  } else {
    fail('one of --at, --every or --frames is required');
  }
  if (values.length === 0) fail('the selected range contains no frames');
  return values;
}

// A short input-seek run-up plus trim finds the exact frame without decoding the whole file.
const SEEK_RUN_UP = 2;

function seekLead(startTime, value) {
  // A non-zero file start defeats this input-seek path; decode from the start instead.
  return startTime === 0 ? Math.max(0, value - SEEK_RUN_UP) : 0;
}

function extract(source, value, target, startTime = 0) {
  const jump = seekLead(startTime, value);
  // showinfo reports the selected frame's PTS; start_at_zero keeps it relative to the input.
  const result = spawnSync('ffmpeg', [
    '-hide_banner', '-loglevel', 'info', '-y', '-copyts', '-start_at_zero',
    ...(jump > 0 ? ['-ss', String(round(jump))] : []),
    '-i', source,
    '-vf', `trim=start=${value},showinfo`, '-frames:v', '1', '-fps_mode', 'passthrough',
    '-pix_fmt', 'yuvj420p', '-q:v', '3', target,
  ], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  const log = result.stderr ?? '';
  if (result.error) {
    const failure = new Error(`ffmpeg failed: ${result.error.message}`);
    failure.code = result.error.code;
    throw failure;
  }
  const base = /config in time_base:\s*(\d+)\/(\d+)/u.exec(log);
  const pts = /\bn:\s*0\s+pts:\s*(-?\d+)/u.exec(log);
  if (base === null || pts === null) {
    if (result.status === 0 || /Nothing was written into output file|Output file is empty/u.test(log)) {
      fail(`no video frame exists at or after ${value} s`);
    }
    const detail = log.trim().split('\n').slice(-2).join(' | ') || `exit ${result.status}`;
    const failure = new Error(`ffmpeg failed: ${detail}`);
    failure.code = result.status;
    throw failure;
  }
  if (result.status !== 0) {
    const detail = log.trim().split('\n').slice(-2).join(' | ') || `exit ${result.status}`;
    const failure = new Error(`ffmpeg failed: ${detail}`);
    failure.code = result.status;
    throw failure;
  }
  return round(Number(pts[1]) * Number(base[1]) / Number(base[2]));
}

function writeFrames(source, facts, argv, target) {
  if (existsSync(target)) fail(`destination ${target} already exists`);
  const times = timesFor(argv, facts);
  mkdirSync(target, { recursive: true });
  const entries = [];
  try {
    for (let index = 0; index < times.length; index += 1) {
      const temporary = join(target, `.frame-${String(index + 1).padStart(4, '0')}.jpg`);
      let actual;
      try {
        actual = extract(source, times[index], temporary, facts.startTime);
      } catch (error) {
        rmSync(temporary, { force: true });
        throw error;
      }
      const file = `frame-${String(index + 1).padStart(4, '0')}-${actual.toFixed(3).replace('.', '_')}s.jpg`;
      renameSync(temporary, join(target, file));
      entries.push({ file, start: actual });
    }
    writeFileSync(join(target, 'times.json'), `${JSON.stringify(entries, null, 2)}\n`);
    return entries;
  } catch (error) {
    rmSync(target, { recursive: true, force: true });
    throw error;
  }
}

function gridPage(images, target, columns, rows, cell, directory) {
  const pageDir = mkdtempSync(join(directory, 'page-'));
  images.forEach((image, index) => {
    copyFileSync(image, join(pageDir, `frame-${String(index + 1).padStart(4, '0')}.jpg`));
  });
  const filter = `scale=${cell}:-2,tile=${columns}x${rows}:padding=8:margin=8`;
  run('ffmpeg', [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-framerate', '1', '-start_number', '1',
    '-i', join(pageDir, 'frame-%04d.jpg'),
    '-vf', filter, '-frames:v', '1', '-q:v', '2', target,
  ]);
}

function writeGrids(source, facts, argv, target, pages) {
  const times = timesFor(argv, facts);
  const columns = option(argv, '--columns') === undefined ? 4 : positive(option(argv, '--columns'), '--columns');
  const rowsOption = option(argv, '--rows');
  const rows = rowsOption === undefined ? undefined : positive(rowsOption, '--rows');
  if (!Number.isSafeInteger(columns) || !Number.isSafeInteger(rows ?? 1)) fail('grid dimensions must be integers');
  const cell = option(argv, '--cell') === undefined ? 480 : positive(option(argv, '--cell'), '--cell');
  const perPage = (rows ?? Math.ceil(times.length / columns)) * columns;
  if (pages && rows === undefined) fail('--rows is required for paginated grids');
  const work = mkdtempSync(join(tmpdir(), 'didoo-media-'));
  try {
    const frames = [];
    const actualTimes = [];
    for (let index = 0; index < times.length; index += 1) {
      const file = join(work, `frame-${String(index + 1).padStart(4, '0')}.jpg`);
      actualTimes.push(extract(source, times[index], file, facts.startTime));
      frames.push(file);
    }
    const manifest = [];
    if (!pages) {
      if (existsSync(target)) fail(`destination ${target} already exists`);
      mkdirSync(dirname(resolve(target)), { recursive: true });
      gridPage(frames, target, columns, Math.ceil(times.length / columns), cell, work);
      writeFileSync(`${target}.times.json`, `${JSON.stringify(actualTimes, null, 2)}\n`);
      return target;
    }
    if (existsSync(target)) fail(`destination ${target} already exists`);
    mkdirSync(target, { recursive: true });
    try {
      for (let index = 0; index < times.length; index += perPage) {
        const page = frames.slice(index, index + perPage);
        const file = `page-${String(Math.floor(index / perPage) + 1).padStart(4, '0')}.jpg`;
        const pageTimes = actualTimes.slice(index, index + perPage);
        gridPage(page, join(target, file), columns, rows, cell, work);
        manifest.push({ file, times: pageTimes });
      }
      writeFileSync(join(target, 'times.json'), `${JSON.stringify(manifest, null, 2)}\n`);
      return target;
    } catch (error) {
      rmSync(target, { recursive: true, force: true });
      throw error;
    }
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

function cut(source, facts, argv) {
  const target = option(argv, '--to');
  if (target === undefined) fail('--to is required');
  const start = option(argv, '--start') === undefined ? 0 : number(option(argv, '--start'), '--start');
  const end = option(argv, '--end') === undefined ? facts.duration : number(option(argv, '--end'), '--end');
  if (end <= start) fail('--end must be greater than --start');
  if (end > facts.duration + 0.05) fail(`--end ${end}s is beyond the ${facts.duration}s file`);
  if (existsSync(target)) fail(`destination ${target} already exists`);
  mkdirSync(dirname(resolve(target)), { recursive: true });
  const seek = seekLead(facts.startTime, start);
  const trimStart = round(start - seek);
  const trimEnd = round(end - seek);
  const filters = [];
  if (facts.hasVideo) filters.push(`[0:v:0]trim=start=${trimStart}:end=${trimEnd},setpts=PTS-STARTPTS[v]`);
  if (facts.hasAudio) filters.push(`[0:a:0]atrim=start=${trimStart}:end=${trimEnd},asetpts=PTS-STARTPTS[a]`);
  const args = [
    '-hide_banner', '-loglevel', 'error', '-y',
    ...(facts.startTime === 0 ? [] : ['-copyts', '-start_at_zero']),
    ...(seek > 0 ? ['-ss', String(round(seek))] : []),
    '-i', source, '-filter_complex', filters.join(';'),
  ];
  if (facts.hasVideo) args.push('-map', '[v]', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', '-fps_mode', 'vfr');
  if (facts.hasAudio) {
    if (extname(target).toLowerCase() === '.wav' && !facts.hasVideo) args.push('-map', '[a]', '-c:a', 'pcm_s16le');
    else args.push('-map', '[a]', '-c:a', 'aac', '-b:a', '192k');
  }
  args.push(target);
  run('ffmpeg', args);
  return target;
}

function main(argv) {
  if (argv.length === 0 || argv[0] === '--help' || argv[0] === '-h') {
    console.log(`node references/creation/media.mjs <probe|cut|frames|tile|tiles> <file> [options]`);
    return;
  }
  const [command, ...rest] = argv;
  const source = rest.find((value, index) => !value.startsWith('--') && !['--start', '--end', '--every', '--frames', '--at', '--to', '--cell', '--columns', '--rows', '--json'].includes(rest[index - 1]));
  if (source === undefined) fail('name the media file');
  const file = resolve(source);
  if (!existsSync(file)) fail(`cannot read ${file}`);
  const facts = command === 'cut' || command === 'tile' || command === 'tiles' || command === 'frames' || command === 'probe'
    ? probeMedia(file) : fail(`unknown command ${command}`);
  if (command === 'probe') {
    if (has(rest, '--json')) {
      const { startTime, ...visible } = facts;
      console.log(JSON.stringify(visible, null, 2));
    }
    else {
      console.log(`${facts.duration}s${facts.hasVideo ? ` · ${facts.width}×${facts.height} · ${facts.frameRate} fps` : ''}${facts.hasAudio ? ' · audio' : ''}`);
    }
    return;
  }
  if ((command === 'frames' || command === 'tile' || command === 'tiles') && !facts.hasVideo) {
    fail(`${file}: no video stream for ${command}`);
  }
  if (command === 'cut') {
    console.log(cut(file, facts, rest));
    return;
  }
  if (command === 'frames') {
    const target = resolve(option(rest, '--to') ?? fail('--to is required'));
    const entries = writeFrames(file, facts, rest, target);
    console.log(`${entries.length} frame(s) → ${target}`);
    return;
  }
  if (command === 'tile' || command === 'tiles') {
    const target = resolve(option(rest, '--to') ?? fail('--to is required'));
    const pages = command === 'tiles';
    writeGrids(file, facts, rest, target, pages);
    console.log(`${pages ? 'grid pages' : 'frame grid'} → ${target}`);
    return;
  }
  fail(`unknown command ${command}`);
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === HERE) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(`${TOOL}: ${error.message}`);
    process.exit(2);
  }
}
