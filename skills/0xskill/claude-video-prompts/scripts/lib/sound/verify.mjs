// sound.mjs verify: listen to the finished file. Loudness, true peak, silent stretches, the words
// heard against the script, and the caption times against when each word is heard.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { compareWords, lineUnits } from "./align.mjs";
import { loudness, run } from "./audio.mjs";
import { hearLines } from "./listen.mjs";

/** A timed line's units (words, and phrases shown differently); its first word is marked. */
const unitsOf = (line) =>
  lineUnits(
    line.words.map((w) => w.w),
    line.show,
    line.names,
  ).map((u, k) => ({ ...u, first: k === 0 }));

/** Every line's units with indexes into the whole script. */
const scriptUnits = (lines) =>
  lines.reduce(({ units, base }, line) => ({ units: [...units, ...unitsOf(line).map((u) => ({ ...u, from: u.from + base, to: u.to + base }))], base: base + line.words.length }), { units: [], base: 0 }).units;

/**
 * How badly a hearing fits a timed line: missing words first, then words heard more than `tolerance`
 * from their cue. A line that fits badly is heard again alone (a recogniser can place a line's
 * first word late after a long pause in the voice), and the better hearing is kept.
 */
const misfit = (tolerance) => (line, heard) => {
  const { differences, offsets } = compareWords(line.words, heard, unitsOf(line));
  return differences.length * 1000 + offsets.filter((o) => Math.abs(o.offset) > tolerance).length;
};

/** Stretches quieter than -50 dB for at least `min` seconds: [{ from, to }]. */
export const silentStretches = (file, min = 1.0) => {
  const { stderr } = run("ffmpeg", ["-hide_banner", "-nostats", "-i", file, "-vn", "-af", `silencedetect=noise=-50dB:d=${min}`, "-f", "null", "-"]);
  const text = String(stderr);
  const starts = [...text.matchAll(/silence_start: (-?[\d.]+)/g)].map((m) => Number(m[1]));
  const ends = [...text.matchAll(/silence_end: ([\d.]+)/g)].map((m) => Number(m[1]));
  return starts.map((from, i) => ({ from, to: ends[i] ?? Infinity }));
};

const row = (ok, label, detail) => `${ok ? "ok  " : "FAIL"}  ${label.padEnd(18)} ${detail}`;

export const verifyFile = (file, { projectDir, tolerance = 0.15, lufs = -14, truePeak = -1, log = console.log } = {}) => {
  const rows = [];
  const level = loudness(file);
  rows.push([Math.abs(level.lufs - lufs) <= 1, "loudness", `${level.lufs} LUFS (target ${lufs} ± 1)`]);
  rows.push([level.truePeak <= truePeak, "true peak", `${level.truePeak} dBTP (at most ${truePeak})`]);
  const cuesPath = projectDir ? join(projectDir, JSON.parse(readFileSync(join(projectDir, "sound.json"), "utf8")).files?.cues ?? "cues.json") : null;
  const cues = cuesPath && existsSync(cuesPath) ? JSON.parse(readFileSync(cuesPath, "utf8")) : null;
  const allowed = cues?.quiet ?? [];
  const silent = silentStretches(file).filter((s) => !allowed.some((q) => s.from >= q.from - 0.3 && s.to <= q.to + 0.3));
  rows.push([silent.length === 0, "silence", silent.length ? silent.map((s) => `${s.from.toFixed(2)}–${s.to.toFixed(2)} s`).join(", ") : "no unplanned silent stretch"]);
  if (cues?.lines?.length) {
    const heard = hearLines(file, cues.lines, misfit(tolerance));
    const script = cues.lines.flatMap((l) => l.words);
    const { differences, offsets } = compareWords(script, heard.lines.flat(), scriptUnits(cues.lines));
    rows.push([differences.length === 0, "words", differences.length ? differences.map((d) => `"${d.script}" heard as "${d.heard || "nothing"}"`).join("; ") : `all ${script.length} script words heard (${heard.engine})`]);
    const within = offsets.filter((o) => Math.abs(o.offset) <= tolerance).length;
    const worst = [...offsets].sort((a, b) => Math.abs(b.offset) - Math.abs(a.offset)).slice(0, 3);
    const share = offsets.length ? within / offsets.length : 1;
    rows.push([share >= 0.95 && Math.abs(worst[0]?.offset ?? 0) <= 2 * tolerance, "caption timing", `${within}/${offsets.length} words within ${tolerance} s; worst ${worst.map((o) => `"${o.w}" ${o.offset > 0 ? "+" : ""}${o.offset} s at ${o.at} s`).join(", ")}`]);
  }
  for (const [ok, label, detail] of rows) log(row(ok, label, detail));
  return { ok: rows.every(([ok]) => ok), level };
};
