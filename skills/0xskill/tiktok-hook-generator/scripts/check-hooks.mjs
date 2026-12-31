#!/usr/bin/env node
// Checks a hooks Markdown file written from references/output-template.md.
// Zero dependencies, Node 18+.

import { readFile } from "node:fs/promises";

const HELP = `Usage: node scripts/check-hooks.mjs <hooks.md> [options]

Reads every Markdown table whose header row starts with "#" (columns: number,
spoken first line, on-screen text, opening shot) and checks the hooks.

Errors (exit code 1):
  - fewer hooks than --min, or fewer type groups than --min-groups
  - an empty spoken / on-screen / opening-shot cell
  - a spoken line that opens with a warm-up ("hey guys", "in this video", ...)

Warnings (printed, exit code 0):
  - spoken line estimated longer than --max-seconds
  - on-screen text longer than --max-text-words (or --max-text-chars for CJK)
  - two spoken lines that open with the same three words
  - a group with fewer than 4 hooks, or a repeated hook number

Options:
  --min <n>              minimum number of hooks (default 20)
  --min-groups <n>       minimum number of type groups (default 5)
  --wps <n>              speaking rate in words per second (default 3, a brisk TikTok pace)
  --cps <n>              speaking rate in characters per second for Chinese/Japanese (default 6)
  --max-seconds <n>      longest spoken line before a warning (default 3.5)
  --max-text-words <n>   longest on-screen text in words (default 7)
  --max-text-chars <n>   longest on-screen text in characters for Chinese/Japanese (default 16)
  --json                 print the report as JSON
  --help                 show this help

A spoken cell written in parentheses, e.g. "(no voice: music only)", marks an
intentional text-only hook and skips the spoken-line checks.`;

const WARM_UPS = [
  "hey guys",
  "hi guys",
  "hey everyone",
  "hi everyone",
  "hello everyone",
  "welcome back",
  "in this video",
  "in today's video",
  "today i want",
  "today we're",
  "so today",
  "what's up",
  "whats up",
];

const CJK = /[぀-ヿ㐀-䶿一-鿿豈-﫿]/g;

function parseArgs(argv) {
  const options = {
    min: 20,
    minGroups: 5,
    wps: 3,
    cps: 6,
    maxSeconds: 3.5,
    maxTextWords: 7,
    maxTextChars: 16,
    json: false,
    file: null,
  };
  const numeric = {
    "--min": "min",
    "--min-groups": "minGroups",
    "--wps": "wps",
    "--cps": "cps",
    "--max-seconds": "maxSeconds",
    "--max-text-words": "maxTextWords",
    "--max-text-chars": "maxTextChars",
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") return { ...options, help: true };
    if (arg === "--json") {
      options.json = true;
      continue;
    }
    if (arg in numeric) {
      const value = Number(argv[i + 1]);
      if (!Number.isFinite(value) || value <= 0) {
        throw new Error(`${arg} needs a positive number, got "${argv[i + 1] ?? ""}"`);
      }
      options[numeric[arg]] = value;
      i += 1;
      continue;
    }
    if (arg.startsWith("-")) throw new Error(`Unknown option ${arg}. Run with --help.`);
    if (options.file) throw new Error(`Only one file at a time (got "${options.file}" and "${arg}")`);
    options.file = arg;
  }
  return options;
}

function splitRow(line) {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  return trimmed
    .split(/(?<!\\)\|/)
    .map((cell) => cell.replace(/\\\|/g, "|").trim());
}

const isSeparator = (line) => /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(line.trim());

/** Every hook row with the heading it sits under. */
function extractHooks(markdown) {
  const lines = markdown.split(/\r?\n/);
  const hooks = [];
  let heading = "(no heading)";
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const headingMatch = /^#{2,6}\s+(.*)$/.exec(line);
    if (headingMatch) {
      heading = headingMatch[1].trim();
      continue;
    }
    if (!line.trim().startsWith("|")) continue;
    const header = splitRow(line);
    if (header[0] !== "#" || !isSeparator(lines[i + 1] ?? "")) continue;
    i += 2;
    for (; i < lines.length && lines[i].trim().startsWith("|"); i += 1) {
      const cells = splitRow(lines[i]);
      hooks.push({
        line: i + 1,
        group: heading,
        number: cells[0] ?? "",
        spoken: cells[1] ?? "",
        text: cells[2] ?? "",
        shot: cells[3] ?? "",
      });
    }
    i -= 1;
  }
  return hooks;
}

function measure(text, options) {
  const cjkChars = (text.match(CJK) ?? []).length;
  const words = text
    .replace(CJK, " ")
    .split(/\s+/)
    .filter((word) => /[\p{L}\p{N}]/u.test(word)).length;
  const seconds = words / options.wps + cjkChars / options.cps;
  return { words, cjkChars, seconds };
}

const openingKey = (text) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s']/gu, " ")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 3)
    .join(" ");

function check(hooks, options) {
  const errors = [];
  const warnings = [];
  const groups = new Map();
  const numbers = new Map();
  const openings = new Map();

  for (const hook of hooks) {
    const where = `line ${hook.line} (#${hook.number || "?"})`;
    groups.set(hook.group, (groups.get(hook.group) ?? 0) + 1);
    if (hook.number) {
      if (numbers.has(hook.number)) warnings.push(`${where}: hook number ${hook.number} is used twice`);
      numbers.set(hook.number, true);
    }
    for (const [field, label] of [
      ["spoken", "spoken line"],
      ["text", "on-screen text"],
      ["shot", "opening shot"],
    ]) {
      if (!hook[field] || /^\.{3}$|^…$/.test(hook[field])) errors.push(`${where}: empty ${label}`);
    }

    const intentionalSilence = /^\(.*\)$/.test(hook.spoken);
    if (hook.spoken && !intentionalSilence) {
      const lower = hook.spoken.toLowerCase().replace(/[“”"']/g, "").trim();
      const warmUp = WARM_UPS.find((phrase) => lower.startsWith(phrase.replace(/'/g, "")));
      if (warmUp) errors.push(`${where}: spoken line opens with a warm-up ("${warmUp}")`);
      const spoken = measure(hook.spoken, options);
      if (spoken.seconds > options.maxSeconds) {
        warnings.push(
          `${where}: spoken line is about ${spoken.seconds.toFixed(1)} s (over ${options.maxSeconds} s)`,
        );
      }
      const key = openingKey(hook.spoken);
      if (key.split(" ").length === 3) {
        const seen = openings.get(key);
        if (seen) warnings.push(`${where}: opens like #${seen} ("${key} ...")`);
        else openings.set(key, hook.number || "?");
      }
      hook.seconds = Number(spoken.seconds.toFixed(1));
    }

    if (hook.text) {
      const text = measure(hook.text, options);
      if (text.cjkChars > 0 && text.cjkChars > options.maxTextChars) {
        warnings.push(`${where}: on-screen text has ${text.cjkChars} characters (over ${options.maxTextChars})`);
      } else if (text.cjkChars === 0 && text.words > options.maxTextWords) {
        warnings.push(`${where}: on-screen text has ${text.words} words (over ${options.maxTextWords})`);
      }
    }
  }

  if (hooks.length < options.min) errors.push(`only ${hooks.length} hooks found, need at least ${options.min}`);
  if (groups.size < options.minGroups) {
    errors.push(`only ${groups.size} type groups found, need at least ${options.minGroups}`);
  }
  for (const [group, count] of groups) {
    if (count < 4) warnings.push(`group "${group}" has ${count} hooks (aim for at least 4)`);
  }
  return { errors, warnings, groups: Object.fromEntries(groups) };
}

async function main() {
  let options;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(`check-hooks: ${error.message}`);
    process.exit(2);
  }
  if (options.help) {
    console.log(HELP);
    return;
  }
  if (!options.file) {
    console.error("check-hooks: pass the hooks Markdown file. Run with --help for usage.");
    process.exit(2);
  }
  let markdown;
  try {
    markdown = await readFile(options.file, "utf8");
  } catch (error) {
    console.error(`check-hooks: cannot read "${options.file}" (${error.code ?? error.message})`);
    process.exit(2);
  }
  const hooks = extractHooks(markdown);
  if (hooks.length === 0) {
    console.error(
      'check-hooks: no hook tables found. Each table needs a header row whose first cell is "#", followed by a --- separator row.',
    );
    process.exit(1);
  }
  const report = check(hooks, options);
  if (options.json) {
    console.log(JSON.stringify({ hooks: hooks.length, ...report }, null, 2));
  } else {
    console.log(`Hooks: ${hooks.length} in ${Object.keys(report.groups).length} groups`);
    for (const [group, count] of Object.entries(report.groups)) console.log(`  - ${group}: ${count}`);
    for (const line of report.errors) console.log(`ERROR   ${line}`);
    for (const line of report.warnings) console.log(`WARNING ${line}`);
    console.log(
      report.errors.length === 0
        ? `OK: no errors, ${report.warnings.length} warning(s).`
        : `FAILED: ${report.errors.length} error(s), ${report.warnings.length} warning(s).`,
    );
  }
  process.exit(report.errors.length === 0 ? 0 : 1);
}

main();
