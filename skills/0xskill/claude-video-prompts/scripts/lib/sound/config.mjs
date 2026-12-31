// Reading and checking sound.json, the one source of truth for voice, music, effects and quiet.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { lineUnits, normalizeWord, scriptTokens } from "./align.mjs";
import { LEVELS, bedProblem } from "./beds.mjs";
import { AMBIENCES, EFFECTS } from "./names.mjs";

export const DEFAULTS = {
  files: { cues: "cues.json", cuesScript: "cues.js", soundtrack: "soundtrack.wav" },
  voice: { voice: "af_heart", speed: 1, gap: 0.15, first: 0.05 },
  tail: 0.8,
  mix: { duck: 9, lufs: -14, truePeak: -1.5, musicBelowVoice: 11 },
};

const fail = (where, message) => {
  throw new Error(`sound.json ${where}: ${message}`);
};

const isTime = (ref) => typeof ref === "number" || (ref && typeof ref === "object" && (typeof ref.line === "string" || ref.end === true));

const checkTime = (where, ref, optional = false) => {
  if (ref === undefined && optional) return;
  if (!isTime(ref)) fail(where, `${JSON.stringify(ref)} is not a time (seconds, { "line": id, "edge", "word", "offset" } or { "end": true, "offset" })`);
};

const checkKeys = (where, object, allowed) => {
  for (const key of Object.keys(object)) if (!allowed.includes(key)) fail(where, `unknown field "${key}" (allowed: ${allowed.join(", ")})`);
};

/** Validate the parsed sound.json and fill defaults. Throws one clear message per problem. */
export const checkConfig = (raw) => {
  checkKeys("", raw, ["length", "tail", "files", "voice", "music", "effects", "ambience", "quiet", "mix"]);
  checkKeys("files", raw.files ?? {}, Object.keys(DEFAULTS.files));
  const voice = { ...DEFAULTS.voice, ...raw.voice, lines: raw.voice?.lines ?? [] };
  checkKeys("voice", voice, ["voice", "speed", "gap", "first", "names", "lines"]);
  const names = voice.names ?? [];
  if (!Array.isArray(names) || names.some((n) => typeof n !== "string" || !/^\S+$/.test(n))) fail("voice.names", "a list of single words: names the recogniser may spell differently");
  const ids = new Set();
  voice.lines.forEach((line, i) => {
    const where = `voice.lines[${i}]`;
    checkKeys(where, line, ["id", "text", "voice", "speed", "at", "gap", "file", "captions", "show"]);
    if (!/^[\w-]+$/.test(String(line.id ?? ""))) fail(where, `"id" must be letters, digits, - or _`);
    if (ids.has(line.id)) fail(where, `the id "${line.id}" is used twice`);
    ids.add(line.id);
    if (!String(line.text ?? "").trim()) fail(where, `"text" is empty: it is what the captions show and what verify listens for`);
    if (line.show !== undefined) {
      const pairs = Object.entries(line.show ?? {});
      if (typeof line.show !== "object" || !pairs.length || pairs.some(([, shown]) => typeof shown !== "string" || !shown.trim())) fail(where, `"show" maps spoken words to what the captions show, e.g. { "sixteen by nine": "16:9" }`);
      try {
        lineUnits(scriptTokens(line.text), line.show);
      } catch (error) {
        fail(where, error.message);
      }
    }
    if (line.at !== undefined && line.gap !== undefined) fail(where, `give "at" or "gap", not both`);
    checkTime(`${where}.at`, line.at, true);
    const speed = line.speed ?? voice.speed;
    if (!(speed >= 0.5 && speed <= 2)) fail(where, `"speed" must be between 0.5 and 2`);
  });
  const music = raw.music ?? null;
  if (music) {
    checkKeys("music", music, ["bed", "file", "bpm", "start", "gain", "sections"]);
    const problem = music.file ? undefined : bedProblem(music);
    if (problem) fail("music", `${problem}; or give "file"`);
    checkTime("music.start", music.start, true);
    (music.sections ?? []).forEach((s, i) => {
      checkKeys(`music.sections[${i}]`, s, ["at", "level", "snap"]);
      checkTime(`music.sections[${i}].at`, s.at);
      if (!LEVELS.includes(s.level)) fail(`music.sections[${i}]`, `"level" must be one of ${LEVELS.join(", ")}`);
    });
  }
  (raw.effects ?? []).forEach((e, i) => {
    checkKeys(`effects[${i}]`, e, ["id", "sound", "at", "until", "count", "gain", "pan", "snap", "seed"]);
    if (e.id !== undefined && !/^[\w-]+$/.test(String(e.id))) fail(`effects[${i}]`, `"id" must be letters, digits, - or _`);
    if (!(e.sound in EFFECTS)) fail(`effects[${i}]`, `"sound" must be one of ${Object.keys(EFFECTS).join(", ")}`);
    checkTime(`effects[${i}].at`, e.at);
    checkTime(`effects[${i}].until`, e.until, true);
    if (e.sound === "riser" && e.until === undefined) fail(`effects[${i}]`, `a riser needs "until": the moment it lands`);
  });
  (raw.ambience ?? []).forEach((a, i) => {
    checkKeys(`ambience[${i}]`, a, ["sound", "file", "from", "to", "gain", "fade"]);
    if (!a.file && !(a.sound in AMBIENCES)) fail(`ambience[${i}]`, `"sound" must be one of ${Object.keys(AMBIENCES).join(", ")}, or give "file"`);
    checkTime(`ambience[${i}].from`, a.from);
    checkTime(`ambience[${i}].to`, a.to);
  });
  (raw.quiet ?? []).forEach((q, i) => {
    checkKeys(`quiet[${i}]`, q, ["from", "to", "keep"]);
    checkTime(`quiet[${i}].from`, q.from);
    checkTime(`quiet[${i}].to`, q.to);
    for (const k of q.keep ?? []) if (!["music", "ambience"].includes(k)) fail(`quiet[${i}].keep`, `"${k}" can only be "music" or "ambience"`);
  });
  return {
    ...raw,
    tail: raw.tail ?? DEFAULTS.tail,
    files: { ...DEFAULTS.files, ...raw.files },
    mix: { ...DEFAULTS.mix, ...raw.mix },
    voice: { ...voice, lines: voice.lines.map((line) => withNames(line, names)) },
    music,
  };
};

/** A line with the names from voice.names that it says (verify accepts close spellings of those). */
const withNames = (line, names) => {
  const said = new Set(scriptTokens(line.text).map(normalizeWord));
  const own = names.filter((n) => said.has(normalizeWord(n)));
  return own.length ? { ...line, names: own } : line;
};

/** sound.json from a project folder, checked; with the work folder for cached audio. */
export const loadConfig = (projectDir) => {
  const path = join(projectDir, "sound.json");
  if (!existsSync(path)) throw new Error(`no sound.json in ${projectDir} (see references/sound.md for the format)`);
  let raw;
  try {
    raw = JSON.parse(readFileSync(path, "utf8"));
  } catch (error) {
    throw new Error(`sound.json is not valid JSON: ${error.message}`);
  }
  return { ...checkConfig(raw), projectDir, work: join(projectDir, ".sound") };
};
