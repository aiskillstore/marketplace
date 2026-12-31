#!/usr/bin/env node
// Estimates beat timings for a TikTok script beat table. Zero dependencies, Node 18+.

import { readFile, writeFile } from "node:fs/promises";

const HELP = `Usage: node scripts/time-script.mjs <script.md> [options]

Finds the first Markdown table whose header row starts with "#" and has a
Voiceover column, estimates each beat's length from its voiceover word count,
and prints timecodes and the total.

A "[hold 2s]" (or "[hold 1.5s]") anywhere in a beat's voiceover cell sets a
minimum length for that beat, for silent reveals and pauses. Text inside
(parentheses) or [brackets] in the voiceover cell is treated as a direction
and not counted as spoken words.

Options:
  --wpm <n>         speaking rate in words per minute (default 165)
  --cps <n>         speaking rate in characters per second for Chinese/Japanese (default 6)
  --target <a-b>    target total in seconds, e.g. 40-50 or 65-90; outside it = exit 1
  --hook-max <n>    warn when beat 1 is longer than this many seconds (default 3.5)
  --long-beat <n>   warn when a beat is longer than this many seconds (default 8)
  --vo-col <n>      1-based column of the voiceover, if its header is not "Voiceover"/"VO"
  --time-col <n>    1-based column of the timecode, if its header is not "Time"
  --write           write the timecodes into the Time column of the file
  --json            print the result as JSON
  --help            show this help

Exit codes: 0 ok, 1 total outside --target or no beat table, 2 bad usage.`;

const CJK = /[぀-ヿ㐀-䶿一-鿿豈-﫿]/g;
const HOLD = /\[hold\s+(\d+(?:\.\d+)?)\s*s\]/gi;

function fail(message, code = 2) {
  console.error(`time-script: ${message}`);
  process.exit(code);
}

function parseArgs(argv) {
  const options = { wpm: 165, cps: 6, hookMax: 3.5, longBeat: 8, write: false, json: false };
  const numeric = {
    "--wpm": "wpm",
    "--cps": "cps",
    "--hook-max": "hookMax",
    "--long-beat": "longBeat",
    "--vo-col": "voCol",
    "--time-col": "timeCol",
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") return { help: true };
    if (arg === "--write") options.write = true;
    else if (arg === "--json") options.json = true;
    else if (arg === "--target") {
      const match = /^(\d+(?:\.\d+)?)(?:-(\d+(?:\.\d+)?))?$/.exec(argv[i + 1] ?? "");
      if (!match) fail(`--target needs seconds like 45 or 40-50, got "${argv[i + 1] ?? ""}"`);
      const low = Number(match[1]);
      const high = match[2] === undefined ? low : Number(match[2]);
      if (high < low) fail("--target range must be low-high");
      options.target = { low, high };
      i += 1;
    } else if (arg in numeric) {
      const value = Number(argv[i + 1]);
      if (!Number.isFinite(value) || value <= 0) fail(`${arg} needs a positive number, got "${argv[i + 1] ?? ""}"`);
      options[numeric[arg]] = value;
      i += 1;
    } else if (arg.startsWith("-")) fail(`unknown option ${arg}. Run with --help.`);
    else if (options.file) fail(`only one file at a time (got "${options.file}" and "${arg}")`);
    else options.file = arg;
  }
  return options;
}

function splitRow(line) {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split(/(?<!\\)\|/)
    .map((cell) => cell.trim());
}

const isSeparator = (line) => /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test((line ?? "").trim());

function findTable(lines, options) {
  for (let i = 0; i < lines.length; i += 1) {
    if (!lines[i].trim().startsWith("|")) continue;
    const header = splitRow(lines[i]);
    if (header[0] !== "#" || !isSeparator(lines[i + 1])) continue;
    const voCol = options.voCol
      ? options.voCol - 1
      : header.findIndex((cell) => /voice|^vo$|spoken|narrat/i.test(cell));
    if (voCol < 0 || voCol >= header.length) continue;
    const timeCol = options.timeCol
      ? options.timeCol - 1
      : header.findIndex((cell) => /^time(code)?s?\b/i.test(cell));
    const labelCol = header.findIndex((cell) => /^beat$/i.test(cell));
    const rows = [];
    for (let j = i + 2; j < lines.length && lines[j].trim().startsWith("|"); j += 1) {
      rows.push({ lineIndex: j, cells: splitRow(lines[j]) });
    }
    return { header, voCol, timeCol, labelCol: labelCol >= 0 ? labelCol : 2, rows };
  }
  return null;
}

function estimate(voiceover, options) {
  const holds = [...voiceover.matchAll(HOLD)].map((match) => Number(match[1]));
  const spoken = voiceover.replace(/\[[^\]]*\]/g, " ").replace(/\([^)]*\)/g, " ");
  const cjkChars = (spoken.match(CJK) ?? []).length;
  const words = spoken
    .replace(CJK, " ")
    .split(/\s+/)
    .filter((word) => /[\p{L}\p{N}]/u.test(word)).length;
  const speech = (words / options.wpm) * 60 + cjkChars / options.cps;
  const hold = holds.length ? Math.max(...holds) : 0;
  return { words, cjkChars, seconds: Math.max(speech, hold), silent: speech === 0 && hold === 0 };
}

const clock = (seconds) => {
  const whole = Math.round(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
};

function rebuildRow(cells) {
  return `| ${cells.join(" | ")} |`;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) return console.log(HELP);
  if (!options.file) fail("pass the script Markdown file. Run with --help for usage.");
  let markdown;
  try {
    markdown = await readFile(options.file, "utf8");
  } catch (error) {
    fail(`cannot read "${options.file}" (${error.code ?? error.message})`);
  }
  const lines = markdown.split("\n");
  const table = findTable(lines, options);
  if (!table) {
    fail(
      'no beat table found: it needs a header row whose first cell is "#" and a Voiceover column (or pass --vo-col).',
      1,
    );
  }
  if (options.write && table.timeCol < 0) fail('--write needs a "Time" column (or pass --time-col).');

  const warnings = [];
  let cursor = 0;
  const beats = table.rows.map((row, index) => {
    const voiceover = row.cells[table.voCol] ?? "";
    const result = estimate(voiceover, options);
    let seconds = result.seconds;
    if (result.silent) {
      seconds = 1;
      warnings.push(`beat ${row.cells[0] || index + 1}: no voiceover and no [hold Ns]; counted as 1 s`);
    }
    const start = cursor;
    cursor += seconds;
    const startClock = clock(start);
    const endClock = clock(cursor);
    const time = startClock === endClock ? startClock : `${startClock}–${endClock}`;
    return {
      beat: row.cells[0] || String(index + 1),
      label: row.cells[table.labelCol] ?? "",
      words: result.words + result.cjkChars,
      seconds: Number(seconds.toFixed(1)),
      time,
      row,
    };
  });

  if (beats.length === 0) fail("the beat table has no rows.", 1);
  if (beats[0].seconds > options.hookMax) {
    warnings.push(`beat ${beats[0].beat} (hook) runs about ${beats[0].seconds} s; aim for ${options.hookMax} s or less`);
  }
  for (const beat of beats) {
    if (beat.seconds > options.longBeat) {
      warnings.push(
        `beat ${beat.beat} runs about ${beat.seconds} s; plan a visual change inside it (punch-in, b-roll, text pop) or split it`,
      );
    }
  }
  const total = Number(cursor.toFixed(1));
  const outside = options.target && (total < options.target.low || total > options.target.high);

  if (options.write) {
    const updated = [...lines];
    for (const beat of beats) {
      const cells = [...beat.row.cells];
      while (cells.length <= table.timeCol) cells.push("");
      cells[table.timeCol] = beat.time;
      updated[beat.row.lineIndex] = rebuildRow(cells);
    }
    await writeFile(options.file, updated.join("\n"));
  }

  if (options.json) {
    console.log(
      JSON.stringify(
        {
          wpm: options.wpm,
          total_seconds: total,
          target: options.target ?? null,
          within_target: options.target ? !outside : null,
          beats: beats.map(({ row: _row, ...rest }) => rest),
          warnings,
        },
        null,
        2,
      ),
    );
  } else {
    console.log(`Pace: ${options.wpm} wpm`);
    console.log("| # | Time | Beat | Words | Seconds |");
    console.log("| --- | --- | --- | --- | --- |");
    for (const beat of beats) {
      console.log(`| ${beat.beat} | ${beat.time} | ${beat.label} | ${beat.words} | ${beat.seconds} |`);
    }
    console.log(`Total: about ${total} s (${clock(total)})`);
    if (options.target) {
      console.log(
        outside
          ? `OUTSIDE TARGET: ${options.target.low}–${options.target.high} s`
          : `Within target ${options.target.low}–${options.target.high} s`,
      );
    }
    for (const line of warnings) console.log(`WARNING ${line}`);
    if (options.write) console.log(`Wrote timecodes into ${options.file}`);
  }
  process.exit(outside ? 1 : 0);
}

main();
