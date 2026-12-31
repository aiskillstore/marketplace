// Sound in and out through FFmpeg: samples, WAV files, loudness.
import { run } from "./project.mjs";

/** Interleaved float samples of any audio (or video) file. */
export const decode = (file, { rate = 16000, channels = 1 } = {}) => {
  const { stdout } = run("ffmpeg", ["-v", "error", "-i", file, "-vn", "-ac", String(channels), "-ar", String(rate), "-f", "f32le", "-"], { encoding: "buffer", maxBuffer: 1 << 30 });
  return new Float32Array(stdout.buffer.slice(stdout.byteOffset, stdout.byteOffset + stdout.length));
};
export const writeWav = (file, samples, rate) => run("ffmpeg", ["-v", "error", "-y", "-f", "f32le", "-ar", String(rate), "-ac", "1", "-i", "-", file], { input: Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength) });
export const seconds = (file) => { const long = Number(run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]).stdout.trim()); if (!(long > 0)) throw new Error(`${file}: no sound found`); return long; };
/** Loudness (LUFS) and true peak (dBTP). */
export const loudness = (file) => {
  const text = run("ffmpeg", ["-hide_banner", "-nostats", "-i", file, "-vn", "-af", "ebur128=peak=true", "-f", "null", "-"]).stderr;
  const read = (name) => Number([...text.matchAll(new RegExp(`${name}:\\s+(-?[\\d.]+|-inf)`, "g"))].at(-1)?.[1] ?? NaN);
  return { lufs: read("I"), peak: read("Peak") };
};
