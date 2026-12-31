#!/usr/bin/env node
// Check a Reel script's beat table: does the voiceover fit each beat at a natural speaking pace,
// can the on-screen text be read in time, do the beats run back to back, and what is the runtime?
// Zero dependencies. Node 18+.

import { readFileSync } from "node:fs";
import { basename } from "node:path";

const DEFAULTS = { wpm: 160, readWps: 4, hookMaxSeconds: 3 };
const RECOMMENDATION_CUTOFF_SECONDS = 180; // about.instagram.com/features/reels: over 3 min not recommended to new audiences
const MAX_REEL_SECONDS = 20 * 60; // same page: record and edit up to 20 minutes

const HELP = `check-reel-timing.mjs - check the timing of a Reel script's beat table

Usage:
  node scripts/check-reel-timing.mjs <script.md> [--wpm 160] [--target 30] [--json]

The script must contain a Markdown table whose header has a time column ("Time")
and a spoken column ("Voiceover", "VO", "Spoken", "Dialogue" or "Audio"). An optional
"On-screen text" column is checked for reading time. Time cells look like
0:00-0:03, 0:03–0:07, 00:12 - 00:15, 0-3s or 3s-7.5s.

Words inside [square brackets] or (parentheses) are treated as directions, not speech.
A spoken cell of "-", "—", "none", "silent" or "no VO" counts as no speech.

Options:
  --wpm N      speaking pace in words per minute (default ${DEFAULTS.wpm}; 140 calm, 180 fast)
  --target N   intended runtime in seconds; warns if the table is off by more than 15%
  --json       print a machine-readable report
  --help       show this help

Exit code 1 when a beat has more speech than fits, or the table cannot be read.`;

function parseArgs(argv) {
  const args = { file: null, wpm: DEFAULTS.wpm, target: null, json: false, help: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const next = () => {
      const value = Number(argv[i + 1]);
      if (!Number.isFinite(value) || value <= 0) throw new Error(`${arg} needs a positive number`);
      i += 1;
      return value;
    };
    if (arg === "--help" || arg === "-h") args.help = true;
    else if (arg === "--json") args.json = true;
    else if (arg === "--wpm") args.wpm = next();
    else if (arg === "--target") args.target = next();
    else if (arg.startsWith("--")) throw new Error(`unknown option ${arg} (see --help)`);
    else if (args.file === null) args.file = arg;
    else throw new Error("only one script file can be checked at a time");
  }
  return args;
}

function splitRow(line) {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  return trimmed.split(/(?<!\\)\|/).map((cell) => cell.trim());
}

const SEPARATOR = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;

function findColumn(headers, patterns) {
  return headers.findIndex((header) => patterns.some((pattern) => pattern.test(header)));
}

/** The first Markdown table with a time column and a spoken column. */
function findBeatTable(text) {
  const lines = text.split("\n");
  for (let i = 0; i + 1 < lines.length; i += 1) {
    if (!lines[i].includes("|") || !SEPARATOR.test(lines[i + 1])) continue;
    const headers = splitRow(lines[i]).map((header) => header.replace(/[*_`]/g, "").toLowerCase());
    const time = findColumn(headers, [/^time/, /timecode/, /^timing/, /^when/]);
    const spoken = findColumn(headers, [/voice ?over/, /^vo\b/, /spoken/, /dialog/, /script/, /^audio/, /narration/]);
    if (time === -1 || spoken === -1) continue;
    const onScreen = findColumn(headers, [/on[- ]?screen/, /text overlay/, /^overlay/, /^caption/, /^super/]);
    const rows = [];
    for (let j = i + 2; j < lines.length && lines[j].includes("|"); j += 1) {
      rows.push({ line: j + 1, cells: splitRow(lines[j]) });
    }
    return { headerLine: i + 1, columns: { time, spoken, onScreen }, rows };
  }
  return null;
}

const NUMBER = String.raw`(\d+(?::\d{1,2}(?:\.\d+)?)?(?:\.\d+)?)\s*s?`;
const RANGE = new RegExp(`^\\s*${NUMBER}\\s*(?:-|–|—|to)\\s*${NUMBER}\\s*$`, "i");

function toSeconds(value) {
  if (value.includes(":")) {
    const [minutes, seconds] = value.split(":");
    return Number(minutes) * 60 + Number(seconds);
  }
  return Number(value);
}

function parseRange(cell) {
  const clean = cell.replace(/[*_`]/g, "").trim();
  const match = RANGE.exec(clean);
  if (!match) return null;
  return { start: toSeconds(match[1]), end: toSeconds(match[2]) };
}

const SILENT = /^(-+|—|–|n\/?a|none|silent|silence|no vo|\(none\)|\(silent\)|music only)$/i;

function countWords(cell) {
  const clean = cell
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/\[[^\]]*\]|\([^)]*\)/g, " ")
    .replace(/[*_`"“”]/g, "")
    .trim();
  if (clean === "" || SILENT.test(clean)) return 0;
  return clean.split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).length;
}

function round(value) {
  return Math.round(value * 10) / 10;
}

function analyze(table, options) {
  const beats = [];
  const problems = [];
  let previousEnd = null;
  for (const row of table.rows) {
    const timeCell = row.cells[table.columns.time] ?? "";
    const range = parseRange(timeCell);
    if (!range) {
      problems.push({ level: "error", line: row.line, message: `cannot read the time "${timeCell}" (use 0:00-0:03)` });
      continue;
    }
    const duration = round(range.end - range.start);
    const words = countWords(row.cells[table.columns.spoken] ?? "");
    const needed = round((words / options.wpm) * 60);
    const screenWords = table.columns.onScreen === -1 ? 0 : countWords(row.cells[table.columns.onScreen] ?? "");
    const beat = { line: row.line, time: timeCell, start: range.start, end: range.end, duration, words, needed, screenWords, notes: [] };
    if (duration <= 0) problems.push({ level: "error", line: row.line, message: `beat ${timeCell} ends before it starts` });
    if (previousEnd !== null && Math.abs(range.start - previousEnd) > 0.05) {
      const kind = range.start > previousEnd ? "gap" : "overlap";
      problems.push({ level: "warning", line: row.line, message: `${kind} of ${round(Math.abs(range.start - previousEnd))}s before ${timeCell}` });
    }
    if (needed > duration + 0.3) {
      beat.notes.push("too much speech");
      problems.push({
        level: "error",
        line: row.line,
        message: `${timeCell}: ${words} spoken words need ~${needed}s at ${options.wpm} wpm, the beat is ${duration}s; cut ${Math.ceil(words - (duration * options.wpm) / 60)} word(s) or lengthen the beat`,
      });
    }
    if (screenWords > 0 && screenWords / DEFAULTS.readWps > duration + 0.3) {
      beat.notes.push("text too long to read");
      problems.push({
        level: "warning",
        line: row.line,
        message: `${timeCell}: ${screenWords} on-screen words need ~${round(screenWords / DEFAULTS.readWps)}s to read; shorten or hold longer`,
      });
    }
    beats.push(beat);
    previousEnd = range.end;
  }
  return { beats, problems };
}

function summarize(beats, problems, options) {
  const runtime = beats.length ? beats[beats.length - 1].end - beats[0].start : 0;
  const words = beats.reduce((sum, beat) => sum + beat.words, 0);
  const summary = { runtime: round(runtime), beats: beats.length, spokenWords: words, wpm: options.wpm };
  if (beats.length === 0) problems.push({ level: "error", line: null, message: "the beat table has no rows" });
  if (beats[0] && beats[0].duration > DEFAULTS.hookMaxSeconds) {
    problems.push({ level: "warning", line: beats[0].line, message: `the first beat lasts ${beats[0].duration}s; land the hook within ${DEFAULTS.hookMaxSeconds}s` });
  }
  if (options.target && Math.abs(runtime - options.target) > options.target * 0.15) {
    problems.push({ level: "warning", line: null, message: `runtime ${round(runtime)}s is more than 15% off the ${options.target}s target` });
  }
  if (runtime > MAX_REEL_SECONDS) problems.push({ level: "error", line: null, message: `runtime ${round(runtime)}s exceeds the 20-minute Reel maximum` });
  else if (runtime > RECOMMENDATION_CUTOFF_SECONDS) {
    problems.push({ level: "warning", line: null, message: "Reels over 3 minutes are not recommended to new audiences (Instagram)" });
  }
  return summary;
}

function formatReport(source, summary, beats, problems) {
  const lines = [`Reel timing check: ${source} (${summary.wpm} wpm)`, ""];
  lines.push("time          dur   words  needs  screen-words  notes");
  for (const beat of beats) {
    lines.push(
      `${beat.time.padEnd(13)} ${String(beat.duration).padStart(4)}s ${String(beat.words).padStart(6)} ${String(beat.needed).padStart(5)}s ${String(beat.screenWords).padStart(13)}  ${beat.notes.join(", ")}`,
    );
  }
  lines.push("", `runtime ${summary.runtime}s, ${summary.beats} beats, ${summary.spokenWords} spoken words`);
  for (const problem of problems) {
    lines.push(`${problem.level}: ${problem.line ? `line ${problem.line}: ` : ""}${problem.message}`);
  }
  const errors = problems.filter((problem) => problem.level === "error").length;
  const warnings = problems.length - errors;
  lines.push(`${errors} error(s), ${warnings} warning(s).`);
  return lines.join("\n");
}

function main() {
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(`error: ${error.message}`);
    process.exit(2);
  }
  if (args.help || args.file === null) {
    console.log(HELP);
    process.exit(args.help ? 0 : 2);
  }
  let text;
  try {
    text = readFileSync(args.file, "utf8").replace(/\r\n/g, "\n");
  } catch (error) {
    console.error(`error: cannot read ${args.file}: ${error.code === "ENOENT" ? "file not found" : error.message}`);
    process.exit(2);
  }
  const table = findBeatTable(text);
  if (!table) {
    console.error(
      'error: no beat table found. Add a Markdown table with a "Time" column and a "Voiceover" column (see the template in SKILL.md).',
    );
    process.exit(1);
  }
  const { beats, problems } = analyze(table, args);
  const summary = summarize(beats, problems, args);
  const source = basename(args.file);
  if (args.json) console.log(JSON.stringify({ source, summary, beats, problems }, null, 2));
  else console.log(formatReport(source, summary, beats, problems));
  process.exit(problems.some((problem) => problem.level === "error") ? 1 : 0);
}

main();
