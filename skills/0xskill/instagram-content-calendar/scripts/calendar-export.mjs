#!/usr/bin/env node
// Check an Instagram content plan (JSON) and write it as a calendar file, a table and a document.
// No npm packages. Node 18+.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { toCsv, toMarkdown } from "./lib/documents.mjs";
import { DEFAULT_REMINDER, toIcs, utcStamp, zonedToUtc } from "./lib/ics.mjs";
import { DEFAULT_LABELS, FEED_FORMATS, FORMATS, blanksOf, missingFacts, planProblems, sortPosts, weeksOf } from "./lib/plan.mjs";

const HELP = `calendar-export.mjs - check an Instagram content plan and write the calendar files

Usage:
  node scripts/calendar-export.mjs <plan.json> [--out <folder>] [--dates iso|us]

Writes calendar.ics (Google, Apple and Outlook calendars), calendar.csv (Notion, Google Sheets) and
calendar.md (to read) into the folder of the plan, or into --out.

Plan:
{
  "title": "Bike shop, spring tune-ups",
  "account": "@your.account",
  "timezone": "Australia/Sydney",        the zone the times below are in
  "start": "2027-09-01", "end": "2027-09-21",
  "perWeek": 5,                          or per format: {"reel": 2, "carousel": 1, "photo": 1}
  "overview": "...",                     optional, two or three sentences at the top of calendar.md
  "goal": {"say": ["book", "link in bio"], "from": "2027-09-06", "until": "2027-09-18"},
                                         optional, for sign-ups, orders or bookings: the words that
                                         tell people how to act, first and last day they can
  "needs": ["The price, if you want it in the 6 September post"],
                                         optional: facts the user could add, listed at the top
  "eventMinutes": 30, "reminderMinutes": 30,                  optional
  "language": "ja", "labels": {"caption": "...", ...},        optional, for plans not in English
  "posts": [ {
    "date": "2027-09-01", "time": "07:15",
    "format": "reel",                    ${FORMATS.join(" | ")}
    "title": "What the post is, a few words",
    "make": "What to film, design or show, with the words on screen or on each slide",
    "caption": "Hook line\\n\\nBody\\n\\nCall to action\\n\\n#upto #five #hashtags"
  } ]
}
A story needs no caption and may have no time (it becomes an all-day entry).
A fact a post cannot do without goes in as a [BRACKET]; the script lists each one once at the top
of calendar.md, and in the event of its post.
Every event gets one reminder: "reminderMinutes" before the post, 9:00 for an all-day entry.
Labels: ${Object.keys(DEFAULT_LABELS).join(", ")}.

Checked: dates inside start to end, times, time zone, posts per week (weeks are blocks of seven days
from "start"), a full caption for every ${FEED_FORMATS.join(", ")}, at most 5 hashtags, 2,200
characters and 20 mentions, a first line that shows before "more", one call to action per caption,
no two posts at one time or with the same opening words, and with a "goal", more than half of the
posts in its days say how to act.

  --dates us   write CSV dates as MM/DD/YYYY, which Notion's import documents; the default
               YYYY-MM-DD suits Google Sheets

Exit code: 0 files written, 1 problems listed and nothing written, 2 wrong input.`;

class InputError extends Error {}

function parseArgs(argv) {
  const args = { file: null, out: null, dates: "iso", help: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") args.help = true;
    else if (arg === "--out" || arg === "--dates") {
      if (argv[i + 1] === undefined) throw new InputError(`${arg} needs a value`);
      args[arg.slice(2)] = argv[(i += 1)];
    } else if (arg.startsWith("--")) throw new InputError(`unknown option ${arg} (see --help)`);
    else if (args.file === null) args.file = arg;
    else throw new InputError("one plan at a time");
  }
  if (!["iso", "us"].includes(args.dates)) throw new InputError("--dates must be iso or us");
  return args;
}

function readPlan(file) {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    throw new InputError(`cannot read ${file}: ${error.code === "ENOENT" ? "file not found" : error.message}`);
  }
}

function report(plan) {
  for (const week of weeksOf(plan)) {
    const counts = FORMATS.map((format) => [format, week.posts.filter((post) => post.format === format).length]).filter(([, count]) => count > 0);
    console.log(`week ${week.number}, ${week.from} to ${week.to}: ${counts.map(([format, count]) => `${count} ${format}`).join(", ") || "nothing"}`);
  }
  const timed = plan.posts.find((post) => post.time);
  if (timed) console.log(`times: ${timed.date} ${timed.time} in ${plan.timezone} is ${utcStamp(zonedToUtc(timed.date, timed.time, plan.timezone))} in the file`);
  console.log(`reminders: one in every event, ${plan.reminderMinutes ?? DEFAULT_REMINDER} minutes before the post${plan.posts.some((post) => !post.time) ? ", 9:00 on the day for all-day entries" : ""}`);
  const captions = plan.posts.filter((post) => post.caption);
  const waiting = captions.filter((post) => blanksOf({ caption: post.caption }).length > 0);
  console.log(`captions: ${captions.length - waiting.length} of ${captions.length} can be posted as they are`);
  const facts = missingFacts(plan);
  if (facts.length > 0) {
    console.log("missing facts (write around each one the post does not need, tell the user the rest):");
    for (const { fact, posts } of facts) console.log(`  - ${fact}: ${posts.map((post) => `${post.date} "${post.title}"`).join(", ")}`);
  }
}

function run({ file, out, dates }) {
  const plan = readPlan(file);
  const problems = planProblems(plan);
  if (problems.length > 0) {
    console.error(`${problems.length} problem(s) in the plan, nothing written:`);
    for (const problem of problems) console.error(`  - ${problem}`);
    return 1;
  }
  const sorted = { ...plan, posts: sortPosts(plan.posts) };
  const labels = { ...DEFAULT_LABELS, ...plan.labels };
  const folder = out ?? dirname(file);
  mkdirSync(folder, { recursive: true });
  const files = { "calendar.ics": toIcs(sorted, labels), "calendar.csv": toCsv(sorted, labels, dates), "calendar.md": toMarkdown(sorted, labels) };
  for (const [name, content] of Object.entries(files)) writeFileSync(join(folder, name), content);
  console.log(`wrote ${Object.keys(files).join(", ")} to ${folder}`);
  report(sorted);
  return 0;
}

try {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || args.file === null) {
    console.log(HELP);
    process.exitCode = args.help ? 0 : 2;
  } else {
    process.exitCode = run(args);
  }
} catch (error) {
  console.error(`error: ${error.message}`);
  process.exitCode = 2;
}
