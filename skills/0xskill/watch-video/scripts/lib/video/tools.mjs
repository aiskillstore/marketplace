// Running FFmpeg and other programs, and saying in plain words what to install when one is missing.
import { spawn } from "node:child_process";

export const FFMPEG_NOTE = `FFmpeg is needed to read the video, and it is not installed (or not on the PATH). It is free:
  macOS     brew install ffmpeg
  Windows   winget install -e --id Gyan.FFmpeg
  Ubuntu    sudo apt install ffmpeg
  others    https://ffmpeg.org/download.html
Ask the user before installing it, open a new terminal afterwards, then run the same command again.`;

const NOTES = { ffmpeg: FFMPEG_NOTE, ffprobe: FFMPEG_NOTE };

/**
 * Run a program without a shell: resolves to { stdout: Buffer, stderr: string }, rejects with its last
 * lines when it fails. `onData` receives stdout in chunks instead of collecting it.
 */
export const run = (cmd, args, { input, env, onData } = {}) =>
  new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { env: { ...process.env, ...env }, stdio: [input === undefined ? "ignore" : "pipe", "pipe", "pipe"] });
    const chunks = [];
    let stderr = "";
    child.stdout.on("data", onData ?? ((chunk) => chunks.push(chunk)));
    child.stderr.on("data", (chunk) => (stderr += chunk));
    child.on("error", (error) => reject(new Error(error.code === "ENOENT" ? (NOTES[cmd] ?? `${cmd} is not installed.`) : `${cmd} could not start: ${error.message}`)));
    child.on("close", (code) => {
      if (code === 0) return resolve({ stdout: Buffer.concat(chunks), stderr });
      const said = stderr.trim() || Buffer.concat(chunks).toString().trim();
      return reject(new Error(`${cmd} failed (exit ${code}):\n${said.split("\n").slice(-6).join("\n")}`));
    });
    // A program may stop reading early; its exit code tells the story, not the broken pipe.
    child.stdin?.on("error", () => {});
    child.stdin?.end(input);
  });

/** Map over items with at most `limit` running at once; results keep their order. */
export const mapLimit = async (items, limit, fn) => {
  const results = Array.from({ length: items.length });
  const queue = [...items.entries()];
  const worker = async () => {
    for (let next = queue.shift(); next; next = queue.shift()) results[next[0]] = await fn(next[1], next[0]);
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
};
