#!/usr/bin/env node
// Parses a caption/transcript file (.srt, .vtt, .sbv, or a timestamped .txt) into timed
// cues and readable blocks. Zero dependencies, Node >= 18. Run with --help for usage.

import { readFile, writeFile } from "node:fs/promises";
import { basename } from "node:path";
import { parseArgs } from "node:util";

const HELP = `Usage: node parse-transcript.mjs <captions.srt|.vtt|.sbv|.txt> [options]

Turns a transcript into timestamped blocks that are easy to read and quote:
  [00:01:12.4-00:01:21.9] text of the block

Accepted input:
  .srt   SubRip (YouTube Studio: Subtitles > Edit > Options > Download subtitles)
  .vtt   WebVTT (auto-caption duplicates and inline <c>/<00:00:01.000> tags are removed)
  .sbv   SubViewer (0:00:01.000,0:00:04.000)
  .txt   transcript text with timestamps, either on their own line ("1:02" then text)
         or at the start of a line ("1:02 text", "[01:02] text")

Options:
  --merge S    target block length in seconds, 0-120 (default 10);
               --merge 0 puts every caption cue on its own line (for exact cut points)
  --json       print JSON {duration, cues, blocks} instead of Markdown
  --out FILE   write the result to FILE instead of printing it
  --help       show this help

Cues with unreadable or reversed times are skipped and reported with their line number.`;

const TIME = String.raw`(?:\d{1,2}:)?\d{1,2}:\d{2}(?:[.,]\d{1,3})?`;
const CUE_LINE = new RegExp(String.raw`^\s*(${TIME})\s*(?:-->|,)\s*(${TIME})`);
const TXT_ALONE = new RegExp(String.raw`^\s*\[?(${TIME})\]?\s*$`);
const TXT_INLINE = new RegExp(String.raw`^\s*\[?(${TIME})\]?\s*[-–:]?\s+(\S.*)$`);
const CLOCK = /^(?:(\d+):)?(\d{1,2}):(\d{2})(?:[.,](\d{1,3}))?$/;

/** "1:02", "01:02.5", "1:02:03,250" -> seconds. NaN if malformed or a field is out of range. */
export function toSeconds(value) {
  const match = CLOCK.exec(String(value).trim());
  if (!match) return Number.NaN;
  const [, hours, minutes, secs, fraction = "0"] = match;
  if (Number(secs) > 59 || (hours !== undefined && Number(minutes) > 59)) return Number.NaN;
  return Number(hours ?? 0) * 3600 + Number(minutes) * 60 + Number(secs) + Number(`0.${fraction}`);
}

// The epsilon keeps exact values exact (84.1 * 10 is 840.999...).
const ROUNDING = {
  nearest: Math.round,
  down: (value) => Math.floor(value + 1e-6),
  up: (value) => Math.ceil(value - 1e-6),
};

/**
 * Seconds -> "hh:mm:ss.s" (digits = decimals). Rounds before splitting, so 59.96 is
 * 00:01:00.0. Use "down" for cut starts and "up" for cut ends so a cut never clips a word.
 */
export function formatTime(seconds, digits = 1, rounding = "nearest") {
  const scale = 10 ** digits;
  const units = ROUNDING[rounding](Math.max(0, seconds) * scale);
  const h = Math.floor(units / (3600 * scale));
  const m = Math.floor(units / (60 * scale)) % 60;
  const s = ((units % (60 * scale)) / scale).toFixed(digits).padStart(digits > 0 ? 3 + digits : 2, "0");
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${s}`;
}

function cleanText(text) {
  return text
    .replace(/<\d{1,2}:\d{2}:\d{2}\.\d{3}>/g, "")
    .replace(/<\/?[a-z][^>]*>/gi, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const isTimingLine = (line) => line !== undefined && (CUE_LINE.test(line) || line.includes("-->"));
const validRange = (start, end) => Number.isFinite(start) && Number.isFinite(end) && end >= start;

/**
 * SRT, VTT and SBV: every timing line starts a cue and the lines after it are its text, up to
 * the next timing line. SRT counters, VTT cue identifiers and NOTE/STYLE blocks are dropped.
 * (Splitting on blank lines fails on YouTube auto-captions, which use lines holding a space.)
 */
function parseTimedBlocks(text) {
  const lines = text.replace(/\r/g, "").split("\n");
  const cues = [];
  const skipped = [];
  let current = null;
  let skipping = false;
  lines.forEach((line, i) => {
    if (isTimingLine(line)) {
      if (current) cues.push(current);
      const timing = CUE_LINE.exec(line);
      const start = timing ? toSeconds(timing[1]) : Number.NaN;
      const end = timing ? toSeconds(timing[2]) : Number.NaN;
      if (!validRange(start, end)) skipped.push(i + 1);
      current = validRange(start, end) ? { start, end, lines: [] } : null;
      skipping = false;
      return;
    }
    if (/^(NOTE|STYLE|REGION)\b/.test(line)) skipping = true;
    if (line === "") skipping = false;
    const previousBlank = i === 0 || lines[i - 1].trim() === "";
    const identifier = isTimingLine(lines[i + 1]) && (/^\d+$/.test(line.trim()) || previousBlank);
    if (current && !skipping && !identifier) current.lines.push(line);
  });
  if (current) cues.push(current);
  const parsed = cues
    .map(({ start, end, lines: body }) => ({ start, end, text: cleanText(body.join(" ")) }))
    .filter((cue) => cue.text);
  return { cues: parsed, skipped };
}

/** Timestamped plain text: a timestamp starts each cue; a cue ends where the next begins. */
function parseTimestampedText(text) {
  const starts = [];
  const skipped = [];
  let dropping = false;
  text
    .replace(/\r/g, "")
    .split("\n")
    .forEach((line, i) => {
      if (line.trim() === "") return;
      const match = TXT_ALONE.exec(line) ?? TXT_INLINE.exec(line);
      if (!match) {
        if (starts.length > 0 && !dropping) starts[starts.length - 1].parts.push(line);
        return;
      }
      const start = toSeconds(match[1]);
      dropping = !Number.isFinite(start);
      if (dropping) skipped.push(i + 1);
      else starts.push({ start, line: i + 1, parts: match[2] ? [match[2]] : [] });
    });
  const backwards = starts.filter((cue, i) => i > 0 && cue.start < starts[i - 1].start).map((cue) => cue.line);
  const sorted = [...starts].sort((a, b) => a.start - b.start);
  const cues = sorted
    .map((cue, i) => ({
      start: cue.start,
      end: sorted[i + 1] ? sorted[i + 1].start : cue.start + 4,
      text: cleanText(cue.parts.join(" ")),
    }))
    .filter((cue) => cue.text);
  return { cues, skipped, backwards };
}

/** Auto-captions repeat the previous line at the start of each cue; keep only the new words. */
function dropRollingDuplicates(cues) {
  const result = [];
  let lastRaw = "";
  let lastKept = "";
  for (const cue of cues) {
    let text = cue.text;
    if (lastRaw && text.startsWith(lastRaw)) text = text.slice(lastRaw.length).trim();
    else if (lastKept && text.startsWith(lastKept)) text = text.slice(lastKept.length).trim();
    if (text && text !== lastKept) {
      result.push({ ...cue, text });
      lastKept = text;
    }
    lastRaw = cue.text;
  }
  return result;
}

/**
 * Returns { cues, issues }: cues sorted by start time, issues as readable sentences
 * (skipped lines with bad times, timestamps that go backwards).
 */
export function parseTranscript(text, name = "") {
  const timedFormat = /\.(srt|vtt|sbv)$/i.test(name) || /^﻿?WEBVTT/.test(text) || /-->/.test(text);
  const parsed = timedFormat ? parseTimedBlocks(text) : parseTimestampedText(text);
  const cues = timedFormat ? dropRollingDuplicates(parsed.cues).sort((a, b) => a.start - b.start) : parsed.cues;
  const issues = [];
  if (parsed.skipped.length > 0) {
    issues.push(`skipped ${parsed.skipped.length} cue(s) with an unreadable or reversed time (line ${parsed.skipped.join(", ")})`);
  }
  if (parsed.backwards?.length > 0) {
    issues.push(`timestamps go backwards at line ${parsed.backwards.join(", ")}; check those lines`);
  }
  return { cues, issues };
}

/** Joins cues into blocks of about `target` seconds, preferring to end on a sentence. 0 = one per cue. */
export function toBlocks(cues, target = 10) {
  const blocks = [];
  let current = null;
  for (const cue of cues) {
    current = current ? { start: current.start, end: cue.end, text: `${current.text} ${cue.text}` } : { ...cue };
    const length = current.end - current.start;
    const sentenceEnd = /[.!?…"”]$/.test(current.text);
    if (length >= target * 1.5 || (length >= target && sentenceEnd) || (length >= target / 2 && /[.!?]$/.test(cue.text))) {
      blocks.push(current);
      current = null;
    }
  }
  if (current) blocks.push(current);
  return blocks;
}

function toMarkdown(source, cues, blocks) {
  const duration = cues[cues.length - 1].end;
  const words = cues.reduce((sum, cue) => sum + cue.text.split(/\s+/).length, 0);
  const header = [
    `# Transcript: ${source}`,
    "",
    `${cues.length} cues, ${blocks.length} blocks, ${words} words, ends at ${formatTime(duration, 1, "up")}.`,
    "Times are hh:mm:ss.s with starts rounded down and ends rounded up, so a cut on them never clips",
    "a word (a block may end 0.1 s after the next one starts). Use them as-is for clip start/end.",
    "",
  ];
  const line = (b) => `[${formatTime(b.start, 1, "down")}-${formatTime(b.end, 1, "up")}] ${b.text}`;
  return [...header, ...blocks.map(line)].join("\n") + "\n";
}

async function main(argv) {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      merge: { type: "string", default: "10" },
      json: { type: "boolean", default: false },
      out: { type: "string" },
      help: { type: "boolean", short: "h", default: false },
    },
  });
  if (values.help || argv.length === 0) {
    console.log(HELP);
    return argv.length === 0 ? 1 : 0;
  }
  const [file] = positionals;
  const merge = Number(values.merge);
  if (!file || positionals.length > 1) {
    console.error("Give exactly one transcript file. See --help.");
    return 1;
  }
  if (!(merge >= 0 && merge <= 120)) {
    console.error("--merge must be a number of seconds between 0 and 120.");
    return 1;
  }
  let text;
  try {
    text = await readFile(file, "utf8");
  } catch (error) {
    console.error(error.code === "ENOENT" ? `File not found: ${file}` : `Could not read ${file}: ${error.message}`);
    return 1;
  }
  const { cues, issues } = parseTranscript(text, file);
  issues.forEach((issue) => console.error(`WARN ${file}: ${issue}`));
  if (cues.length === 0) {
    console.error(
      `No timed lines found in ${file}. Export captions from YouTube Studio (Subtitles > Edit > Options > Download subtitles) or paste a transcript with timestamps.`,
    );
    return 1;
  }
  const blocks = toBlocks(cues, merge);
  const result = values.json
    ? JSON.stringify({ duration: cues[cues.length - 1].end, cues, blocks }, null, 2) + "\n"
    : toMarkdown(basename(file), cues, blocks);
  if (!values.out) {
    process.stdout.write(result);
    return 0;
  }
  try {
    await writeFile(values.out, result);
  } catch (error) {
    console.error(`Could not write ${values.out}: ${error.message}`);
    return 1;
  }
  console.log(`Wrote ${blocks.length} blocks (${cues.length} cues) to ${values.out}`);
  return 0;
}

if (process.argv[1]?.endsWith("parse-transcript.mjs")) {
  process.exitCode = await main(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    return 1;
  });
}
