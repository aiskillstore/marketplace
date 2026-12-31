#!/usr/bin/env node
// Checks a finished metadata pack against YouTube's limits and its own phrase list. See --help.

import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";

import {
  checkChapters,
  checkDescription,
  checkHashtags,
  checkTags,
  checkTitle,
  parseTime,
} from "./lib/limits.mjs";
import { FIELDS, parsePack } from "./lib/pack.mjs";
import { recall } from "./lib/phrase-store.mjs";
import { checkPhraseUse } from "./lib/phrase-use.mjs";

const HELP = `Usage: node check-metadata.mjs <pack.md> [--length 12:34]

Reads the fenced blocks of the pack whose info string is one of
  ${Object.values(FIELDS).join(", ")}
and checks them against YouTube's limits (references/youtube-limits.md). Tags are separated by
commas, other titles and phrases stand one on a line. Everything outside those blocks is yours.

A phrase in search-phrases must have come back REAL from search-phrases.mjs check within the last
day on this computer. --length is the length of the video and lets the last chapter be measured.

Works offline. Exit code: 0 without errors (warnings allowed), 1 otherwise. Node >= 18, no packages.`;

const LABEL = { error: "ERROR", warn: "WARN ", info: "INFO ", ok: "OK   " };

function checkPack(pack, remembered, videoLength = null) {
  return [
    ...checkTitle(pack.title, "title"),
    ...pack.otherTitles.flatMap((title, i) => checkTitle(title, `other title ${i + 1}`)),
    ...checkDescription(pack.description),
    ...(pack.description ? checkChapters(pack.description, videoLength) : []),
    ...checkHashtags(pack.title, pack.description),
    ...checkTags(pack.tags),
    ...checkPhraseUse(pack, remembered),
  ];
}

async function main(argv) {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: { length: { type: "string" }, help: { type: "boolean", short: "h", default: false } },
  });
  if (values.help) {
    console.log(HELP);
    return 0;
  }
  if (positionals.length !== 1) throw new Error("Give the path of one pack in Markdown. See --help.");
  const videoLength = values.length === undefined ? null : parseTime(values.length);
  if (values.length !== undefined && videoLength === null) throw new Error("--length takes mm:ss or h:mm:ss.");
  const pack = parsePack(await readFile(positionals[0], "utf8"));
  const findings = checkPack(pack, await recall(), videoLength);
  findings.forEach(({ level, field, message }) => console.log(`${LABEL[level]} ${field}: ${message}`));
  const count = (level) => findings.filter((finding) => finding.level === level).length;
  console.log(`\n${count("error")} error(s), ${count("warn")} warning(s).`);
  return count("error") > 0 ? 1 : 0;
}

try {
  process.exitCode = await main(process.argv.slice(2));
} catch (error) {
  console.error(error.code === "ENOENT" ? `File not found: ${error.path}` : error.message);
  process.exitCode = 1;
}
