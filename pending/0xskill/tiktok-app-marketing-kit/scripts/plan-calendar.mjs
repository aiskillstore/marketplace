#!/usr/bin/env node
// Turns a posting plan (JSON) into dated CSV and Markdown files. Zero dependencies, Node 18+.

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";

const HELP = `Usage: node scripts/plan-calendar.mjs <plan.json> [options]

Reads a posting plan and writes <name>.csv and <name>.md with real dates and
weekdays. Day 1 is the start date.

plan.json:
  {
    "start": "2026-11-16",          (YYYY-MM-DD; or pass --start)
    "days": 14,                      (optional, default 14)
    "posts": [
      { "day": 1, "time": "18:30", "format": "Video", "angle": "Old way vs new way",
        "hook": "...", "asset": "S1", "cta": "...", "spark": true, "notes": "..." }
    ]
  }
  Required per post: day, format, angle, hook. Optional: time (HH:MM), asset,
  cta, spark (true/false), notes.

Options:
  --start <date>     start date, overrides "start" in the file
  --out-dir <dir>    where to write the files (default: the plan's folder)
  --name <base>      file name without extension (default: posting-plan)
  --kit <file.md>    kit Markdown file; warns when a post's asset ID is not in it
  --bom              add a UTF-8 byte order mark to the CSV (helps Excel with accents)
  --help             show this help

Errors (exit 1): invalid JSON, bad dates, posts outside the plan's days,
missing required fields. Warnings: one angle above 40% of posts, the same
angle three times in a row, more than 2 posts on one day, unknown asset IDs.`;

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const COLUMNS = ["Date", "Weekday", "Time", "Format", "Angle", "Hook", "Asset", "CTA", "Spark candidate", "Notes"];

function usage(message) {
  console.error(`plan-calendar: ${message}`);
  process.exit(2);
}

function parseArgs(argv) {
  const options = { name: "posting-plan", bom: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") return { help: true };
    if (arg === "--bom") options.bom = true;
    else if (["--start", "--out-dir", "--name", "--kit"].includes(arg)) {
      const value = argv[i + 1];
      if (!value || value.startsWith("--")) usage(`${arg} needs a value`);
      options[{ "--start": "start", "--out-dir": "outDir", "--name": "name", "--kit": "kit" }[arg]] = value;
      i += 1;
    } else if (arg.startsWith("-")) usage(`unknown option ${arg}. Run with --help.`);
    else if (options.file) usage(`only one plan at a time (got "${options.file}" and "${arg}")`);
    else options.file = arg;
  }
  return options;
}

function parseDate(text) {
  const match = DATE.exec(text ?? "");
  if (!match) return null;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return date.toISOString().slice(0, 10) === text ? date : null;
}

function addDays(date, days) {
  return new Date(date.getTime() + days * 86400000);
}

function csvCell(value) {
  const text = String(value ?? "");
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

const mdCell = (value) => String(value ?? "").replace(/\|/g, "\\|").replace(/\r?\n/g, " ");

function validate(plan, start) {
  const errors = [];
  const days = plan.days ?? 14;
  if (!Number.isInteger(days) || days < 1 || days > 366) errors.push(`"days" must be a whole number from 1 to 366`);
  if (!Array.isArray(plan.posts) || plan.posts.length === 0) errors.push(`"posts" must be a non-empty list`);
  const rows = [];
  (Array.isArray(plan.posts) ? plan.posts : []).forEach((post, index) => {
    const label = `post ${index + 1}`;
    if (!Number.isInteger(post.day) || post.day < 1 || post.day > days) {
      errors.push(`${label}: "day" must be a whole number from 1 to ${days}`);
      return;
    }
    for (const field of ["format", "angle", "hook"]) {
      if (typeof post[field] !== "string" || post[field].trim() === "") errors.push(`${label}: "${field}" is required`);
    }
    if (post.time !== undefined && !TIME.test(post.time)) errors.push(`${label}: "time" must be HH:MM (24-hour)`);
    const date = addDays(start, post.day - 1);
    rows.push({
      day: post.day,
      time: post.time ?? "",
      date: date.toISOString().slice(0, 10),
      weekday: WEEKDAYS[date.getUTCDay()],
      format: post.format,
      angle: post.angle,
      hook: post.hook,
      asset: post.asset ?? "",
      cta: post.cta ?? "",
      spark: post.spark === true ? "yes" : "",
      notes: post.notes ?? "",
    });
  });
  rows.sort((a, b) => a.day - b.day || a.time.localeCompare(b.time));
  return { errors, rows, days };
}

function warn(rows, kitText) {
  const warnings = [];
  const byAngle = new Map();
  const byDay = new Map();
  for (const row of rows) {
    byAngle.set(row.angle, (byAngle.get(row.angle) ?? 0) + 1);
    byDay.set(row.date, (byDay.get(row.date) ?? 0) + 1);
  }
  for (const [angle, count] of byAngle) {
    if (rows.length >= 5 && count / rows.length > 0.4) {
      warnings.push(`angle "${angle}" is ${count} of ${rows.length} posts (over 40%); mix in other angles`);
    }
  }
  for (let i = 2; i < rows.length; i += 1) {
    if (rows[i].angle === rows[i - 1].angle && rows[i].angle === rows[i - 2].angle) {
      warnings.push(`angle "${rows[i].angle}" runs three posts in a row ending ${rows[i].date}`);
    }
  }
  for (const [date, count] of byDay) {
    if (count > 2) warnings.push(`${date} has ${count} posts; spread them out unless that is deliberate`);
  }
  if (kitText !== null) {
    for (const row of rows) {
      if (row.asset && !new RegExp(`\\b${row.asset.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(kitText)) {
        warnings.push(`asset "${row.asset}" (${row.date}) does not appear in the kit file`);
      }
    }
  }
  return { warnings, byAngle };
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) return console.log(HELP);
  if (!options.file) usage("pass the plan JSON file. Run with --help for usage.");

  let plan;
  try {
    plan = JSON.parse(await readFile(options.file, "utf8"));
  } catch (error) {
    console.error(`plan-calendar: cannot read "${options.file}" as JSON (${error.code ?? error.message})`);
    process.exit(1);
  }
  const startText = options.start ?? plan.start;
  const start = parseDate(startText);
  if (!start) {
    console.error(`plan-calendar: start date "${startText ?? ""}" must be a real date in YYYY-MM-DD form`);
    process.exit(1);
  }
  const { errors, rows, days } = validate(plan, start);
  if (errors.length > 0) {
    for (const line of errors) console.error(`ERROR ${line}`);
    process.exit(1);
  }

  let kitText = null;
  if (options.kit) {
    try {
      kitText = await readFile(options.kit, "utf8");
    } catch (error) {
      usage(`cannot read kit file "${options.kit}" (${error.code ?? error.message})`);
    }
  }
  const { warnings, byAngle } = warn(rows, kitText);

  const outDir = resolve(options.outDir ?? dirname(options.file));
  await mkdir(outDir, { recursive: true });
  const values = (row) => [row.date, row.weekday, row.time, row.format, row.angle, row.hook, row.asset, row.cta, row.spark, row.notes];
  const csv = [COLUMNS, ...rows.map(values)].map((line) => line.map(csvCell).join(",")).join("\r\n") + "\r\n";
  const end = addDays(start, days - 1).toISOString().slice(0, 10);
  const md = [
    `Plan: ${start.toISOString().slice(0, 10)} to ${end} (${days} days, ${rows.length} posts)`,
    "",
    `| ${COLUMNS.join(" | ")} |`,
    `| ${COLUMNS.map(() => "---").join(" | ")} |`,
    ...rows.map((row) => `| ${values(row).map(mdCell).join(" | ")} |`),
    "",
    `Angle mix: ${[...byAngle].map(([angle, count]) => `${angle} ${count}`).join(", ")}`,
    "",
  ].join("\n");
  const csvPath = join(outDir, `${options.name}.csv`);
  const mdPath = join(outDir, `${options.name}.md`);
  await writeFile(csvPath, (options.bom ? "﻿" : "") + csv);
  await writeFile(mdPath, md);

  console.log(`Wrote ${csvPath}`);
  console.log(`Wrote ${mdPath}`);
  console.log(`${rows.length} posts from ${start.toISOString().slice(0, 10)} to ${end}`);
  for (const line of warnings) console.log(`WARNING ${line}`);
}

main();
