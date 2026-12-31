// Speaking and listening through HyperFrames: Kokoro text-to-speech and word-level transcription.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { run } from "./audio.mjs";

export const HYPERFRAMES = "hyperframes@0.9.33";
const npx = process.platform === "win32" ? "npx.cmd" : "npx";

/** Speak `text` into `out` (WAV) with a Kokoro voice. The text goes through a file, so it is never read as a flag. */
export const speak = (text, { voice, speed, out, python }) => {
  const dir = mkdtempSync(join(tmpdir(), "sound-tts-"));
  try {
    const file = join(dir, "line.txt");
    writeFileSync(file, text);
    run(npx, ["-y", HYPERFRAMES, "tts", file, "--voice", voice, "--speed", String(speed), "--output", out], { env: { HYPERFRAMES_PYTHON: python } });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

/** Words heard in an audio or video file: [{ w, start, end }] in seconds. */
export const transcribe = (file) => {
  const dir = mkdtempSync(join(tmpdir(), "sound-asr-"));
  try {
    const { stdout } = run(npx, ["-y", HYPERFRAMES, "transcribe", file, "--json", "--dir", dir, "--language", "en"]);
    const lines = String(stdout).trim().split("\n").filter((l) => l.startsWith("{"));
    const result = JSON.parse(lines.at(-1));
    if (!result.ok) throw new Error(`transcription failed: ${JSON.stringify(result)}`);
    const data = JSON.parse(readFileSync(result.transcriptPath, "utf8"));
    const words = Array.isArray(data) ? data : (data.words ?? []);
    return { engine: result.engine, words: words.map((w) => ({ w: String(w.text ?? w.word).trim(), start: Number(w.start), end: Number(w.end) })) };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};
