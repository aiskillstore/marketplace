// Record shots frame by frame into H.264, several windows at a time, and join them.
import { spawn } from "node:child_process";
import { renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { FPS, openFilm, report, run } from "./project.mjs";

const JPEG = 97;
/** Write `count` pictures into one H.264 file. */
const encode = async (file, crf, count, picture) => {
  const ffmpeg = spawn("ffmpeg", ["-v", "error", "-y", "-f", "image2pipe", "-framerate", String(FPS), "-c:v", "mjpeg", "-i", "-", "-an", "-vf", "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p", "-c:v", "libx264", "-preset", "slow", "-crf", crf, "-maxrate", "24M", "-bufsize", "48M", "-threads", "4", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-f", "mp4", file], { stdio: ["pipe", "inherit", "inherit"] });
  const finished = new Promise((done, fail) => { ffmpeg.on("error", fail); ffmpeg.on("close", (code) => (code === 0 ? done() : fail(new Error("FFmpeg failed")))); });
  for (let i = 0; i < count; i += 1) if (!ffmpeg.stdin.write(await picture(i))) await new Promise((r) => { ffmpeg.stdin.once("drain", r); });
  ffmpeg.stdin.end();
  await finished;
};
export const partsOf = (plan, folder) => plan.map((shot) => ({ ...shot, first: Math.round(shot.from * FPS), end: Math.round(shot.to * FPS), file: join(folder, `${shot.name}.mp4`) }));
/** Record `todo` (from partsOf) with `hands` windows; the longest shots first. */
export const record = async (dir, todo, { scale, samples, crf, hands }) => {
  const queue = [...todo].sort((a, b) => b.end - b.first - (a.end - a.first)); const count = queue.reduce((sum, { first, end }) => sum + end - first, 0); const began = Date.now(); let done = 0;
  const work = async () => {
    const { chrome, tab } = await openFilm(dir, scale);
    try {
      for (let part = queue.shift(); part; part = queue.shift()) {
        const { name, first, end, file } = part;
        await encode(`${file}.part`, crf, end - first, async (i) => { await tab.run(`__FILM__.frame(${((first + i) / FPS).toFixed(5)}, ${samples})`); return tab.shot({ format: "jpeg", quality: JPEG }); });
        renameSync(`${file}.part`, file); done += end - first;
        console.log(`${name}: ${done} of ${count} frames, about ${Math.ceil(((Date.now() - began) / done) * (count - done) / 60000)} min left`);
      }
      report(tab);
    } finally { await chrome.close(); }
  };
  await Promise.all(Array.from({ length: Math.min(hands, queue.length) }, work));
};
export const joinParts = (parts, folder, out) => { const list = join(folder, "list.txt"); writeFileSync(list, parts.map(({ name }) => `file '${name}.mp4'\n`).join("")); run("ffmpeg", ["-v", "error", "-y", "-f", "concat", "-i", list, "-c", "copy", "-movflags", "+faststart", out]); };
