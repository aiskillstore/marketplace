#!/usr/bin/env node
// Checks a set of YouTube title variants: count, length of each, duplicates and near-duplicates,
// YouTube's 100-character limit and the characters YouTube rejects. Zero dependencies, Node 18+.

import { readFileSync } from "node:fs";

const TITLE_MAX = 100; // YouTube: titles have a limit of 100 characters
const INVALID = /[<>]/; // YouTube Data API: titles may contain any UTF-8 character except < and >
const FRONT_GUIDE = 60; // guidance only: YouTube says viewers may see only part of a title
const NEAR_DUPLICATE = 0.6;
const EMOJI = /\p{Extended_Pictographic}/gu;
const CJK = /[ᄀ-ᇿ⺀-鿿가-힯豈-﫿]/u;
const COUNT_SUFFIX = /\s*[(（]\s*(\d+)\s*(?:chars?|characters?|字符|字|文字|자)?\s*[)）]\s*$/iu;
const CLAIM = /\d|\b(best|worst|only|never|always|guaranteed|secret|every|fastest|cheapest|ultimate|proven)\b/iu;

const HELP = `Usage: node scripts/check-titles.mjs <titles-and-thumbnails.md | titles.json> [--min N] [--section TEXT] [--json]

Checks YouTube title variants and prints a report:
  errors    fewer than --min titles, a title over ${TITLE_MAX} characters (YouTube's limit),
            an empty title, < or > in a title (YouTube rejects them), exact duplicates
  warnings  near-duplicates (too similar to test against each other), fewer than 3 angles,
            a written count like "(57)" that does not match, more than 2 ALL-CAPS words or
            emoji in one title (YouTube's own tip: limit them)
  notes     titles longer than ${FRONT_GUIDE} characters (guidance, not a YouTube rule: put the key
            words first, since viewers may see only part of a title) and titles with numbers or
            strong claims (check that the video really delivers them)

Markdown input: the titles are the list items inside the "## Titles" section (or the "## "
section whose heading contains --section TEXT), grouped under "### <angle>" headings:
  ## Titles
  ### Curiosity gap
  1. I Tracked Every Dollar for 90 Days (35)
A trailing "(NN)" is read as your own count and compared with the real one.

JSON input: ["title", ...], [{"title": "...", "angle": "..."}], {"titles": [...]}, or a
thumbnails.json spec (the concepts' "title" fields).

Options:
  --min N         minimum number of titles (default 10; 0 turns the check off)
  --section TEXT  heading text of the Markdown section with the titles (default "Titles")
  --json          print the report as JSON
  --help          show this help

Exit code: 0 when there are no errors (warnings allowed), 1 when there are errors, 2 for usage problems.`;

const chars = (text) => [...text].length;

function parseArgs(argv) {
  const args = { file: null, min: 10, section: "Titles", json: false, help: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const value = () => {
      if (argv[i + 1] === undefined) throw new Error(`${arg} needs a value`);
      i += 1;
      return argv[i];
    };
    if (arg === "--help" || arg === "-h") args.help = true;
    else if (arg === "--json") args.json = true;
    else if (arg === "--min") {
      args.min = Number(value());
      if (!Number.isInteger(args.min) || args.min < 0) throw new Error("--min needs a whole number");
    } else if (arg === "--section") args.section = value();
    else if (arg.startsWith("--")) throw new Error(`unknown option ${arg} (see --help)`);
    else if (args.file === null) args.file = arg;
    else throw new Error("only one file at a time");
  }
  return args;
}

/** Titles from the Markdown section, with the angle heading above each and any written count. */
export function titlesFromMarkdown(text, section) {
  const lines = text.split(/\r?\n/);
  const needle = section.toLowerCase();
  const start = lines.findIndex((line) => /^##\s/.test(line) && !line.startsWith("###") && line.toLowerCase().includes(needle));
  if (start < 0) throw new Error(`no "## " heading containing "${section}" was found; use --section with your heading text`);
  const titles = [];
  let angle = null;
  for (const line of lines.slice(start + 1)) {
    if (/^##\s/.test(line)) break;
    const heading = line.match(/^###\s+(.+?)\s*$/);
    if (heading) angle = heading[1].replace(/[*_`]/g, "");
    const item = line.match(/^\s*(?:[-*+]|\d+[.)])\s+(.+?)\s*$/);
    if (!item) continue;
    const counted = item[1].match(COUNT_SUFFIX);
    const title = item[1].replace(COUNT_SUFFIX, "").replace(/^\*\*(.+)\*\*$/, "$1").replace(/^`(.+)`$/, "$1").trim();
    titles.push({ title, angle, written: counted ? Number(counted[1]) : null });
  }
  return titles;
}

export function titlesFromJson(data) {
  const list = Array.isArray(data) ? data : Array.isArray(data?.titles) ? data.titles : Array.isArray(data?.concepts) ? data.concepts.filter((c) => typeof c?.title === "string") : null;
  if (!list) throw new Error('JSON must be a list of titles, {"titles": [...]}, or a thumbnails.json spec with concepts');
  return list.map((item, index) => {
    if (typeof item === "string") return { title: item, angle: null, written: null };
    if (typeof item?.title === "string") return { title: item.title, angle: typeof item.angle === "string" ? item.angle : null, written: null };
    throw new Error(`item ${index + 1} has no "title" text`);
  });
}

const normalize = (title) => title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** Word set for Latin titles, character bigrams for Chinese, Japanese and Korean ones. */
function features(title) {
  const clean = normalize(title);
  if (CJK.test(clean)) {
    const compact = clean.replace(/\s/g, "");
    return new Set(Array.from({ length: Math.max(1, compact.length - 1) }, (_, i) => compact.slice(i, i + 2)));
  }
  return new Set(clean.split(" ").filter(Boolean));
}

function similarity(a, b) {
  const shared = [...a].filter((x) => b.has(x)).length;
  return shared / (a.size + b.size - shared || 1);
}

export function checkTitles(titles, { min = 10 } = {}) {
  const errors = [];
  const warnings = [];
  const notes = [];
  const rows = titles.map((item, index) => ({ n: index + 1, ...item, length: chars(item.title) }));
  if (rows.length < min) errors.push(`${rows.length} title(s); write at least ${min}`);
  for (const row of rows) {
    const label = `#${row.n}`;
    if (row.title === "") errors.push(`${label}: empty title`);
    if (row.length > TITLE_MAX) errors.push(`${label}: ${row.length} characters; YouTube allows at most ${TITLE_MAX} (cut ${row.length - TITLE_MAX})`);
    if (INVALID.test(row.title)) errors.push(`${label}: contains < or >, which YouTube does not accept in titles`);
    if (row.written !== null && row.written !== row.length) warnings.push(`${label}: written count (${row.written}) does not match the real count (${row.length}); fix the number`);
    const caps = row.title.match(/(?<![\p{L}\p{N}])\p{Lu}{3,}(?![\p{L}\p{N}])/gu) ?? [];
    if (caps.length > 2) warnings.push(`${label}: ${caps.length} ALL-CAPS words; YouTube suggests limiting ALL CAPS`);
    const emoji = row.title.match(EMOJI) ?? [];
    if (emoji.length > 2) warnings.push(`${label}: ${emoji.length} emoji; YouTube suggests using them sparingly`);
    if (row.length > FRONT_GUIDE) notes.push(`${label}: ${row.length} characters; make sure the key words come first (guidance, not a YouTube rule)`);
    if (CLAIM.test(row.title)) notes.push(`${label}: has a number or a strong claim; check the video delivers it: "${row.title}"`);
  }
  const seen = new Map();
  rows.forEach((row) => {
    const key = normalize(row.title);
    if (seen.has(key)) errors.push(`#${row.n} duplicates #${seen.get(key)}`);
    else seen.set(key, row.n);
  });
  const feats = rows.map((row) => features(row.title));
  for (let i = 0; i < rows.length; i += 1) {
    for (let j = i + 1; j < rows.length; j += 1) {
      const score = similarity(feats[i], feats[j]);
      if (score >= NEAR_DUPLICATE && normalize(rows[i].title) !== normalize(rows[j].title)) warnings.push(`#${rows[i].n} and #${rows[j].n} are near-duplicates (${Math.round(score * 100)}% shared); make them different angles`);
    }
  }
  const angles = new Set(rows.map((row) => row.angle).filter(Boolean));
  if (rows.some((row) => row.angle) && angles.size < 3) warnings.push(`${angles.size} angle(s); spread the titles over at least 3`);
  return { count: rows.length, angles: [...angles], rows, errors, warnings, notes };
}

function printReport(report) {
  console.log(`${report.count} title(s)${report.angles.length ? ` in ${report.angles.length} angle(s)` : ""}\n`);
  let angle;
  for (const row of report.rows) {
    if (row.angle && row.angle !== angle) console.log(`  [${(angle = row.angle)}]`);
    const flag = row.length > TITLE_MAX ? " !" : row.length > FRONT_GUIDE ? " ~" : "  ";
    console.log(`  #${String(row.n).padEnd(3)}${String(row.length).padStart(4)}${flag} ${row.title}`);
  }
  console.log("\n  (! over YouTube's 100-character limit, ~ over 60: guidance only)");
  for (const [name, list] of [["error", report.errors], ["warning", report.warnings], ["note", report.notes]]) {
    if (list.length > 0) console.log(`\n${list.map((line) => `${name}: ${line}`).join("\n")}`);
  }
  console.log(`\n${report.errors.length} error(s), ${report.warnings.length} warning(s)`);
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
  let titles;
  try {
    const text = readFileSync(args.file, "utf8");
    titles = args.file.toLowerCase().endsWith(".json") ? titlesFromJson(JSON.parse(text)) : titlesFromMarkdown(text, args.section);
  } catch (error) {
    console.error(`error: cannot read titles from ${args.file}: ${error.code === "ENOENT" ? "file not found" : error.message}`);
    process.exit(2);
  }
  const report = checkTitles(titles, { min: args.min });
  if (args.json) console.log(JSON.stringify(report, null, 2));
  else printReport(report);
  process.exit(report.errors.length > 0 ? 1 : 0);
}

main();
