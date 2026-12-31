#!/usr/bin/env node
// Turns a Shorts clip plan (JSON) into a shell script of FFmpeg commands that cut vertical
// 1080x1920 clips from the long video, plus one re-timed .srt per clip when a transcript is
// given (or only the captions, with --captions-only). Zero dependencies, Node >= 18.
// Run with --help for usage.

import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, isAbsolute, join, relative, resolve } from "node:path";
import { parseArgs } from "node:util";

import { formatTime, parseTranscript, toSeconds } from "./parse-transcript.mjs";

const HELP = `Usage: node cut-commands.mjs <shorts-plan.json> --source <long-video.mp4> [options]
       node cut-commands.mjs <shorts-plan.json> --captions-only --transcript <captions.srt>

Writes <out-dir>/cut-clips.sh and, with --transcript, <out-dir>/<id>.srt captions
re-timed to start at 0 for each clip. The script names the video once (SRC=... at the
top; a relative --source is stored relative to the script's folder, so the folder can be
moved as a whole) and writes the clips next to itself as <id>.mp4 (1080x1920, H.264/AAC):
  sh <out-dir>/cut-clips.sh                     uses the video named in the script
  sh <out-dir>/cut-clips.sh /other/video.mp4    uses another copy of the video
With --captions-only, only the .srt files are written (for cutting in your own editor).

shorts-plan.json:
  { "clips": [
      { "id": "01-hook-name", "title": "...",
        "ranges": [["00:03:12.4", "00:03:41.0"], ["00:03:55.2", "00:04:08.9"]],
        "layout": "crop", "cropX": 0.5 } ] }
  "ranges" are played in the order listed (jump cuts; listing a later range first
  opens the clip on its payoff). A clip may use "start"/"end" instead of "ranges".
  Times: "hh:mm:ss.s", "mm:ss.s" or a number of seconds.
  "layout" (optional) overrides --layout for that clip.
  "cropX" (0 = left edge, 0.5 = centre, 1 = right edge) picks the 9:16 window for crop.
  Other fields (title, hook, ...) are ignored by this script.

Checks: every range ends after it starts; a clip is at most 180 s (the Shorts maximum).
Warns when a clip is over 60 s (Content ID rule), when its ranges overlap, and (with
--transcript) when a range ends after the last caption or holds no captions.

Options:
  --source FILE      the long video (required unless --captions-only)
  --transcript FILE  .srt/.vtt/.sbv/.txt to cut per-clip captions from
  --captions-only    write only the per-clip .srt files (needs --transcript, no --source)
  --layout L         crop (default): fill 9:16 by cropping a landscape video
                     blur: whole frame centred over a blurred copy of itself
                     none: keep the frame as is (for footage that is already vertical)
  --out-dir DIR      where to write the script, captions and clips (default: shorts)
  --crf N            x264 quality, lower is better (default 20)
  --help             show this help

Requires FFmpeg on the machine that runs cut-clips.sh (https://ffmpeg.org/download.html).`;

const SHORTS_MAX_SECONDS = 180;
const CONTENT_ID_NOTE_SECONDS = 60;
const SIZE = { w: 1080, h: 1920 };
const LAYOUTS = ["crop", "blur", "none"];

const shellQuote = (value) => `'${String(value).replace(/'/g, `'\\''`)}'`;
const fixed = (value) => Number(value.toFixed(3));

function seconds(value) {
  if (typeof value === "number") return value >= 0 ? value : Number.NaN;
  return typeof value === "string" ? toSeconds(value) : Number.NaN;
}

export function clipRanges(clip) {
  const raw = Array.isArray(clip.ranges) ? clip.ranges : [[clip.start, clip.end]];
  return raw.map((pair) => (Array.isArray(pair) && pair.length === 2 ? { start: seconds(pair[0]), end: seconds(pair[1]) } : { start: Number.NaN, end: Number.NaN }));
}

const clipLength = (ranges) => ranges.reduce((sum, r) => sum + (r.end - r.start), 0);

function overlaps(ranges) {
  const found = [];
  ranges.forEach((a, i) =>
    ranges.slice(i + 1).forEach((b, j) => {
      const shared = Math.min(a.end, b.end) - Math.max(a.start, b.start);
      if (shared > 0) found.push(`ranges ${i + 1} and ${i + j + 2} overlap by ${shared.toFixed(1)}s, so those words play twice`);
    }),
  );
  return found;
}

function checkClip(clip, label) {
  const problems = [];
  const warnings = [];
  if (!clip.id || !/^[A-Za-z0-9._-]+$/.test(clip.id)) problems.push(`${label}: "id" must use letters, digits, ".", "_" or "-"`);
  if (Array.isArray(clip.ranges) && clip.ranges.length === 0) problems.push(`${label}: "ranges" is empty`);
  const ranges = clipRanges(clip);
  ranges.forEach((range, i) => {
    if (!Number.isFinite(range.start) || !Number.isFinite(range.end)) problems.push(`${label}: range ${i + 1} has a missing or malformed time`);
    else if (range.end <= range.start) problems.push(`${label}: range ${i + 1} ends before it starts`);
  });
  if (clip.layout !== undefined && !LAYOUTS.includes(clip.layout)) problems.push(`${label}: "layout" must be "crop", "blur" or "none"`);
  if (clip.cropX !== undefined && !(clip.cropX >= 0 && clip.cropX <= 1)) problems.push(`${label}: cropX must be between 0 and 1`);
  if (problems.length > 0) return { problems, warnings };
  const total = clipLength(ranges);
  if (total > SHORTS_MAX_SECONDS) problems.push(`${label}: ${total.toFixed(1)}s; a Short can be at most ${SHORTS_MAX_SECONDS}s`);
  else if (total > CONTENT_ID_NOTE_SECONDS) {
    warnings.push(`${label}: ${total.toFixed(1)}s; Shorts over 1 minute with an active Content ID claim are blocked, so keep claimed music out`);
  }
  overlaps(ranges).forEach((note) => warnings.push(`${label}: ${note} (fine for a cold-open tease, otherwise fix the times)`));
  return { problems, warnings };
}

export function validatePlan(plan) {
  if (!plan || !Array.isArray(plan.clips) || plan.clips.length === 0) {
    return { problems: ['the plan needs a non-empty "clips" array'], warnings: [] };
  }
  const ids = plan.clips.map((clip) => clip?.id);
  return plan.clips.reduce(
    (result, clip, index) => {
      const label = `clip ${index + 1}${clip?.id ? ` (${clip.id})` : ""}`;
      const checked = clip && typeof clip === "object" ? checkClip(clip, label) : { problems: [`${label}: must be an object`], warnings: [] };
      const duplicate = clip?.id && ids.indexOf(clip.id) !== index ? [`${label}: duplicate id`] : [];
      return { problems: [...result.problems, ...checked.problems, ...duplicate], warnings: [...result.warnings, ...checked.warnings] };
    },
    { problems: [], warnings: [] },
  );
}

function frameFilter(layout, cropX) {
  const { w, h } = SIZE;
  if (layout === "none") return `scale=${w}:${h}:force_original_aspect_ratio=decrease,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2,setsar=1`;
  if (layout === "blur") {
    return `split=2[bg][fg];[bg]scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},boxblur=20:2[bgb];[fg]scale=${w}:-2[fgs];[bgb][fgs]overlay=(W-w)/2:(H-h)/2,setsar=1`;
  }
  return `crop=ih*9/16:ih:(iw-ih*9/16)*${cropX}:0,scale=${w}:${h},setsar=1`;
}

/** One FFmpeg command for a clip: input-seek to the first range, trim + concat the rest. */
export function commandFor(clip, { layout, crf }) {
  const ranges = clipRanges(clip);
  const offset = Math.max(0, Math.min(...ranges.map((r) => r.start)) - 1);
  const span = Math.max(...ranges.map((r) => r.end)) - offset + 1;
  const parts = ranges.map((r, i) => {
    const s = fixed(r.start - offset);
    const e = fixed(r.end - offset);
    return `[0:v]trim=start=${s}:end=${e},setpts=PTS-STARTPTS[v${i}];[0:a]atrim=start=${s}:end=${e},asetpts=PTS-STARTPTS[a${i}]`;
  });
  const inputs = ranges.map((_, i) => `[v${i}][a${i}]`).join("");
  const graph = [
    ...parts,
    `${inputs}concat=n=${ranges.length}:v=1:a=1[vc][ac]`,
    `[vc]${frameFilter(clip.layout ?? layout, clip.cropX ?? 0.5)}[v]`,
  ].join(";");
  return [
    "ffmpeg -hide_banner -loglevel error -y",
    `-ss ${fixed(offset)} -t ${fixed(span)} -i "$SRC"`,
    `-filter_complex ${shellQuote(graph)}`,
    `-map '[v]' -map '[ac]' -c:v libx264 -preset medium -crf ${crf} -pix_fmt yuv420p`,
    `-c:a aac -b:a 160k -movflags +faststart "$OUT"/${shellQuote(`${clip.id}.mp4`)}`,
  ].join(" \\\n  ");
}

/** Captions for one clip: the cues inside its ranges, shifted so the clip starts at 0. */
export function clipSrt(clip, cues) {
  const out = [];
  let elapsed = 0;
  for (const range of clipRanges(clip)) {
    for (const cue of cues) {
      const start = Math.max(cue.start, range.start);
      const end = Math.min(cue.end, range.end);
      if (end - start >= 0.2) out.push({ start: elapsed + start - range.start, end: elapsed + end - range.start, text: cue.text });
    }
    elapsed += range.end - range.start;
  }
  const stamp = (t) => formatTime(t, 3).replace(".", ",");
  return out.map((c, i) => `${i + 1}\n${stamp(c.start)} --> ${stamp(c.end)}\n${c.text}\n`).join("\n");
}

/** Shell expression for the default video: relative to the script's folder, or absolute. */
function sourceExpression(source, outDir) {
  if (isAbsolute(source)) return shellQuote(source);
  return `"$OUT"/${shellQuote(relative(resolve(outDir), resolve(source)))}`;
}

function cutScript(plan, options) {
  return [
    "#!/bin/sh",
    `# Cuts ${plan.clips.length} vertical Shorts from ${basename(options.source)}. Needs FFmpeg.`,
    "# Usage: sh cut-clips.sh [video]   (without [video] it uses SRC below; clips go next to this script)",
    "set -eu",
    'OUT=$(dirname "$0")',
    `if [ $# -gt 0 ]; then SRC=$1; else SRC=${sourceExpression(options.source, options.outDir)}; fi`,
    'command -v ffmpeg >/dev/null 2>&1 || { echo "FFmpeg not found: install it from https://ffmpeg.org/download.html" >&2; exit 1; }',
    '[ -f "$SRC" ] || { echo "Video not found: $SRC (give its path: sh $0 /path/to/video.mp4)" >&2; exit 1; }',
    "",
    ...plan.clips.flatMap((clip) => [`echo ${shellQuote(`Cutting ${clip.id}`)}`, commandFor(clip, options), ""]),
    `echo ${shellQuote(`Done: ${plan.clips.length} clips`)} "in $OUT"`,
    "",
  ].join("\n");
}

async function readJson(file) {
  try {
    return { plan: JSON.parse(await readFile(file, "utf8")) };
  } catch (error) {
    return { error: error.code === "ENOENT" ? `File not found: ${file}` : `Could not read ${file} as JSON: ${error.message}` };
  }
}

async function readCues(file) {
  try {
    const { cues, issues } = parseTranscript(await readFile(file, "utf8"), file);
    return cues.length > 0 ? { cues, issues } : { error: `No timed captions found in ${file}; no .srt files written.` };
  } catch (error) {
    return { error: error.code === "ENOENT" ? `Transcript not found: ${file}` : `Could not read ${file}: ${error.message}` };
  }
}

/** Ranges that end after the last caption usually mean a typo in the hours or minutes. */
function pastTheEnd(plan, cues) {
  const lastCaption = cues[cues.length - 1].end;
  return plan.clips.flatMap((clip) =>
    clipRanges(clip)
      .map((range, i) => ({ range, i }))
      .filter(({ range }) => range.end > lastCaption + 1)
      .map(({ range, i }) => `${clip.id}: range ${i + 1} ends at ${formatTime(range.end)}, after the last caption (${formatTime(lastCaption)}); check the time`),
  );
}

function argumentError(values, positionals) {
  const crf = Number(values.crf);
  if (positionals.length !== 1) return "Give one plan JSON. See --help.";
  if (values["captions-only"] && values.source) return "--captions-only writes only captions; leave out --source.";
  if (values["captions-only"] && !values.transcript) return "--captions-only needs --transcript <captions file>.";
  if (!values["captions-only"] && !values.source) return "Give --source <long-video> (or --captions-only). See --help.";
  if (!LAYOUTS.includes(values.layout)) return '--layout must be "crop", "blur" or "none".';
  if (!(Number.isInteger(crf) && crf >= 0 && crf <= 51)) return "--crf must be a whole number between 0 and 51.";
  return null;
}

async function writeOutputs(plan, transcript, values) {
  const outDir = values["out-dir"];
  await mkdir(outDir, { recursive: true });
  if (!values["captions-only"]) {
    const options = { source: values.source, outDir, layout: values.layout, crf: Number(values.crf) };
    await writeFile(join(outDir, "cut-clips.sh"), cutScript(plan, options), { mode: 0o755 });
  }
  for (const clip of plan.clips) {
    const ranges = clipRanges(clip);
    const layout = values["captions-only"] ? "" : `, ${clip.layout ?? values.layout}`;
    console.log(`${clip.id}: ${ranges.length} range(s), ${clipLength(ranges).toFixed(1)}s${layout}`);
    if (!transcript) continue;
    const srt = clipSrt(clip, transcript.cues);
    if (!srt) console.log(`WARN ${clip.id}: no captions fall inside its ranges; check the times against the transcript.`);
    await writeFile(join(outDir, `${clip.id}.srt`), srt);
  }
}

function summary(plan, transcript, values) {
  const outDir = values["out-dir"];
  const captions = transcript ? `${plan.clips.length} .srt files in ${outDir}` : "";
  if (values["captions-only"]) return `Wrote ${captions}.`;
  const script = join(outDir, "cut-clips.sh");
  const runnable = /^[\w./-]+$/.test(script) ? script : shellQuote(script);
  return `Wrote ${script}${captions ? ` and ${captions}` : ""}. Run: sh ${runnable}`;
}

async function main(argv) {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      source: { type: "string" },
      transcript: { type: "string" },
      "captions-only": { type: "boolean", default: false },
      layout: { type: "string", default: "crop" },
      "out-dir": { type: "string", default: "shorts" },
      crf: { type: "string", default: "20" },
      help: { type: "boolean", short: "h", default: false },
    },
  });
  if (values.help || argv.length === 0) {
    console.log(HELP);
    return argv.length === 0 ? 1 : 0;
  }
  const argError = argumentError(values, positionals);
  if (argError) {
    console.error(argError);
    return 1;
  }
  const { plan, error } = await readJson(positionals[0]);
  if (error) {
    console.error(error);
    return 1;
  }
  const { problems, warnings } = validatePlan(plan);
  warnings.forEach((w) => console.log(`WARN ${w}`));
  if (problems.length > 0) {
    problems.forEach((p) => console.error(`ERROR ${p}`));
    return 1;
  }
  if (values.source && !existsSync(values.source)) console.log(`WARN ${values.source} does not exist yet; cut-clips.sh expects the video there.`);
  const transcript = values.transcript ? await readCues(values.transcript) : null;
  if (transcript?.error) {
    console.error(`ERROR ${transcript.error}`);
    return 1;
  }
  transcript?.issues.forEach((issue) => console.log(`WARN ${values.transcript}: ${issue}`));
  if (transcript) pastTheEnd(plan, transcript.cues).forEach((note) => console.log(`WARN ${note}`));
  try {
    await writeOutputs(plan, transcript, values);
  } catch (writeError) {
    console.error(`Could not write to ${values["out-dir"]}: ${writeError.message}`);
    return 1;
  }
  console.log(summary(plan, transcript, values));
  return 0;
}

if (process.argv[1]?.endsWith("cut-commands.mjs")) {
  process.exitCode = await main(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    return 1;
  });
}
