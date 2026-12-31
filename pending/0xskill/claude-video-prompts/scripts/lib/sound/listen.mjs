// Hearing each spoken line: one pass over the whole track, then a closer listen to any line that pass
// missed words in. Parakeet can drop a line's first or last word when lines sit between long pauses;
// heard alone, with a little air around it, the line comes back whole.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { missingWords, pickHeard, wordsNear } from "./align.mjs";
import { run } from "./audio.mjs";
import { transcribe } from "./speech.mjs";

const PAD = 0.4;
const round = (x) => Math.round(x * 1000) / 1000;

/**
 * Words heard in `file` for each of `lines` ({ id, text, show, start, end }): { engine, lines: [[{ w, start, end }]] }.
 * `misfit(line, heard)` says how badly a hearing fits (0 = fine); by default the number of missing words.
 */
export const hearLines = (file, lines, misfit = missingWords) => {
  const whole = transcribe(file);
  const dir = mkdtempSync(join(tmpdir(), "sound-listen-"));
  try {
    const heard = lines.map((line) => {
      const first = wordsNear(whole.words, line);
      if (!misfit(line, first)) return first;
      const from = Math.max(0, line.start - PAD);
      const clip = join(dir, `${line.id}.wav`);
      run("ffmpeg", ["-v", "error", "-y", "-ss", from.toFixed(3), "-t", (line.end + PAD - from).toFixed(3), "-i", file, "-vn", "-ac", "1", "-ar", "16000", clip]);
      // The recogniser starts the clip's first word at the clip's start, in the air before the line:
      // a word cannot start before the line does.
      const shifted = transcribe(clip).words.map((w) => ({ ...w, start: round(Math.min(Math.max(w.start + from, line.start), w.end + from)), end: round(w.end + from) }));
      return pickHeard(line, [first, wordsNear(shifted, line)], misfit);
    });
    return { engine: whole.engine, lines: heard };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};
