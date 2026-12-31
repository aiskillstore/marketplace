#!/usr/bin/env node
// Is everything here that this skill needs? One line each, and what to do about what is missing.
import { spawnSync } from "node:child_process";
import { statfsSync } from "node:fs";
import { homedir, totalmem } from "node:os";
import { findChrome } from "./lib/chrome.mjs";
import { modelNote } from "./lib/models.mjs";

const HELP = { darwin: "brew install ffmpeg", win32: "winget install Gyan.FFmpeg", linux: "sudo apt install ffmpeg" }[process.platform] ?? "https://ffmpeg.org/download.html";
let bad = 0;
const say = (ok, name, text) => { if (!ok) bad += 1; console.log(`${ok ? "ok  " : "MISS"}  ${name.padEnd(8)} ${text}`); };
const ask = (cmd, args) => { const r = spawnSync(cmd, args, { encoding: "utf8" }); return r.status === 0 ? r.stdout : null; };

const node = Number(process.versions.node.split(".")[0]);
say(node >= 22, "node", node >= 22 ? process.version : `${process.version}; version 22 or newer is needed: https://nodejs.org`);
const ffmpeg = ask("ffmpeg", ["-hide_banner", "-encoders"]);
say(ffmpeg?.includes("libx264"), "ffmpeg", ffmpeg ? (ffmpeg.includes("libx264") ? "with libx264" : `has no libx264: ${HELP}`) : `not found: ${HELP}`);
say(ask("ffprobe", ["-version"]) !== null, "ffprobe", "comes with FFmpeg");
let chrome = null;
try { chrome = findChrome(); } catch { /* reported below */ }
say(Boolean(chrome), "chrome", chrome ?? "not found: install Google Chrome, or set CHROME_PATH to a Chromium, Edge or Brave program");
const free = statfsSync(homedir());
const gb = (free.bavail * free.bsize) / 1e9;
say(gb > 3, "disk", `${gb.toFixed(0)} GB free (the project needs about 300 MB, a 4 minute film up to 1 GB, the models 1.3 GB)`);
const memory = totalmem() / 1e9;
say(memory > 7.5, "memory", `${memory.toFixed(0)} GB (listening takes up to 5 GB; with less, use an .lrc or .srt file)`);
console.log(`\n${modelNote()}`);
if (bad) { console.log(`\n${bad} thing(s) missing. Tell the user the line above and what installs it; do not install programs without asking.`); process.exitCode = 1; }
