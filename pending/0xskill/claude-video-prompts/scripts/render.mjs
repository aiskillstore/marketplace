#!/usr/bin/env node
// Lint, check and render a HyperFrames project to MP4, then verify the file, fit it under the size
// limit and write a contact sheet (one frame per second) to look at. When the project has sound.json,
// it also runs `sound.mjs verify` on the MP4. Zero dependencies; needs Node >= 22, FFmpeg/FFprobe on
// PATH and network access the first time npx fetches hyperframes.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, unlinkSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HYPERFRAMES = "hyperframes@0.9.33";
const QUALITIES = ["draft", "looks", "high"];

const HELP = `Usage: node scripts/render.mjs <project-dir> [options]

Runs, in order: hyperframes lint -> hyperframes check -> hyperframes render, then
probes the MP4 with ffprobe, re-encodes the video to fit --max-mb when it is larger
(the audio is copied as it is), writes a contact sheet PNG next to it (one frame per
second, six across) and, when the project has sound.json, runs
"sound.mjs verify <mp4> --project <project-dir>" and prints its table.

Options:
  --out <file>       output MP4. Default <project-dir>/renders/final.mp4
  --quality <q>      draft | looks | high. Default looks (draft is faster for reviews)
  --max-mb <n>       size limit in MB; a larger render is re-encoded to fit. Default 30
  --skip-check       skip the browser check (lint still runs)
  --help             show this help

Exit code 0 only when lint has no errors, check passes, the render succeeds, the file
fits the size limit and, with sound.json, the sound checks pass.`;

function fail(message) {
  console.error(`\nrender: ${message}`);
  process.exit(1);
}

function parseArgs(argv) {
  const options = { quality: "looks", "max-mb": "30", skipCheck: false };
  const rest = [];
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") return { help: true };
    if (arg === "--skip-check") options.skipCheck = true;
    else if (arg.startsWith("--")) {
      if (argv[i + 1] === undefined) fail(`${arg} needs a value`);
      options[arg.slice(2)] = argv[i + 1];
      i += 1;
    } else rest.push(arg);
  }
  if (rest.length !== 1) fail("give exactly one project folder (see --help)");
  return options.help ? options : { ...options, dir: resolve(rest[0]) };
}

// HYPERFRAMES_SKIP_SKILLS=1: this workflow does not use the CLI's own agent-skill installer,
// so the CLI should neither install nor nag about it.
const ENV = { ...process.env, HYPERFRAMES_SKIP_SKILLS: "1" };

function run(command, args, { capture = false } = {}) {
  const result = spawnSync(command, args, {
    env: ENV,
    encoding: "utf8",
    stdio: capture ? ["ignore", "pipe", "pipe"] : "inherit",
    maxBuffer: 64 * 1024 * 1024,
  });
  if (result.error) {
    if (result.error.code === "ENOENT") fail(`"${command}" was not found on PATH. ${installHint(command)}`);
    fail(`could not run ${command}: ${result.error.message}`);
  }
  return result;
}

function installHint(command) {
  if (command === "ffmpeg" || command === "ffprobe") {
    return "Install FFmpeg (macOS: brew install ffmpeg; Windows: winget install ffmpeg; Linux: your package manager).";
  }
  if (command === "npx") return "Install Node.js 22 or newer from https://nodejs.org.";
  return "";
}

function hyperframes(args, options) {
  return run("npx", ["--yes", HYPERFRAMES, ...args], options);
}

function checkEnvironment() {
  const major = Number(process.versions.node.split(".")[0]);
  if (major < 22) fail(`HyperFrames needs Node.js 22 or newer; this is ${process.version}.`);
  run("ffmpeg", ["-version"], { capture: true });
  run("ffprobe", ["-version"], { capture: true });
}

function lint(dir) {
  console.log(`\n== lint (${HYPERFRAMES})`);
  const result = hyperframes(["lint", dir, "--json"], { capture: true });
  const text = result.stdout.slice(result.stdout.indexOf("{"));
  let report;
  try {
    report = JSON.parse(text);
  } catch {
    process.stdout.write(result.stdout);
    process.stderr.write(result.stderr);
    fail("could not read the lint report (output above).");
  }
  const byCode = new Map();
  for (const finding of report.findings || []) {
    byCode.set(finding.code, [...(byCode.get(finding.code) || []), finding]);
  }
  for (const [code, findings] of byCode) {
    const first = findings[0];
    const level = first.severity === "error" ? "ERROR" : first.severity === "warning" ? "warn " : "info ";
    const ids = findings.map((finding) => finding.elementId).filter(Boolean);
    const where = ids.length > 0 ? ` [${ids.join(", ")}]` : "";
    console.log(`  ${level} ${code}${where}: ${first.message}`);
    if (first.fixHint) console.log(`        fix: ${first.fixHint}`);
  }
  console.log(`  ${report.errorCount ?? 0} error(s), ${report.warningCount ?? 0} warning(s)`);
  if ((report.errorCount ?? 0) > 0) fail("lint found errors; fix them before rendering.");
}

function probe(file) {
  const result = run(
    "ffprobe",
    ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height,r_frame_rate,codec_name:format=duration,size", "-of", "json", file],
    { capture: true },
  );
  if (result.status !== 0) fail(`ffprobe could not read ${file}: ${result.stderr.trim()}`);
  const data = JSON.parse(result.stdout);
  const stream = data.streams?.[0];
  if (!stream) fail(`${file} has no video stream`);
  const [num, den] = stream.r_frame_rate.split("/").map(Number);
  return {
    codec: stream.codec_name,
    width: stream.width,
    height: stream.height,
    fps: den ? num / den : num,
    duration: Number(data.format.duration),
    mb: Number(data.format.size) / (1024 * 1024),
  };
}

/* Frame numbers at 0 s, 1 s, 2 s … inside the film: frame 0 is the thumbnail players show. */
export function contactPicks(duration, fps) {
  const last = Math.max(0, Math.round(duration * fps) - 1);
  return Array.from({ length: Math.ceil(duration) }, (_, s) => Math.round(s * fps)).filter((n) => n <= last);
}

/* Video kb/s that keeps video + audio under maxMb with 8 % headroom; null when the audio alone is too big. */
export function fitBitrate({ maxMb, duration, audioKbps }) {
  const video = Math.floor((maxMb * 8 * 1024 * 0.92) / duration - audioKbps);
  return video >= 100 ? video : null;
}

/* Line numbers (1-based) that use a blur filter: CSS blur() or an SVG feGaussianBlur. */
export function blurUses(text) {
  return text
    .split("\n")
    .map((line, i) => (/blur\(|<feGaussianBlur/i.test(line) ? i + 1 : 0))
    .filter(Boolean);
}

/* HyperFrames captures a frame by screenshot instead of its fast path when a blur filter is on the
   page, for every frame; say so before the render instead of after a slow one. */
function warnBlur(dir) {
  for (const name of readdirSync(dir).filter((file) => file.endsWith(".html"))) {
    const lines = blurUses(readFileSync(join(dir, name), "utf8"));
    if (lines.length > 0) {
      console.log(`  warn  ${name}:${lines.join(",")} uses a blur filter: every frame falls back to screenshot capture`);
      console.log("        (several times slower). For a soft glow use a radial-gradient or a wide translucent stroke.");
    }
  }
}

function contactSheet(file, info) {
  const sheet = file.replace(/\.mp4$/i, "") + ".contact.png";
  const picks = contactPicks(info.duration, info.fps);
  const select = picks.map((n) => `eq(n\\,${n})`).join("+");
  const cols = Math.min(picks.length, 6);
  const rows = Math.ceil(picks.length / cols);
  const width = info.width >= info.height ? 480 : 270;
  const filter = `select='${select}',scale=${width}:-2,tile=${cols}x${rows}:padding=8:margin=8:color=white`;
  const result = run("ffmpeg", ["-v", "error", "-y", "-i", file, "-vf", filter, "-fps_mode", "passthrough", "-frames:v", "1", sheet], { capture: true });
  if (result.status !== 0) fail(`could not write the contact sheet: ${result.stderr.trim()}`);
  return `${sheet} (${picks.length} frames, one per second from 0 s, ${cols} across)`;
}

function audioKbps(file) {
  const result = run("ffprobe", ["-v", "error", "-select_streams", "a:0", "-show_entries", "stream=codec_name,bit_rate", "-of", "json", file], { capture: true });
  const stream = JSON.parse(result.stdout || "{}").streams?.[0];
  return stream ? { codec: stream.codec_name, kbps: Math.round(Number(stream.bit_rate || 192000) / 1000) } : null;
}

/* Re-encode the picture (H.264, two passes at a computed bitrate) and copy the audio untouched. */
function fitSize(file, info, maxMb, audio) {
  const kbps = fitBitrate({ maxMb, duration: info.duration, audioKbps: audio?.kbps ?? 0 });
  if (kbps === null) fail(`${maxMb} MB is too small for ${info.duration.toFixed(1)} s with its audio; raise --max-mb.`);
  console.log(`\n== fit: ${info.mb.toFixed(1)} MB is over ${maxMb} MB; re-encoding the video at ${kbps} kb/s`);
  const tmp = file.replace(/\.mp4$/i, "") + ".fit.mp4";
  const log = file.replace(/\.mp4$/i, "") + ".fit";
  const base = ["-v", "error", "-y", "-i", file, "-c:v", "libx264", "-preset", "slow", "-b:v", `${kbps}k`, "-pix_fmt", "yuv420p", "-passlogfile", log];
  if (run("ffmpeg", [...base, "-pass", "1", "-an", "-f", "mp4", process.platform === "win32" ? "NUL" : "/dev/null"], { capture: true }).status !== 0) fail("the size re-encode failed (pass 1).");
  const second = run("ffmpeg", [...base, "-pass", "2", ...(audio ? ["-c:a", "copy"] : ["-an"]), "-movflags", "+faststart", tmp], { capture: true });
  if (second.status !== 0) fail(`the size re-encode failed: ${second.stderr.trim()}`);
  for (const name of readdirSync(dirname(log))) if (name.startsWith(`${basename(log)}-`)) unlinkSync(join(dirname(log), name));
  renameSync(tmp, file);
  return probe(file);
}

function verifySound(dir, file) {
  if (!existsSync(join(dir, "sound.json"))) return true;
  console.log("\n== sound (sound.mjs verify)");
  const kit = join(dirname(fileURLToPath(import.meta.url)), "sound.mjs");
  return run(process.execPath, [kit, "verify", file, "--project", dir]).status === 0;
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    console.log(HELP);
    return;
  }
  if (!existsSync(join(options.dir, "index.html"))) fail(`${options.dir} has no index.html`);
  if (!QUALITIES.includes(options.quality)) fail(`--quality must be one of ${QUALITIES.join(", ")}`);
  const maxMb = Number(options["max-mb"]);
  if (!(maxMb > 0)) fail("--max-mb must be a positive number");
  const out = resolve(options.out || join(options.dir, "renders", "final.mp4"));
  mkdirSync(dirname(out), { recursive: true });

  checkEnvironment();
  lint(options.dir);
  warnBlur(options.dir);
  if (!options.skipCheck) {
    console.log("\n== check (browser: runtime, layout, motion, contrast)");
    if (hyperframes(["check", options.dir]).status !== 0) fail("check failed; read its report above.");
  }
  console.log(`\n== render (${options.quality}) -> ${out}`);
  const started = Date.now();
  const rendered = hyperframes(["render", options.dir, "--output", out, "--quality", options.quality, "--quiet"]);
  if (rendered.status !== 0 || !existsSync(out)) fail("render failed; read the output above.");
  const seconds = ((Date.now() - started) / 1000).toFixed(1);

  if (statSync(out).size === 0) fail("the MP4 is empty.");
  const audio = audioKbps(out);
  let info = probe(out);
  if (info.mb > maxMb) info = fitSize(out, info, maxMb, audio);
  const sheet = contactSheet(out, info);
  console.log("\n== result");
  console.log(`  file      ${out}`);
  console.log(`  video     ${info.codec} ${info.width}x${info.height} @ ${info.fps.toFixed(2)} fps, ${info.duration.toFixed(2)} s`);
  console.log(`  audio     ${audio ? `${audio.codec}, ${audio.kbps} kb/s` : "none (the composition plays no <audio>)"}`);
  console.log(`  size      ${info.mb.toFixed(2)} MB (limit ${maxMb} MB), rendered in ${seconds} s`);
  console.log(`  contact   ${sheet}`);
  if (info.mb > maxMb) fail(`the MP4 is still ${info.mb.toFixed(1)} MB after re-encoding; raise --max-mb or shorten it.`);
  if (!verifySound(options.dir, out)) fail("the sound checks failed; read the table above.");
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
