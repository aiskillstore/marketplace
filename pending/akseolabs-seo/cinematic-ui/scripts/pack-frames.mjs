#!/usr/bin/env node
// pack-frames.mjs — the lab's last step for rendered frames: a Blender (or any) shot folder → web assets.
// Input is a folder of numbered PNGs (0001.png …, what blender-shoot.py writes). Output, under <out>/<name>/:
//   w<width>/0001.webp …   a frame set per width (WebP, or AVIF with --format avif if this ffmpeg can encode it)
//   poster.webp            the money frame, widest width (reduced-motion still, <img> fallback, LCP)
//   scrub.webm | scrub.mp4 optional: every frame a keyframe, so a <video>'s currentTime can be scrubbed (--scrub)
//   manifest.json          what kit/sequence.js reads: frames, sizes with byte totals, poster, video, budget
//
//   node pack-frames.mjs assets/render/turn --out assets/frames [--widths 480,960] [--format webp|avif]
//        [--quality 80] [--poster 6] [--scrub [webm|mp4]] [--fps 24] [--budget 1.5] [--name turn]
//
// --widths    pixel widths to write (default: the source width). Small first: phones get the small set.
// --poster    which frame is the poster (1-based; default the middle one).
// --scrub     also encode a scrub video. WebM VP9 keeps alpha (default when the frames have alpha); MP4 H.264 does not.
// --budget    megabytes allowed for one frame set (default 1.5); a set over budget prints a warning and exits 0 —
//             the numbers are the point. Needs ffmpeg on PATH.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { parseArgs } from './lib.mjs';

const args = parseArgs(process.argv.slice(2), { quality: 80, fps: 24, budget: 1.5, format: 'webp', out: 'assets/frames' });
const input = args._[0];
if (!input) { console.error('usage: node pack-frames.mjs <shot-folder> --out assets/frames [--widths 480,960] [--format webp|avif] [--quality 80] [--poster n] [--scrub [webm|mp4]] [--fps 24] [--budget MB] [--name n]'); process.exit(1); }

const ffmpeg = (a, quiet = false) => {
  const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', ...a], { encoding: 'utf8' });
  if (r.error) throw new Error('ffmpeg not found on PATH');
  if (r.status !== 0 && !quiet) throw new Error(`ffmpeg: ${String(r.stderr).trim().split(/\r?\n/).pop()}`);
  return r.status === 0;
};
const size = (f) => fs.statSync(f).size;
const MB = (b) => (b / 1048576).toFixed(2);

const src = path.resolve(input);
const files = fs.readdirSync(src).filter((f) => /^\d+\.png$/i.test(f)).sort();
if (!files.length) { console.error(`No numbered PNG frames in ${src}`); process.exit(1); }
const digits = files[0].replace(/\.png$/i, '').length;
const pattern = path.join(src, `%0${digits}d.png`);
const first = fs.readFileSync(path.join(src, files[0]));            // PNG IHDR: width, height, colour type
const W = first.readUInt32BE(16), H = first.readUInt32BE(20), alpha = first[25] === 6 || first[25] === 4;
const name = String(args.name || path.basename(src));
const outDir = path.resolve(String(args.out), name);
const widths = (args.widths ? String(args.widths).split(',').map(Number) : [W]).filter((w) => w > 0 && w <= W).sort((a, b) => a - b);
if (!widths.length) widths.push(W);
let fmt = args.format === 'avif' ? 'avif' : 'webp';
if (fmt === 'avif' && alpha) { console.warn('AVIF with alpha is not reliable through ffmpeg (the alpha plane is dropped): using WebP, which keeps it. Use --format avif for opaque frames.'); fmt = 'webp'; }
const q = Number(args.quality);

if (fmt === 'avif') {
  const enc = spawnSync('ffmpeg', ['-hide_banner', '-encoders'], { encoding: 'utf8' }).stdout || '';
  if (!/libaom-av1|libsvtav1/.test(enc)) { console.error('This ffmpeg has no AV1 encoder; use --format webp.'); process.exit(1); }
}
const codec = (w) => fmt === 'webp'
  ? ['-c:v', 'libwebp', '-quality', String(q), '-compression_level', '6', '-pix_fmt', alpha ? 'yuva420p' : 'yuv420p']
  : ['-c:v', 'libaom-av1', '-still-picture', '1', '-crf', String(Math.round(63 - q * 0.45)), '-cpu-used', '6', '-pix_fmt', alpha ? 'yuva420p' : 'yuv420p'];

fs.mkdirSync(outDir, { recursive: true });
const manifest = { name, frames: files.length, fps: Number(args.fps), alpha, format: fmt, aspect: +(W / H).toFixed(5), sizes: [], poster: null, video: null, bytes: 0 };
let warned = false;

for (const w of widths) {
  const h = Math.round((W ? (H * w) / W : H) / 2) * 2;
  const dir = `w${w}`;
  fs.mkdirSync(path.join(outDir, dir), { recursive: true });
  if (fmt === 'webp') ffmpeg(['-framerate', String(args.fps), '-i', pattern, '-vf', `scale=${w}:-2:flags=lanczos`, ...codec(w), '-start_number', '1', path.join(outDir, dir, `%04d.${fmt}`)]);
  else files.forEach((f, i) => ffmpeg(['-i', path.join(src, f), '-vf', `scale=${w}:-2:flags=lanczos`, ...codec(w), path.join(outDir, dir, `${String(i + 1).padStart(4, '0')}.${fmt}`)])); // AVIF is a one-image muxer
  const bytes = files.reduce((s, _, i) => s + size(path.join(outDir, dir, `${String(i + 1).padStart(4, '0')}.${fmt}`)), 0);
  manifest.sizes.push({ width: w, height: h, dir, ext: fmt, bytes });
  manifest.bytes += bytes;
  const over = bytes > Number(args.budget) * 1048576;
  warned ||= over;
  console.log(`${dir}: ${files.length} frames, ${MB(bytes)} MB${over ? `  WARNING over the ${args.budget} MB budget: cut frames, drop a width, or lower --quality` : ''}`);
}

const wide = manifest.sizes[manifest.sizes.length - 1];
const pf = Math.min(files.length, Math.max(1, Number(args.poster) || Math.ceil(files.length / 2)));
const posterFile = path.join(outDir, 'poster.webp');
ffmpeg(['-i', path.join(src, files[pf - 1]), '-vf', `scale=${wide.width}:-2:flags=lanczos`, '-c:v', 'libwebp', '-quality', String(q), '-pix_fmt', alpha ? 'yuva420p' : 'yuv420p', posterFile]);
manifest.poster = { file: 'poster.webp', frame: pf, bytes: size(posterFile) };
console.log(`poster: frame ${pf}, ${MB(manifest.poster.bytes)} MB`);

if (args.scrub) {
  const kind = args.scrub === 'mp4' ? 'mp4' : (args.scrub === 'webm' || alpha ? 'webm' : 'mp4');
  const vfile = path.join(outDir, `scrub.${kind}`);
  const vf = `scale=${wide.width}:-2:flags=lanczos`;
  if (kind === 'webm') ffmpeg(['-framerate', String(args.fps), '-i', pattern, '-vf', vf, '-c:v', 'libvpx-vp9', '-pix_fmt', alpha ? 'yuva420p' : 'yuv420p', '-g', '1', '-b:v', '0', '-crf', '34', '-auto-alt-ref', '0', vfile]);
  else ffmpeg(['-framerate', String(args.fps), '-i', pattern, '-vf', `${vf},format=yuv420p`, '-c:v', 'libx264', '-preset', 'slow', '-crf', '30', '-g', '1', '-movflags', '+faststart', vfile]);
  manifest.video = { file: path.basename(vfile), bytes: size(vfile), keyframes: 'all', alpha: kind === 'webm' && alpha };
  console.log(`${path.basename(vfile)}: ${MB(manifest.video.bytes)} MB (every frame a keyframe${kind === 'mp4' && alpha ? '; MP4 drops alpha' : ''})`);
}

manifest.bytes += manifest.poster.bytes + (manifest.video?.bytes || 0);
manifest.budgetMB = Number(args.budget);
fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2));
console.log(`manifest: ${path.join(outDir, 'manifest.json')}  (${files.length} frames, ${MB(manifest.bytes)} MB in all)`);
if (warned) console.log('Over budget: a phone loads one width only; serve the small set to small screens, or shorten the sequence.');
