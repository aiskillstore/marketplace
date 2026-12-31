#!/usr/bin/env node
// Estimates the spoken runtime of a YouTube script written in this skill's format and checks
// its pacing. Zero dependencies, Node >= 18. Run with --help for usage.

import { readFile } from "node:fs/promises";

const HELP = `Usage: node estimate-runtime.mjs <script.md> [--wpm 150] [--target 10:00] [--json]

Reads a script in the format of references/script-template.md:
  ## headings          start a section (its title is not spoken)
  [B-ROLL: ...] etc.   directions in square brackets are not spoken
  [DEMO +20s: ...]     "+Ns" inside a direction adds N seconds with no narration
  [BEAT: ...]          marks a retention beat (re-hook, pattern interrupt, payoff)
  > notes, | tables |, code fences and <!-- comments --> are not spoken
  # Production notes    a level-1 heading after the script ends the timed part
Everything else is narration and is timed at --wpm words per minute.

Options:
  --wpm N        speaking rate (default 150; measure your own, see SKILL.md)
  --target T     intended length ("mm:ss" or seconds); warns when the estimate
                 is more than 15% off
  --max-gap S    longest narration stretch without a beat or new section
                 before warning (default 90 seconds)
  --json         print JSON instead of a table
  --help         show this help`;

const DEFAULTS = { wpm: 150, maxGap: 90, hookMax: 30, targetTolerance: 0.15 };
const BEAT = /^\[(?:BEAT|RE-?HOOK|PATTERN INTERRUPT|PAYOFF|OPEN LOOP)\b/i;
const EXTRA_SECONDS = /\+(\d+(?:\.\d+)?)\s*s\b/i;

export function parseTime(value) {
  if (/^\d+(\.\d+)?$/.test(String(value))) return Number(value);
  if (!/^\d{1,2}(:\d{1,2}){1,2}$/.test(String(value))) return null;
  return String(value)
    .split(":")
    .map(Number)
    .reduce((total, part) => total * 60 + part, 0);
}

export function formatTime(seconds) {
  const whole = Math.round(seconds);
  const m = Math.floor(whole / 60);
  const s = String(whole % 60).padStart(2, "0");
  return `${m}:${s}`;
}

export function countWords(text) {
  const words = text
    .replace(/\[[^\]]*\]/g, " ")
    .replace(/[*_`#>]/g, " ")
    .match(/[\p{L}\p{N}][\p{L}\p{N}'’.,%$-]*/gu);
  return words ? words.length : 0;
}

/** Splits a script into sections of narration words, extra seconds and beat markers. */
export function parseScript(markdown) {
  const sections = [];
  let current = { title: "(before first heading)", items: [] };
  let inFence = false;
  let inComment = false;
  for (const raw of markdown.split("\n")) {
    const line = raw.trim();
    if (line.startsWith("```")) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    if (inComment || line.startsWith("<!--")) {
      inComment = !line.includes("-->");
      continue;
    }
    if (/^#\s+/.test(line) && (sections.length > 0 || current.items.length > 0)) break;
    if (/^##\s+/.test(line) && !line.startsWith("###")) {
      sections.push(current);
      current = { title: line.replace(/^##\s+/, ""), items: [] };
      continue;
    }
    if (line === "" || line.startsWith("#") || line.startsWith(">") || line.startsWith("|") || /^-{3,}$/.test(line)) {
      continue;
    }
    if (/^\[[^\]]*\]$/.test(line)) {
      const extra = EXTRA_SECONDS.exec(line);
      current.items.push({ kind: BEAT.test(line) ? "beat" : "direction", seconds: extra ? Number(extra[1]) : 0, text: line });
      continue;
    }
    const inlineExtra = [...line.matchAll(/\[[^\]]*\]/g)]
      .map((m) => EXTRA_SECONDS.exec(m[0]))
      .filter(Boolean)
      .reduce((sum, m) => sum + Number(m[1]), 0);
    current.items.push({ kind: "speech", words: countWords(line), seconds: inlineExtra, text: line });
  }
  sections.push(current);
  return sections.filter((section) => section.items.length > 0 || section.title !== "(before first heading)");
}

export function estimate(markdown, options = {}) {
  const { wpm, maxGap, hookMax } = { ...DEFAULTS, ...options };
  const secondsPerWord = 60 / wpm;
  const sections = parseScript(markdown);
  const warnings = [];
  let clock = 0;
  let sinceBeat = 0;
  let gapStart = 0;
  const rows = sections.map((section, index) => {
    const start = clock;
    let words = 0;
    let beats = 0;
    sinceBeat = 0;
    gapStart = clock;
    for (const item of section.items) {
      const spoken = item.kind === "speech" ? item.words * secondsPerWord : 0;
      clock += spoken + item.seconds;
      words += item.kind === "speech" ? item.words : 0;
      if (item.kind === "beat") {
        beats += 1;
        sinceBeat = 0;
        gapStart = clock;
      } else {
        sinceBeat += spoken + item.seconds;
        if (sinceBeat > maxGap) {
          warnings.push(
            `"${section.title}": ${Math.round(sinceBeat)}s of narration from ${formatTime(gapStart)} without a [BEAT] or new section (aim for one every 60-${maxGap}s)`,
          );
          sinceBeat = -Infinity;
        }
      }
    }
    return { index: index + 1, title: section.title, words, beats, start, end: clock, seconds: clock - start };
  });
  if (rows.length > 0 && /hook|cold open|intro/i.test(rows[0].title) && rows[0].end > hookMax + 5) {
    warnings.push(
      `the first section ends at ${formatTime(rows[0].end)}; the hook and promise should land inside the first ${hookMax}s`,
    );
  }
  const total = clock;
  if (options.target) {
    const off = (total - options.target) / options.target;
    if (Math.abs(off) > DEFAULTS.targetTolerance) {
      warnings.push(
        `estimated ${formatTime(total)} vs target ${formatTime(options.target)} (${off > 0 ? "+" : ""}${Math.round(off * 100)}%)`,
      );
    }
  }
  return { wpm, totalSeconds: Math.round(total), totalWords: rows.reduce((s, r) => s + r.words, 0), sections: rows, warnings };
}

function printTable(result) {
  const header = "| # | Section | Words | Start | End | Length | Beats |";
  const lines = result.sections.map(
    (r) =>
      `| ${r.index} | ${r.title.replace(/\|/g, "/")} | ${r.words} | ${formatTime(r.start)} | ${formatTime(r.end)} | ${formatTime(r.seconds)} | ${r.beats} |`,
  );
  console.log([header, "| --- | --- | --- | --- | --- | --- | --- |", ...lines].join("\n"));
  console.log(`\nTotal: ${result.totalWords} spoken words, about ${formatTime(result.totalSeconds)} at ${result.wpm} wpm.`);
  if (result.warnings.length === 0) console.log("Pacing checks: no warnings.");
  else result.warnings.forEach((w) => console.log(`WARN ${w}`));
}

function readOption(argv, name) {
  const index = argv.indexOf(name);
  return index === -1 ? undefined : argv[index + 1];
}

async function main(argv) {
  if (argv.length === 0 || argv.includes("--help") || argv.includes("-h")) {
    console.log(HELP);
    return argv.length === 0 ? 1 : 0;
  }
  const valued = new Set(["--wpm", "--target", "--max-gap"]);
  const file = argv.find((arg, i) => !arg.startsWith("--") && !valued.has(argv[i - 1]));
  if (!file) {
    console.error("Give the path of a script Markdown file. See --help.");
    return 1;
  }
  const wpm = Number(readOption(argv, "--wpm") ?? DEFAULTS.wpm);
  const maxGap = Number(readOption(argv, "--max-gap") ?? DEFAULTS.maxGap);
  const targetRaw = readOption(argv, "--target");
  const target = targetRaw === undefined ? undefined : parseTime(targetRaw);
  if (!(wpm >= 60 && wpm <= 300)) {
    console.error("--wpm must be a number between 60 and 300.");
    return 1;
  }
  if (!(maxGap > 0)) {
    console.error("--max-gap must be a positive number of seconds.");
    return 1;
  }
  if (targetRaw !== undefined && !target) {
    console.error('--target must look like "10:00", "1:02:00" or a number of seconds.');
    return 1;
  }
  let markdown;
  try {
    markdown = await readFile(file, "utf8");
  } catch (error) {
    console.error(error.code === "ENOENT" ? `File not found: ${file}` : `Could not read ${file}: ${error.message}`);
    return 1;
  }
  const result = estimate(markdown, { wpm, maxGap, target });
  if (result.sections.length === 0 || result.totalWords === 0) {
    console.error(`No narration found in ${file}. Is it in the format of references/script-template.md?`);
    return 1;
  }
  if (argv.includes("--json")) console.log(JSON.stringify(result, null, 2));
  else printTable(result);
  return 0;
}

if (process.argv[1]?.endsWith("estimate-runtime.mjs")) {
  process.exitCode = await main(process.argv.slice(2));
}
