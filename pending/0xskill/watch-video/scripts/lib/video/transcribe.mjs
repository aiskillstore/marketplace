// Speech to timed words on this computer, through `hyperframes transcribe` (Parakeet when it is installed
// and knows the language, otherwise whisper.cpp). The sound never leaves the machine.
import { existsSync, readdirSync } from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { run } from "./tools.mjs";

export const HYPERFRAMES = "hyperframes@0.9.33";
/** One model for every language, so nothing is downloaded twice. */
const MODEL = "small";
/** Fewer words than this in half a minute can be music mistaken for speech, in any language. */
const FEW_WORDS = 8;
const CACHE = process.env.HYPERFRAMES_CACHE_DIR ?? join(homedir(), ".cache", "hyperframes");
const MODEL_FILE = join(CACHE, "whisper", "models", `ggml-${MODEL}.bin`);
const windows = process.platform === "win32";
const PRIVATE = { HYPERFRAMES_NO_TELEMETRY: "1", HYPERFRAMES_NO_UPDATE_CHECK: "1", DO_NOT_TRACK: "1" };

export const SPEECH_NOTE = `Turning speech into text needs a one-time download, all free and kept on this computer:
  ${HYPERFRAMES} from npm (about 120 MB), whisper.cpp (Homebrew on macOS, built with cmake elsewhere)
  and its "${MODEL}" speech model (about 470 MB). Nothing is uploaded.
Ask the user, then run the same command with --install. A caption file (--captions file.srt) works instead.`;

/** Node starts npx's own script on Windows, where npx.cmd cannot be started without a shell. */
const npx = (args) => (windows ? [process.execPath, [join(dirname(process.execPath), "node_modules", "npm", "bin", "npx-cli.js"), ...args]] : ["npx", args]);

const whisperPath = () => {
  const name = windows ? "whisper-cli.exe" : "whisper-cli";
  const built = join(CACHE, "whisper", "whisper.cpp", "build");
  const places = [process.env.HYPERFRAMES_WHISPER_PATH, ...(process.env.PATH ?? "").split(delimiter).map((dir) => join(dir, name)), join("/opt/homebrew/bin", name), join("/usr/local/bin", name), join(built, "bin", name), join(built, "bin", "Release", name)];
  return places.find((path) => path && existsSync(path));
};

const hasParakeet = () => existsSync(join(CACHE, "parakeet")) && readdirSync(join(CACHE, "parakeet")).length > 0;
/** whisper.cpp itself, when it and its model are on this computer: { cli, model }, otherwise null. */
export const whisperHere = () => {
  const cli = whisperPath();
  return cli && existsSync(MODEL_FILE) ? { cli, model: MODEL_FILE } : null;
};

/**
 * The sound of a file (or of a part of it) as 16 kHz mono WAV, the form speech models take. Sound that starts
 * later than the picture gets silence in front, so times stay times of the video.
 */
export const extractSpeech = (file, out, { from = 0, length } = {}) =>
  run("ffmpeg", ["-v", "error", "-y", "-ss", from.toFixed(3), ...(length ? ["-t", length.toFixed(3)] : []), "-i", file, "-map", "0:a:0", "-af", "aresample=async=1:first_pts=0", "-ac", "1", "-ar", "16000", out]);

const listen = async (wav, dir, args) => {
  const [cmd, start] = npx(["-y", HYPERFRAMES, "transcribe", wav, "--json", "--dir", dir, ...args]);
  const { stdout } = await run(cmd, start, { env: PRIVATE });
  const said = stdout.toString().trim().split("\n").filter((line) => line.startsWith("{"));
  const result = JSON.parse(said.at(-1) ?? "{}");
  if (!result.ok) throw new Error(`Transcription failed: ${result.error?.message ?? "no result"}`);
  const words = JSON.parse(await readFile(result.transcriptPath, "utf8"));
  return { engine: result.engine === "whisper" ? `whisper ${result.model}` : result.model, language: result.detectedLanguage, words: words.map(({ text, start, end }) => ({ w: text.trim(), start, end })).filter(({ w }) => w) };
};

/** The language spoken, from three ten-second samples across the film; English when hardly a word is heard in them. */
const detectLanguage = async (wav, dir, duration) => {
  const starts = duration <= 30 ? [0] : [0.08, 0.45, 0.8].map((share) => share * (duration - 10));
  const sample = join(dir, "sample.wav");
  const inputs = starts.flatMap((from) => ["-ss", from.toFixed(2), "-t", duration <= 30 ? "30" : "10", "-i", wav]);
  await run("ffmpeg", ["-v", "error", "-y", ...inputs, "-filter_complex", `concat=n=${starts.length}:v=0:a=1`, sample]);
  const { language, words } = await listen(sample, dir, ["--engine", "whisper", "--model", MODEL]);
  return language && words.length >= FEW_WORDS * Math.min(1, duration / 30) ? language : "en";
};

/**
 * Whisper's pieces of text → whole words. A piece can hold part of a character (common in Japanese and
 * Chinese), so its bytes are joined to the next pieces until they are whole. `json` is the file whisper.cpp
 * writes with --output-json-full, read byte for byte ("latin1").
 */
export const wholeWords = (json) => {
  const pieces = JSON.parse(json).transcription.flatMap((s) => s.tokens).filter((t) => !t.text.startsWith("[_"));
  const decode = (bytes) => {
    const text = Buffer.from(bytes, "latin1").toString("utf8");
    return text.includes("\uFFFD") ? null : text;
  };
  const words = [];
  let held = null;
  for (const { text, offsets } of pieces) {
    held = held ? { bytes: held.bytes + text, start: held.start, end: offsets.to / 1000 } : { bytes: text, start: offsets.from / 1000, end: offsets.to / 1000 };
    const whole = decode(held.bytes);
    if (whole === null) continue;
    const last = words.at(-1);
    const joins = last && !/^\s/.test(whole) && (/^[\p{P}]/u.test(whole.trim()) || /[a-z0-9'’-]$/i.test(last.w));
    if (joins) words[words.length - 1] = { w: last.w + whole.trim(), start: last.start, end: held.end };
    else if (whole.trim()) words.push({ w: whole.trim(), start: held.start, end: held.end });
    held = null;
  }
  return words;
};

/** Ask whisper.cpp itself, for the languages whose characters `hyperframes transcribe` breaks apart. */
const listenWhole = async (wav, dir, language) => {
  const base = join(dir, "whole");
  const { cli, model } = whisperHere();
  await run(cli, ["--model", model, "--language", language, "--output-json-full", "--output-file", base, "--suppress-nst", "--no-prints", wav]);
  return wholeWords(await readFile(`${base}.json`, "latin1"));
};

/**
 * Words spoken in a video or sound file: { engine, language, words: [{ w, start, end }] }. `language` is a
 * code like "en"; without it, it is detected. Throws with code NEEDS_INSTALL when no speech model is on
 * this computer and `install` is false.
 */
export const transcribe = async (file, { duration, language, install = false } = {}) => {
  const parakeet = hasParakeet();
  if (!install && !whisperHere() && !(parakeet && language)) throw Object.assign(new Error(SPEECH_NOTE), { code: "NEEDS_INSTALL" });
  const dir = await mkdtemp(join(tmpdir(), "video-speech-"));
  try {
    const wav = join(dir, "speech.wav");
    await extractSpeech(file, wav);
    const spoken = language ?? (await detectLanguage(wav, dir, duration));
    const heard = await listen(wav, dir, ["--language", spoken, "--model", MODEL]);
    const broken = heard.words.some(({ w }) => w.includes("\uFFFD"));
    return { ...heard, language: spoken, words: broken ? await listenWhole(wav, dir, spoken) : heard.words };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
};
