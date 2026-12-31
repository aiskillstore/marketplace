// sound.mjs voice: make or read every line, trim it, place it, time each word on the whole voice
// track, and write cues.json (lines, words, caption groups and every resolved sound cue).
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { alignLine, compareWords, lineUnits } from "./align.mjs";
import { SR, decode, normalize, writeWav } from "./audio.mjs";
import { captionGroups } from "./captions.mjs";
import { kokoroPython } from "./python.mjs";
import { hearLines } from "./listen.mjs";
import { HYPERFRAMES, speak } from "./speech.mjs";
import { placeLines, resolvePlan } from "./timeline.mjs";

/** Cut silence from both ends: keep 20 ms before the first sound and 60 ms after the last (10 ms windows, -45 dBFS). */
export const trimSilence = (x, threshold = 0.0056) => {
  const win = Math.round(SR * 0.01);
  const loud = [];
  for (let i = 0; i + win <= x.length; i += win) {
    let s = 0;
    for (let k = i; k < i + win; k += 1) s += x[k] * x[k];
    if (Math.sqrt(s / win) > threshold) loud.push(i);
  }
  if (!loud.length) return x;
  const a = Math.max(0, loud[0] - Math.round(SR * 0.02));
  const b = Math.min(x.length, loud.at(-1) + win + Math.round(SR * 0.06));
  return x.slice(a, b);
};

const lineAudio = (config, line, python) => {
  if (line.file) return trimSilence(decode(join(config.projectDir, line.file))[0]);
  const voice = line.voice ?? config.voice.voice;
  const speed = line.speed ?? config.voice.speed;
  const key = createHash("sha1").update(JSON.stringify([line.text, voice, speed, HYPERFRAMES])).digest("hex").slice(0, 10);
  const cached = join(config.work, "lines", `${line.id}-${key}.wav`);
  if (!existsSync(cached)) {
    const raw = join(config.work, "lines", `${line.id}-${key}.raw.wav`);
    speak(line.text, { voice, speed, out: raw, python: python() });
    writeWav(cached, [trimSilence(decode(raw)[0])]);
    rmSync(raw);
  }
  return decode(cached)[0];
};

/** Write cues.json, and the same data as cues.js (`window.SOUND_CUES`) for pages that may not fetch. */
export const writeCues = (config, lines, plan, extra = {}) => {
  const cues = {
    kit: 1,
    length: plan.length,
    lines: lines.map(({ id, text, show, names, voice, start, end, words }) => ({ id, text, ...(show ? { show } : {}), ...(names ? { names } : {}), voice: voice ?? config.voice.voice, start, end, words })),
    captions: lines.length ? captionGroups(lines, { length: plan.length }) : [],
    beat: plan.music?.beat ?? null,
    music: plan.music,
    effects: plan.effects,
    ambience: plan.ambience,
    quiet: plan.quiet,
    ...extra,
  };
  const json = JSON.stringify(cues, null, 1);
  const path = join(config.projectDir, config.files.cues);
  writeFileSync(path, `${json}\n`);
  writeFileSync(join(config.projectDir, config.files.cuesScript), `window.SOUND_CUES = ${json};\n`);
  return { cues, path };
};

export const makeVoice = (config, { install = false, log = console.log } = {}) => {
  mkdirSync(join(config.work, "lines"), { recursive: true });
  let python = null;
  const getPython = () => (python ??= kokoroPython({ install, log }));
  const audio = Object.fromEntries(config.voice.lines.map((line) => [line.id, lineAudio(config, line, getPython)]));
  const placed = placeLines(
    config.voice.lines,
    Object.fromEntries(Object.entries(audio).map(([id, x]) => [id, x.length / SR])),
    config.voice,
  );
  const lastEnd = Math.max(0, ...placed.map((l) => l.end));
  const length = config.length ?? Math.round((lastEnd + config.tail) * 1000) / 1000;
  if (lastEnd > length) throw new Error(`the last line ends at ${lastEnd} s, after "length" ${length} s`);
  const track = new Float32Array(Math.round(length * SR));
  for (const line of placed) {
    const x = normalize(audio[line.id], 0.9);
    const at = Math.round(line.start * SR);
    for (let i = 0; i < x.length && at + i < track.length; i += 1) track[at + i] += x[i];
  }
  const voicePath = join(config.work, "voice.wav");
  writeWav(voicePath, [track]);
  const heard = hearLines(voicePath, placed);
  const lines = placed.map((line, i) => ({ ...line, words: alignLine(line, heard.lines[i]) }));
  const plan = resolvePlan(config, { length, lines });
  const { path } = writeCues(config, lines, plan, { engine: heard.engine });
  for (const [i, line] of lines.entries()) {
    const inLine = heard.lines[i];
    const units = lineUnits(
      line.words.map((w) => w.w),
      line.show,
      line.names,
    );
    const { differences } = compareWords(line.words, inLine, units);
    const note = differences.length ? `  heard differently: ${differences.map((d) => `"${d.script}" → "${d.heard}"`).join(", ")}` : "";
    log(`${line.id.padEnd(6)} ${line.start.toFixed(2).padStart(6)}–${line.end.toFixed(2).padEnd(6)} ${line.text}${note}`);
  }
  log(`voice: ${placed.length} lines, ${length} s → ${voicePath}; cues → ${path} (words timed by ${heard.engine})`);
  return { lines, length };
};
