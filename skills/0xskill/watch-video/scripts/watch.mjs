#!/usr/bin/env node
// Turns a video file into things Claude can read: contact sheets with times, a transcript, a list of shots.
// Plain Node (>= 18) and FFmpeg; speech runs through `npx hyperframes@0.9.33 transcribe`. Nothing is uploaded.
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { parseArgs } from "node:util";
import { parseCaptions, toSegments, toSrt } from "./lib/video/captions.mjs";
import { OVERVIEW, lastLook, layout, paginate, pickTimes } from "./lib/video/plan.mjs";
import { probe } from "./lib/video/probe.mjs";
import { saveSheet } from "./lib/video/sheet.mjs";
import { findShots, toShots } from "./lib/video/shots.mjs";
import { formatTime, parseTime } from "./lib/video/timecode.mjs";
import { transcribe } from "./lib/video/transcribe.mjs";
import { checkReport } from "./lib/watch/check.mjs";
import { overviewText, saidBetween, sheetLines, transcriptText } from "./lib/watch/overview.mjs";

const HELP = `Usage:
  node watch.mjs look  <video> [--captions file.srt] [--language en] [--out watch]
      The whole video: shots, transcript and contact sheets. Start here. Read overview.md first.
  node watch.mjs zoom  <video> --from 0:12 --to 0:20 [--every 0.5]
      A closer look at one stretch: bigger frames, closer together, and the words said there.
  node watch.mjs zoom  <video> --at 0:12.5
      One frame, as large as Claude can read it.
  node watch.mjs check <report.md>
      Are the report's times inside the video, and its quotes in the transcript? Exit code 1 if not.

Options of look:
  --captions FILE   use this .srt, .vtt, .sbv or timestamped .txt instead of listening
  --language CODE   the language spoken (en, es, ja …); detected when left out
  --no-speech       skip the transcript
  --install         allow the one-time download of the speech model (ask the user first)
  --frames N        most frames on the sheets (default ${OVERVIEW.max})
  --every S         seconds between frames (default ${OVERVIEW.every}; longer in long videos, to stay under --frames)
  --out DIR         folder for the results (default watch); use one folder per video

Times are written 12.5, 1:02 or 1:02:03.5. The video itself is never changed.`;

const OPTIONS = {
  out: { type: "string", default: "watch" },
  captions: { type: "string" },
  language: { type: "string" },
  "no-speech": { type: "boolean", default: false },
  install: { type: "boolean", default: false },
  frames: { type: "string" },
  every: { type: "string" },
  from: { type: "string" },
  to: { type: "string" },
  at: { type: "string" },
  help: { type: "boolean", short: "h", default: false },
};

const number = (value, name, fallback) => {
  if (value === undefined) return fallback;
  const n = Number(value);
  if (!(n > 0)) throw new Error(`--${name} needs a number above 0.`);
  return n;
};

const readData = async (dir) => {
  const text = await readFile(join(dir, "data.json"), "utf8").catch(() => null);
  return text && JSON.parse(text);
};

const sameFile = (data, info) => data?.info.size === info.size && data.info.modified === info.modified;

/** The spoken text: from a caption file, from the last run, or by listening. Never stops the rest. */
const readSpeech = async (video, info, options, before) => {
  if (options.captions) return { speech: { captions: basename(options.captions) }, segments: parseCaptions(await readFile(options.captions, "utf8")), words: [] };
  if (!info.audio) return { speech: {}, segments: [], words: [] };
  if (options["no-speech"]) return { speech: { missing: "Skipped with --no-speech." }, segments: [], words: [] };
  if (before?.speech.engine && (!options.language || options.language === before.speech.language)) return before;
  try {
    const { engine, language, words } = await transcribe(video, { duration: info.duration, language: options.language, install: options.install });
    return { speech: { engine, language }, segments: toSegments(words), words };
  } catch (error) {
    console.error(`\n${error.message}\n`);
    return { speech: { missing: error.code === "NEEDS_INSTALL" ? "It needs a one-time download: ask the user, then run look again with --install." : "Listening failed; see the message in the terminal." }, segments: [], words: [] };
  }
};

const saveSheets = async (video, pages, grid, dir, name) => {
  for (const [i, page] of pages.entries()) await saveSheet(video, page, grid, join(dir, "sheets", `${name}-${i + 1}.jpg`));
};

const look = async (video, options) => {
  const info = await probe(video);
  const dir = options.out;
  const last = await readData(dir);
  const before = sameFile(last, info) ? last : null;
  await mkdir(join(dir, "sheets"), { recursive: true });
  console.log(`${basename(video)}: ${formatTime(info.duration)}, ${info.width}×${info.height}. Finding shots and listening …`);
  const [{ shots, jumps }, spoken] = await Promise.all([before ?? findShots(video, info), readSpeech(video, info, options, before)]);
  const { speech, segments, words } = spoken;
  const grid = layout(info);
  const times = pickTimes(shots, { to: lastLook(info), every: number(options.every, "every", OVERVIEW.every), max: number(options.frames, "frames", OVERVIEW.max) });
  const pages = paginate(times, grid);
  const old = (await readdir(join(dir, "sheets"))).filter((f) => /^overview-\d+\.jpg$/.test(f));
  await Promise.all(old.map((f) => rm(join(dir, "sheets", f))));
  await saveSheets(video, pages, grid, dir, "overview");
  const name = basename(video);
  const files = [
    ["overview.md", overviewText({ name, info, shots, jumps, segments, speech, pages, grid })],
    ["data.json", JSON.stringify({ name, info, shots, jumps, speech, segments, words })],
    ...(segments.length ? [["transcript.md", transcriptText({ name, segments, speech })]] : []),
    ...(segments.length && !speech.captions ? [["transcript.srt", toSrt(segments)]] : []),
  ];
  await Promise.all(files.map(([file, text]) => writeFile(join(dir, file), text)));
  console.log(`Wrote to ${dir}/: ${files.map(([file]) => file).join(", ")} and ${pages.length} sheet${pages.length > 1 ? "s" : ""} in sheets/.`);
  console.log(`Read ${join(dir, "overview.md")}, then ${segments.length ? "transcript.md, then " : ""}every sheet.`);
};

/** The stretch to look at: --at gives one moment, --from and --to a range. */
const zoomPlan = (info, shots, options) => {
  if (options.at !== undefined) {
    const t = parseTime(options.at);
    if (t > info.duration) throw new Error(`${formatTime(t)} is after the end of the video (${formatTime(info.duration)}).`);
    const shot = shots.findLast((s) => s.start <= t)?.n ?? 1;
    return { grid: layout(info, { detail: 3 }), times: [{ t: Math.min(t, lastLook(info)), shot, first: false }], from: Math.max(0, t - 2), to: t + 2, name: `frame-${t.toFixed(1)}` };
  }
  if (options.from === undefined || options.to === undefined) throw new Error("zoom needs --from and --to, or --at. Run with --help.");
  const from = parseTime(options.from);
  const to = Math.min(parseTime(options.to), info.duration);
  if (!(to > from)) throw new Error(`--from ${formatTime(from)} must come before --to, inside the video (${formatTime(info.duration)}).`);
  const grid = layout(info, { detail: 2 });
  const most = grid.perSheet * 2;
  const every = number(options.every, "every", Math.max(0.2, (to - from) / (most - 1)));
  return { grid: { ...grid, digits: every > 0.1 ? 1 : 2 }, times: pickTimes(shots, { from, to: Math.max(from, Math.min(to, lastLook(info))), every, max: Math.max(most, options.every ? grid.perSheet * 4 : 0) }), from, to, name: `zoom-${from.toFixed(1)}-${to.toFixed(1)}` };
};

const zoom = async (video, options) => {
  const info = await probe(video);
  const data = await readData(options.out);
  const known = sameFile(data, info) ? data : { shots: toShots([], info.duration), segments: [], words: [] };
  const { grid, times, from, to, name } = zoomPlan(info, known.shots, options);
  await mkdir(join(options.out, "sheets"), { recursive: true });
  const pages = paginate(times, grid);
  await saveSheets(video, pages, grid, options.out, name);
  pages.forEach((page, i) => console.log(sheetLines(page, join(options.out, "sheets", `${name}-${i + 1}.jpg`), grid).join("\n")));
  const said = saidBetween(known, from, to);
  console.log(said.length ? `Said from ${formatTime(from)} to ${formatTime(to)}:\n${said.join("\n")}` : `Nothing in the transcript from ${formatTime(from)} to ${formatTime(to)}.`);
};

const check = async (report, options) => {
  const data = (await readData(dirname(report))) ?? (await readData(options.out));
  if (!data) throw new Error("No data.json next to the report or in watch/. Run look first; if its results are in another folder, name it with --out.");
  const problems = checkReport(await readFile(report, "utf8"), { duration: data.info.duration, segments: data.segments });
  problems.forEach((p) => console.log(p));
  console.log(problems.length ? `${problems.length} to fix.` : "ok: every time is inside the video and every heard quote is in the transcript.");
  if (problems.length) process.exitCode = 1;
};

const COMMANDS = { look, zoom, check };

const main = async () => {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: OPTIONS });
  const [command, target] = positionals;
  if (values.help || !command) return console.log(HELP);
  if (!COMMANDS[command]) throw new Error(`Unknown command "${command}". Run with --help.`);
  if (!target) throw new Error(`"${command}" needs a file. Run with --help.`);
  return COMMANDS[command](target, values);
};

try {
  await main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
