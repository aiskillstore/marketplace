// Keeping media work in ffmpeg/ffprobe avoids a browser audio-capture path and a
// third-party renderer dependency.

import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, renameSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';

const FFMPEG = process.env.FFMPEG_PATH || 'ffmpeg';
const FFPROBE = process.env.FFPROBE_PATH || 'ffprobe';

export function ensureMediaTools() {
  for (const [name, command] of [
    ['ffmpeg', FFMPEG],
    ['ffprobe', FFPROBE],
  ]) {
    const result = spawnSync(command, ['-version'], { encoding: 'utf8' });
    if (result.error || result.status !== 0) {
      throw new Error(`${name} is required by the HTML local renderer but could not be run.`);
    }
  }
}

export function hasAudioStream(file) {
  const result = spawnSync(
    FFPROBE,
    ['-v', 'error', '-select_streams', 'a', '-show_entries', 'stream=codec_type', '-of', 'csv=p=0', file],
    { encoding: 'utf8' },
  );
  if (result.error || result.status !== 0) {
    throw new Error(`ffprobe could not read ${file}: ${(result.stderr || result.error?.message || '').trim()}`);
  }
  return result.stdout.trim().length > 0;
}

export async function encodeVideo({
  framesDir,
  fps,
  frames,
  duration,
  audioTracks,
  outputPath,
}) {
  mkdirSync(dirname(outputPath), { recursive: true });
  const partial = `${outputPath}.partial-${process.pid}.mp4`;
  const args = [
    '-y',
    '-loglevel',
    'error',
    '-framerate',
    String(fps),
    '-i',
    join(framesDir, 'frame-%05d.png'),
  ];
  for (const track of audioTracks) args.push('-i', track.path);

  if (audioTracks.length > 0) {
    const filter = audioFilter(audioTracks, duration);
    args.push(
      '-filter_complex',
      filter,
      '-map',
      '0:v:0',
      '-map',
      '[aout]',
      '-c:a',
      'aac',
      '-b:a',
      '192k',
    );
  } else {
    args.push('-an');
  }
  args.push(
    // Screenshots arrive as sRGB; the H.264 delivery is tagged BT.709 limited range.
    '-vf',
    'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p,setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=tv',
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    '20',
    '-r',
    String(fps),
    '-frames:v',
    String(frames),
    '-t',
    String(duration),
    '-movflags',
    '+faststart',
    partial,
  );

  try {
    await run(FFMPEG, args);
    renameSync(partial, outputPath);
  } finally {
    rmSync(partial, { force: true });
  }
}

function audioFilter(tracks, duration) {
  // Source audio can end before the scene; a short stream would make the delivered
  // audio timeline depend on the last source instead of the scene duration.
  const inputs = tracks.map((track, index) => {
    const input = index + 1;
    const delay = Math.round(track.start * 1000);
    const volume = track.volume ?? 1;
    const trim = track.duration ? `atrim=0:${track.duration},` : '';
    return {
      label: `a${index}`,
      value: `[${input}:a]${trim}volume=${volume},adelay=${delay}|${delay}[a${index}]`,
    };
  });
  const parts = inputs.map((input) => input.value);
  const labels = inputs.map((input) => `[${input.label}]`).join('');
  if (tracks.length === 1) {
    parts.push(`${labels}apad=whole_dur=${duration},atrim=0:${duration}[aout]`);
  } else {
    parts.push(`${labels}amix=inputs=${tracks.length}:duration=longest:dropout_transition=0,apad=whole_dur=${duration},atrim=0:${duration}[aout]`);
  }
  return parts.join(';');
}

function run(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';
    child.stderr.on('data', (chunk) => {
      if (stderr.length < 16_000) stderr += chunk.toString();
    });
    child.on('error', reject);
    child.on('exit', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg failed (status ${code}): ${stderr.trim()}`));
    });
  });
}
