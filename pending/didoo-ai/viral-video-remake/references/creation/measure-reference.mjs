#!/usr/bin/env node
// measure-reference — measure a reference video's picture facts and write the plan's time skeleton.
//
//   node measure-reference.mjs measure <reference.mp4> --out FILE [--transcript FILE]
//   node measure-reference.mjs scaffold --measure FILE --segments <a-b,c-d,...> --out FILE
//                              [--duration SECONDS] [--fps N] [--aspect W:H] [--force]
//
// Why it exists. Stage 1 sizes each passage from the reference's cut-or-beat index and decides
// which shots move throughout. A hand-read index is memory: a plan for a 17-shot reference carried
// nine picture windows and none of its 16 cuts within ten frames. These are program facts.
//
// What it measures, and what it does not. Shots (hard cuts against a local baseline, same-camera
// jump cuts, still-card swaps, and gradual transitions), each boundary's type and transition span,
// their shares of the film, per-shot mean change (motion amount at about one fifteenth of a second),
// moving share, ground and palette, and — with --transcript — the words that fall in each shot. It
// does not read typography, caption style, camera rate, easing, or speech kind. A camera move can
// still look like a gradual transition, and a transition type is evidence rather than a reading of
// the effect; read the frames where a type or span decides a passage. The numbers are navigation
// and budget evidence, not ground truth. A variable-frame-rate source uses the container's average
// rate; the measured rate is evidence. The scaffold's plan rate comes from the project delivery
// policy (30 by default), and --fps chooses another legal project rate. This script does not decide
// what a shot shows. The measure file is didoo.ref-measure@2.
//
// scaffold writes the time skeleton of plan.json: timeline.frameRate/end, meta.contract/aspect,
// segments[].start/duration and windows[]. It does not invent title, language, resolution, turns,
// components or typography. A shot shorter than half a second merges into a neighbour because the
// plan rules refuse a picture window below ceil(frameRate/2) frames; the merged window's span is
// what check-plan-reference compares with the measured shots.
//
// Exit: 0 done; 2 usage, IO, probe or ffmpeg failure. No --strict: this is a tool, not a gate.
//
// Reads: the video; optional didoo.transcript@1 JSON (passages[].words[] or words[]); its local
// reference-shots detector. Invokes ffprobe and ffmpeg from PATH. No network.

import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { DEFAULT_FRAME_RATE, FRAME_RATES, isFrameRate } from './frame-rate-policy.mjs';
import { PLAN_CONTRACT_VERSION } from './plan-version.mjs';
import { detectReferenceShots } from './reference-shots.mjs';

const TOOL = 'measure-reference';
// The reference detector scales to 96 pixels wide, not to a 96px long edge; the same frames feed
// motion amount and palette.
const THUMB_WIDTH = 96;
const MOVING_FLOOR = 0.4; // levels of mean change per 1/15 s at which a picture counts as moving
const THROUGHOUT_SHARE = 0.6;
const STILL_SHARE = 0.1;

function usage(message) {
  if (message) console.error(`${TOOL}: ${message}`);
  console.error('usage: node measure-reference.mjs measure <reference.mp4> --out FILE [--transcript FILE]');
  console.error('       node measure-reference.mjs scaffold --measure FILE --segments <a-b,c-d,...> --out FILE [--duration SECONDS] [--fps N] [--aspect W:H] [--force]');
  process.exit(2);
}

function fail(message) {
  console.error(`${TOOL}: ${message}`);
  process.exit(2);
}

const round = (value, places) => Number(value.toFixed(places));

function parseRate(text) {
  if (typeof text === 'number') return text;
  if (typeof text !== 'string') return Number.NaN;
  const [num, den] = text.split('/').map(Number);
  if (Number.isFinite(num) && Number.isFinite(den) && den > 0) return num / den;
  const value = Number(text);
  return Number.isFinite(value) ? value : Number.NaN;
}

function aspectOf(width, height) {
  const gcd = (a, b) => (b === 0 ? a : gcd(b, a % b));
  const g = gcd(width, height);
  return `${width / g}:${height / g}`;
}

function probe(file) {
  const result = spawnSync('ffprobe', [
    '-v', 'error', '-show_entries',
    'stream=codec_type,width,height,avg_frame_rate,r_frame_rate:stream_side_data=rotation:stream_tags=rotate:format=duration',
    '-of', 'json', file,
  ], { encoding: 'utf8' });
  if (result.error) fail(`cannot run ffprobe: ${result.error.message}`);
  if (result.status !== 0) fail(`ffprobe failed for ${file}: ${(result.stderr || '').trim()}`);
  let parsed;
  try {
    parsed = JSON.parse(result.stdout);
  } catch (error) {
    fail(`ffprobe returned unreadable JSON for ${file}: ${error.message}`);
  }
  const streams = Array.isArray(parsed.streams) ? parsed.streams : [];
  const video = streams.find((stream) => stream.codec_type === 'video');
  if (!video) fail(`${file} has no video stream`);
  let width = Number(video.width);
  let height = Number(video.height);
  if (!(width >= 2 && height >= 2)) fail(`${file}: unusable picture size ${video.width}x${video.height}`);
  // Phone footage is often coded landscape and displayed portrait through a display matrix. ffmpeg
  // rotates it while decoding, so the probe's display dimensions are the ones the scale filter and
  // aspect ratio must use.
  const sideRotation = (video.side_data_list ?? []).find((entry) => entry && entry.rotation !== undefined)?.rotation;
  const rotation = Number(sideRotation ?? video.tags?.rotate ?? 0);
  if (Number.isFinite(rotation) && Math.abs(Math.round(rotation)) % 180 === 90) [width, height] = [height, width];
  const fps = parseRate(video.avg_frame_rate) || parseRate(video.r_frame_rate);
  if (!(fps > 0)) fail(`${file}: the frame rate could not be read`);
  return { width, height, fps, hasAudio: streams.some((stream) => stream.codec_type === 'audio') };
}

function grayOf(frame, width, height) {
  const gray = new Uint8Array(width * height);
  for (let p = 0, i = 0; p < gray.length; p += 1, i += 3) {
    gray[p] = Math.round(0.299 * frame[i] + 0.587 * frame[i + 1] + 0.114 * frame[i + 2]);
  }
  return gray;
}

function meanAbs(a, b) {
  let total = 0;
  for (let i = 0; i < a.length; i += 1) total += Math.abs(a[i] - b[i]);
  return total / a.length;
}

function mean(values) {
  let total = 0;
  for (let i = 0; i < values.length; i += 1) total += values[i];
  return values.length ? total / values.length : 0;
}

function stdOfGray(gray) {
  let total = 0;
  let square = 0;
  for (let i = 0; i < gray.length; i += 1) {
    total += gray[i];
    square += gray[i] * gray[i];
  }
  const center = total / gray.length;
  return Math.sqrt(Math.max(0, square / gray.length - center * center));
}

function hsvHistOf(frame, width, height) {
  const bins = new Uint32Array(256);
  const pixels = width * height;
  for (let p = 0; p < pixels; p += 1) {
    const i = p * 3;
    const r = frame[i];
    const g = frame[i + 1];
    const b = frame[i + 2];
    const high = Math.max(r, g, b);
    const low = Math.min(r, g, b);
    const delta = high - low;
    let hue = 0;
    if (delta !== 0) {
      if (high === r) hue = (g - b) / delta;
      else if (high === g) hue = 2 + (b - r) / delta;
      else hue = 4 + (r - g) / delta;
      hue *= 60;
      if (hue < 0) hue += 360;
    }
    const h = hue / 2;
    const s = high === 0 ? 0 : 255 * delta / high;
    const v = high;
    const hb = Math.min(15, Math.floor(h / 180 * 16));
    const sb = Math.min(3, Math.floor(s / 256 * 4));
    const vb = Math.min(3, Math.floor(v / 256 * 4));
    bins[(hb * 4 + sb) * 4 + vb] += 1;
  }
  const hist = new Float64Array(256);
  for (let i = 0; i < 256; i += 1) hist[i] = bins[i] / Math.max(1, pixels);
  return hist;
}

function bhattacharyya(a, b) {
  let overlap = 0;
  for (let i = 0; i < a.length; i += 1) overlap += Math.sqrt(a[i] * b[i]);
  return Math.sqrt(Math.max(0, 1 - overlap));
}

// A flash can cross a colour cut whose grey value is close to the old shot. Keep a small spatial
// colour key so the detector can tell a returning flash from that cut.
function colorKeyOf(frame, width, height) {
  const widthKey = 16;
  const heightKey = 9;
  const out = new Uint8Array(widthKey * heightKey * 3);
  for (let y = 0; y < heightKey; y += 1) {
    const sy = Math.min(height - 1, Math.floor((y + 0.5) * height / heightKey));
    for (let x = 0; x < widthKey; x += 1) {
      const sx = Math.min(width - 1, Math.floor((x + 0.5) * width / widthKey));
      const at = (sy * width + sx) * 3;
      const to = (y * widthKey + x) * 3;
      out[to] = frame[at];
      out[to + 1] = frame[at + 1];
      out[to + 2] = frame[at + 2];
    }
  }
  return out;
}

function readTranscriptWords(path) {
  let parsed;
  try {
    parsed = JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    fail(`cannot read transcript ${path}: ${error.message}`);
  }
  const words = [];
  const add = (list) => {
    if (!Array.isArray(list)) return;
    for (const word of list) {
      const at = Number(word?.start_seconds ?? word?.start ?? word?.time);
      if (Number.isFinite(at)) words.push(at);
    }
  };
  if (Array.isArray(parsed.passages)) for (const passage of parsed.passages) add(passage?.words);
  add(parsed.words);
  if (words.length === 0 && !Array.isArray(parsed.passages) && !Array.isArray(parsed.words)) {
    fail(`${path}: no passages[].words[] or words[] with start_seconds`);
  }
  return words;
}

function decode(file, info) {
  const { width, height, fps } = info;
  const thumbWidth = Math.max(2, Math.min(THUMB_WIDTH, width)) & ~1;
  const thumbHeight = Math.max(2, Math.round(height * thumbWidth / width)) & ~1;
  const frameBytes = thumbWidth * thumbHeight * 3;
  const step = Math.max(1, Math.round(fps / 15));
  const amountScale = fps / (15 * step);
  const paletteEvery = Math.max(1, Math.round(fps / 2));
  const full = new Float64Array(4096);
  const border = new Float64Array(4096);
  const fullRgb = new Float64Array(4096 * 3);
  const borderRgb = new Float64Array(4096 * 3);
  const signals = {
    frames: 0, width: thumbWidth, height: thumbHeight,
    pix: [], hist: [], chg: [], luma: [], std: [], thumbs: [], colors: [], stepMean: [],
  };
  const ring = [];
  let previousGray;
  let previousFrame;
  let previousHist;
  let previousStd;
  let frames = 0;
  let pending = Buffer.alloc(0);

  const palette = () => {
    const summarize = (counts, sums) => {
      let total = 0;
      for (const count of counts) total += count;
      const out = [];
      const order = Array.from(counts.keys()).filter((bin) => counts[bin] > 0)
        .sort((a, b) => counts[b] - counts[a] || a - b);
      for (const bin of order) {
        const share = counts[bin] / total;
        if (share < 0.02) break;
        const rgb = [0, 1, 2].map((c) => Math.round(sums[bin * 3 + c] / counts[bin]));
        out.push({ hex: `#${rgb.map((v) => v.toString(16).padStart(2, '0')).join('')}`, share: round(share, 3) });
      }
      return out.slice(0, 6);
    };
    return { colors: summarize(full, fullRgb), ground: summarize(border, borderRgb) };
  };

  const remember = (frame) => {
    const gray = grayOf(frame, thumbWidth, thumbHeight);
    const std = stdOfGray(gray);
    const hist = hsvHistOf(frame, thumbWidth, thumbHeight);
    const color = colorKeyOf(frame, thumbWidth, thumbHeight);
    let pix = 0;
    let chg = 0;
    let histAdj = 0;
    const luma = mean(gray);
    if (frames > 0) {
      pix = meanAbs(previousGray, gray) / 255;
      histAdj = bhattacharyya(previousHist, hist);
      let changed = 0;
      const threshold = Math.max(6, 0.35 * Math.min(std, previousStd));
      if (std < 8 || previousStd < 8) {
        for (let p = 0; p < gray.length; p += 1) {
          const at = p * 3;
          if (Math.max(
            Math.abs(frame[at] - previousFrame[at]),
            Math.abs(frame[at + 1] - previousFrame[at + 1]),
            Math.abs(frame[at + 2] - previousFrame[at + 2]),
          ) > threshold) changed += 1;
        }
      } else {
        for (let p = 0; p < gray.length; p += 1) {
          if (Math.abs(gray[p] - previousGray[p]) > threshold) changed += 1;
        }
      }
      chg = changed / gray.length;
    }
    previousGray = gray;
    previousFrame = frame;
    previousHist = hist;
    previousStd = std;
    signals.frames += 1;
    signals.pix.push(pix);
    signals.hist.push(histAdj);
    signals.chg.push(chg);
    signals.luma.push(luma);
    signals.std.push(std);
    signals.thumbs.push(gray);
    signals.colors.push(color);
    signals.stepMean.push(0);

    ring.push(gray);
    if (ring.length > step + 1) ring.shift();
    if (frames >= step) signals.stepMean[frames] = meanAbs(ring[0], gray) * amountScale;

    if (frames % paletteEvery === 0) {
      for (let y = 0; y < thumbHeight; y += 1) {
        for (let x = 0; x < thumbWidth; x += 1) {
          const i = (y * thumbWidth + x) * 3;
          const r = frame[i]; const g = frame[i + 1]; const b = frame[i + 2];
          const bin = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
          full[bin] += 1;
          fullRgb[bin * 3] += r; fullRgb[bin * 3 + 1] += g; fullRgb[bin * 3 + 2] += b;
          if (x === 0 || y === 0 || x === thumbWidth - 1 || y === thumbHeight - 1) {
            border[bin] += 1;
            borderRgb[bin * 3] += r; borderRgb[bin * 3 + 1] += g; borderRgb[bin * 3 + 2] += b;
          }
        }
      }
    }
    frames += 1;
  };

  return new Promise((resolveDeferred, rejectDeferred) => {
    const ffmpeg = spawn('ffmpeg', [
      '-v', 'error', '-i', file, '-map', '0:v:0', '-an', '-sn',
      '-vf', `scale=${thumbWidth}:${thumbHeight}:flags=area`,
      '-pix_fmt', 'rgb24', '-fps_mode', 'passthrough', '-f', 'rawvideo', 'pipe:1',
    ], { stdio: ['ignore', 'pipe', 'pipe'] });
    let stderr = '';
    ffmpeg.stderr.on('data', (chunk) => { stderr += chunk; });
    ffmpeg.on('error', (error) => rejectDeferred(new Error(`cannot run ffmpeg: ${error.message}`)));
    ffmpeg.stdout.on('data', (chunk) => {
      pending = pending.length === 0 ? chunk : Buffer.concat([pending, chunk]);
      let offset = 0;
      while (pending.length - offset >= frameBytes) {
        remember(pending.subarray(offset, offset + frameBytes));
        offset += frameBytes;
      }
      if (offset > 0) pending = Buffer.from(pending.subarray(offset));
    });
    ffmpeg.on('close', (code) => {
      if (code !== 0) {
        rejectDeferred(new Error(`ffmpeg could not decode ${file}: ${stderr.trim().split('\n').slice(-2).join(' | ')}`));
        return;
      }
      if (pending.length !== 0) {
        rejectDeferred(new Error(`ffmpeg returned ${pending.length} trailing bytes that are not a whole frame`));
        return;
      }
      if (frames === 0) {
        rejectDeferred(new Error(`ffmpeg decoded no frames from ${file}`));
        return;
      }
      resolveDeferred({ signals, frames, palette: palette() });
    });
  });
}

function activityOf(movingShare, earlyMoveShare, pairs) {
  if (pairs === 0) return 'unknown';
  if (movingShare >= THROUGHOUT_SHARE) return 'moves-throughout';
  if (movingShare < STILL_SHARE) return 'still';
  if (earlyMoveShare >= 0.75) return 'enters-then-holds';
  return 'moves-in-parts';
}

async function measureCommand(argv) {
  let file;
  let out;
  let transcript;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--out' || arg === '--transcript') {
      const value = argv[i + 1];
      if (value === undefined || value.startsWith('--')) usage(`${arg} needs a value`);
      if (arg === '--out') out = value; else transcript = value;
      i += 1;
    } else if (arg.startsWith('--out=')) out = arg.slice('--out='.length);
    else if (arg.startsWith('--transcript=')) transcript = arg.slice('--transcript='.length);
    else if (arg.startsWith('-')) usage(`unknown option ${arg}`);
    else if (file !== undefined) usage('one reference video only');
    else file = arg;
  }
  if (file === undefined) usage('a reference video is required');
  if (out === undefined) usage('--out <file> is required'); // keep stdout for humans
  if (!existsSync(file)) fail(`reference video not found: ${file}`);
  if (transcript !== undefined && !existsSync(transcript)) fail(`transcript not found: ${transcript}`);

  const info = probe(file);
  let decoded;
  try {
    decoded = await decode(file, info);
  } catch (error) {
    fail(error.message);
  }
  const { signals, frames, palette } = decoded;
  const { stepMean } = signals;
  const step = Math.max(1, Math.round(info.fps / 15));
  const detected = detectReferenceShots(signals, info.fps);
  const boundaries = detected.boundaries;
  const starts = detected.shots.map((shot) => shot.start);
  const ends = detected.shots.map((shot) => shot.end);
  const words = transcript === undefined ? undefined : readTranscriptWords(transcript);
  const durationSeconds = frames / info.fps;

  const shots = starts.map((start, index) => {
    const end = ends[index];
    const length = end - start;
    const values = [];
    for (let i = start + step; i < end; i += 1) values.push(stepMean[i]);
    let amount = 0;
    let movingShare = 0;
    let activity = 'unknown';
    if (values.length > 0) {
      amount = values.reduce((a, b) => a + b, 0) / values.length;
      const moving = values.filter((v) => v >= MOVING_FLOOR);
      movingShare = moving.length / values.length;
      const early = moving.filter((_, k) => (k * step) < 0.4 * length).length;
      activity = activityOf(movingShare, moving.length ? early / moving.length : 0, values.length);
    }
    const shot = {
      shot: index + 1,
      start,
      end,
      frames: length,
      seconds: round(length / info.fps, 4),
      share: round(length / frames, 4),
      motion: { amount: round(amount, 2), movingShare: round(movingShare, 2), activity },
    };
    if (words !== undefined) {
      shot.words = words.filter((at) => at >= start / info.fps && at < end / info.fps).length;
    }
    return shot;
  });

  const ground = palette.ground[0]?.hex;
  if (ground === undefined) fail('no border colour could be sampled');
  const result = {
    format: 'didoo.ref-measure@2',
    video: {
      file: basename(file),
      width: info.width,
      height: info.height,
      fps: round(info.fps, 3),
      frameRate: Math.round(info.fps),
      frames,
      durationSeconds: round(durationSeconds, 4),
      aspect: aspectOf(info.width, info.height),
      hasAudio: info.hasAudio,
    },
    shots,
    boundaries,
    palette: palette.colors,
    ground,
  };
  if (words !== undefined) {
    result.speech = {
      words: words.length,
      wordsPerSecond: round(words.length / durationSeconds, 3),
    };
  }

  mkdirSync(dirname(resolve(out)), { recursive: true });
  writeFileSync(out, `${JSON.stringify(result, null, 2)}\n`);
  console.log(`${TOOL}: ${frames} frames at ${round(info.fps, 3)} fps → ${shots.length} shot(s), written to ${out}`);
  if (boundaries.length > 0) {
    console.log(`  boundaries at frames ${boundaries.map((boundary) => `${boundary.frame}:${boundary.type}`).join(', ')}`);
  }
  if (words !== undefined) console.log(`  speech ${words.length} words, ${result.speech.wordsPerSecond} words/s`);
}

function parseGroups(spec, shotCount) {
  const ranges = [];
  let expected = 1;
  for (const piece of String(spec).split(',')) {
    const match = /^(\d+)(?:\s*-\s*(\d+))?$/.exec(piece.trim());
    if (!match) fail(`--segments: "${piece}" is not a shot range`);
    const first = Number(match[1]);
    const last = match[2] === undefined ? first : Number(match[2]);
    if (first !== expected) fail(`--segments must cover shots 1..${shotCount} in order without gaps; expected shot ${expected}, got ${piece}`);
    if (last < first || last > shotCount) fail(`--segments: ${piece} is outside 1..${shotCount}`);
    ranges.push([first, last]);
    expected = last + 1;
  }
  if (expected !== shotCount + 1) fail(`--segments must cover every measured shot 1..${shotCount}`);
  return ranges;
}

function scaffoldCommand(argv) {
  const options = { force: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--force') { options.force = true; continue; }
    if (arg.startsWith('--')) {
      const name = arg.split('=')[0].slice(2);
      if (!['measure', 'segments', 'out', 'duration', 'fps', 'aspect'].includes(name)) usage(`unknown option ${arg.split('=')[0]}`);
      const value = arg.includes('=') ? arg.slice(arg.indexOf('=') + 1) : argv[i += 1];
      if (value === undefined || (value.startsWith('--') && !arg.includes('='))) usage(`${arg.split('=')[0]} needs a value`);
      options[name] = value;
      continue;
    }
    usage(`unexpected argument ${arg}`);
  }
  if (options.measure === undefined) usage('scaffold needs --measure <evidence/ref-measure.json>');
  if (options.segments === undefined) usage('scaffold needs --segments "1-3,4-7,..." (which measured shots form one argument passage)');
  if (options.out === undefined) usage('scaffold needs --out plan.json');
  if (existsSync(options.out) && !options.force) fail(`${options.out} already exists; pass --force to replace it`);
  if (!existsSync(options.measure)) fail(`measure file not found: ${options.measure}`);
  let measure;
  try {
    measure = JSON.parse(readFileSync(options.measure, 'utf8'));
  } catch (error) {
    fail(`cannot read measure file ${options.measure}: ${error.message}`);
  }
  if (measure?.format !== 'didoo.ref-measure@2' || !measure.video || !Array.isArray(measure.shots) || measure.shots.length === 0) {
    fail(`${options.measure} is not a didoo.ref-measure@2 file with shots; measure the reference again`);
  }
  const source = measure.video;
  if (!(source.frames > 0) || !(source.frameRate > 0) || !(source.durationSeconds > 0)) fail(`${options.measure}: video facts are incomplete`);
  const fps = options.fps === undefined ? DEFAULT_FRAME_RATE : positiveNumber(options.fps, '--fps');
  if (!isFrameRate(fps)) fail(`--fps must be one of ${FRAME_RATES.join(', ')}`);
  const duration = options.duration === undefined ? source.durationSeconds : positiveNumber(options.duration, '--duration');
  if (!(duration > 0)) fail('--duration must be positive seconds');
  const endFrames = Math.round(duration * fps);
  if (endFrames < fps) fail(`a plan of ${endFrames} frame(s) at ${fps} fps cannot hold a one-second passage`);
  const groups = parseGroups(options.segments, measure.shots.length);

  // Target starts come from the measured frame boundaries, scaled to the requested span and rate.
  const target = measure.shots.map((shot) => ({
    shot: shot.shot,
    start: Math.round(shot.start / source.frames * endFrames),
    end: Math.round(shot.end / source.frames * endFrames),
  }));
  target[0].start = 0;
  target[target.length - 1].end = endFrames;
  for (const t of target) if (!(t.end > t.start)) fail(`shot ${t.shot} rounds to an empty span at ${fps} fps; raise --fps or --duration`);
  const buckets = target.map((t) => ({ first: t.shot, last: t.shot, start: t.start, end: t.end }));
  const minimum = Math.ceil(fps / 2);
  for (;;) {
    const index = buckets.findIndex((bucket) => bucket.end - bucket.start < minimum);
    if (index < 0) break;
    if (buckets.length === 1) fail(`the film's single shot is ${buckets[0].end - buckets[0].start} frame(s); a picture window needs at least ${minimum}`);
    if (index > 0) {
      buckets[index - 1].last = buckets[index].last;
      buckets[index - 1].end = buckets[index].end;
      buckets.splice(index, 1);
    } else {
      buckets[1].first = buckets[0].first;
      buckets[1].start = buckets[0].start;
      buckets.splice(0, 1);
    }
  }
  const merged = buckets.filter((bucket) => bucket.last !== bucket.first)
    .map((bucket) => ({ shots: [bucket.first, bucket.last], windowFrames: bucket.end - bucket.start, needed: minimum }));
  const bucketStarts = new Set(buckets.map((bucket) => bucket.first));
  for (const [first] of groups.slice(1)) {
    if (!bucketStarts.has(first)) {
      fail(`--segments starts a passage at shot ${first}, which was merged into a neighbour to meet the ${minimum}-frame picture-window floor; start the passage at a window start instead (${[...bucketStarts].join(', ')})`);
    }
  }
  const segmentDefs = groups.map(([first, last], index) => {
    const members = buckets.filter((bucket) => bucket.first >= first && bucket.last <= last);
    if (members.length === 0) fail(`passage ${index + 1} (shots ${first}-${last}) has no window start after merging short shots`);
    const start = members[0].start;
    const end = members[members.length - 1].end;
    if (end - start < fps) fail(`passage ${index + 1} (shots ${first}-${last}) is ${end - start} frame(s); a segment lasts at least one second (${fps} frames)`);
    return { first, last, start, end, members };
  });
  if (segmentDefs[0].start !== 0 || segmentDefs[segmentDefs.length - 1].end !== endFrames) {
    fail('--segments does not span the whole film'); // parseGroups guarantees shot coverage; this guards rounding
  }
  const segOfShot = new Map();
  segmentDefs.forEach((segment, index) => {
    for (const bucket of segment.members) for (let s = bucket.first; s <= bucket.last; s += 1) segOfShot.set(s, index);
    for (let s = segment.first; s <= segment.last; s += 1) {
      if (segOfShot.get(s) !== index) fail(`passage ${index + 1} starts inside a merged window (shot ${s})`);
    }
  });

  const sec = (frames) => round(frames / fps, 2);
  const segId = (index) => `seg-${index + 1}`;
  const segments = segmentDefs.map((segment, index) => ({
    id: segId(index),
    name: `Passage ${index + 1}`,
    start: { frames: segment.start, seconds: sec(segment.start) },
    duration: { frames: segment.end - segment.start, seconds: sec(segment.end - segment.start) },
  }));
  const windows = [];
  segmentDefs.forEach((segment, index) => {
    for (const bucket of segment.members) {
      const from = bucket.start - segment.start;
      const to = bucket.end - segment.start;
      windows.push({
        id: `shot-${String(bucket.first).padStart(2, '0')}`,
        from: { segment: segId(index), start: { frames: from, seconds: sec(from) } },
        to: { segment: segId(index), start: { frames: to, seconds: sec(to) } },
      });
    }
  });
  const aspect = options.aspect === undefined ? source.aspect : String(options.aspect);
  if (!/^\d+(?:\.\d+)?\s*[:/]\s*\d+(?:\.\d+)?$/.test(aspect) || aspect.split(/[:/]/).some((part) => !(Number(part.trim()) > 0))) {
    fail(`--aspect "${aspect}" is not a ratio of two positive numbers`);
  }
  const plan = {
    meta: { contract: PLAN_CONTRACT_VERSION, aspect },
    timeline: { frameRate: fps, end: { frames: endFrames, seconds: sec(endFrames) } },
    segments,
    windows,
  };
  mkdirSync(dirname(resolve(options.out)), { recursive: true });
  writeFileSync(options.out, `${JSON.stringify(plan, null, 2)}\n`);
  const summary = {
    ok: true, out: options.out, frameRate: fps, endFrames,
    endSeconds: sec(endFrames), segments: segments.length, windows: windows.length, merged,
  };
  console.log(JSON.stringify(summary));
  if (merged.length > 0) {
    console.error(`${TOOL}: merged short shots into a neighbour: ${merged.map((m) => `${m.shots[0]}-${m.shots[1]}`).join(', ')} (picture windows need ${minimum} frames)`);
  }
}

function positiveNumber(text, name) {
  const value = Number(text);
  if (!Number.isFinite(value) || !(value > 0)) fail(`${name} needs a positive number, got "${text}"`);
  return value;
}
const [command, ...rest] = process.argv.slice(2);
if (command === 'measure') await measureCommand(rest);
else if (command === 'scaffold') scaffoldCommand(rest);
else if (command === undefined || command === '--help' || command === '-h') usage();
else usage(`unknown command "${command}" (measure | scaffold)`);
