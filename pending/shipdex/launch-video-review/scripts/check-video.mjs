#!/usr/bin/env node
// Measures a finished video and makes picture sheets to look at. Needs Node 18 or newer and FFmpeg.
import { spawn } from "node:child_process";
import { closeSync, existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, readSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, extname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const HELP = `Check a finished launch video and make picture sheets.

  node check-video.mjs launch.mp4                        report and pictures, in launch-check/ next to the video
  node check-video.mjs launch.mp4 --out review           another folder for the pictures
  node check-video.mjs launch.mp4 --script script.json   also one picture for each part of the script
  node check-video.mjs launch.mp4 --for linkedin         limits of: x (default), x-premium, linkedin, youtube, vertical
  node check-video.mjs launch.mp4 --json                 the report as JSON

Exit code: 0 nothing to fix, 1 something to fix, 2 the file cannot be checked.
It never changes the video.`;

const MB = 1024 * 1024;
const PLACES = {
  x: { seconds: 140, bytes: 512 * MB, note: "X free accounts" },
  "x-premium": { seconds: 4 * 3600, bytes: 16 * 1024 * MB, note: "X Premium" },
  linkedin: { seconds: 600, bytes: 5 * 1024 * MB, note: "LinkedIn" },
  youtube: { seconds: 12 * 3600, bytes: 256 * 1024 * MB, note: "YouTube" },
  vertical: { seconds: 180, bytes: 4 * 1024 * MB, note: "Reels, TikTok and Shorts" },
};
const FFMPEG = process.env.FFMPEG_PATH || "ffmpeg", FFPROBE = process.env.FFPROBE_PATH || "ffprobe";
const one = (n) => Math.round(n * 10) / 10;

function run(command, args) {
  return new Promise((done, fail) => {
    const p = spawn(command, args, { stdio: ["ignore", "pipe", "pipe"] });
    let err = "";
    const parts = [];
    p.stdout.on("data", (d) => parts.push(d)); p.stderr.on("data", (d) => (err += d));
    p.on("error", (e) => fail(e.code === "ENOENT" ? new Error(`${command} is not installed. FFmpeg gives you both ffmpeg and ffprobe: https://ffmpeg.org/download.html`) : e));
    p.on("close", (code) => (code === 0 ? done({ raw: Buffer.concat(parts), out: Buffer.concat(parts).toString(), err }) : fail(new Error(err.trim().split("\n").slice(-3).join("\n") || `${command} stopped with code ${code}`))));
  });
}
const numbers = (text, key) => [...text.matchAll(new RegExp(`${key}[:=]\\s*(-?[\\d.]+)`, "g"))].map((m) => Number(m[1]));

/** true when the index is at the front, so that the video starts before it is fully downloaded. */
function startsFast(file) {
  const fd = openSync(file, "r"), head = Buffer.alloc(16);
  try {
    for (let at = 0, i = 0; i < 20 && readSync(fd, head, 0, 16, at) >= 8; i++) {
      const type = head.toString("latin1", 4, 8);
      if (type === "moov") return true;
      if (type === "mdat") return false;
      const size = head.readUInt32BE(0);
      const step = size === 1 ? Number(head.readBigUInt64BE(8)) : size;
      if (step < 8) return null;
      at += step;
    }
    return null;
  } finally { closeSync(fd); }
}

async function facts(file) {
  const { out } = await run(FFPROBE, ["-v", "error", "-show_format", "-show_streams", "-of", "json", file]);
  const info = JSON.parse(out), video = info.streams.find((s) => s.codec_type === "video" && !s.disposition?.attached_pic), audio = info.streams.find((s) => s.codec_type === "audio");
  if (!video) throw new Error("There is no picture in this file.");
  const rate = (r) => { const [a, b] = String(r).split("/").map(Number); return b ? a / b : a; };
  const turned = Math.abs(video.side_data_list?.find((s) => s.rotation)?.rotation ?? 0) % 180 === 90;
  return {
    seconds: Number(info.format.duration ?? video.duration), lastFrame: Math.min(Number(video.duration ?? Infinity), Number(info.format.duration ?? Infinity)) - 0.1, width: turned ? video.height : video.width, height: turned ? video.width : video.height,
    fps: rate(video.avg_frame_rate), steady: Math.abs(rate(video.avg_frame_rate) - rate(video.r_frame_rate)) < 1,
    codec: video.codec_name, pixels: video.pix_fmt, bytes: statSync(file).size, sound: Boolean(audio), startsFast: /\.(mp4|m4v|mov)$/i.test(file) ? startsFast(file) : null,
  };
}

async function picture(file, seconds) {
  const filter = "scale=480:-2,blackdetect=d=0.1:pic_th=0.98:pix_th=0.08,freezedetect=n=0.0008:d=1,select='gt(scene,0.18)',metadata=print:file=-";
  const [all, first] = await Promise.all([
    run(FFMPEG, ["-hide_banner", "-nostats", "-i", file, "-an", "-vf", filter, "-f", "null", "-"]),
    run(FFMPEG, ["-hide_banner", "-nostats", "-i", file, "-an", "-frames:v", "1", "-vf", "scale=320:-2,signalstats,metadata=print:file=-", "-f", "null", "-"]),
  ]);
  const cuts = numbers(all.out, "pts_time").filter((t, i, list) => i === 0 || t - list[i - 1] > 0.12);
  const starts = numbers(all.err, "freeze_start"), ends = numbers(all.err, "freeze_end");
  const still = starts.map((start, i) => ({ start: one(start), end: one(ends[i] ?? seconds) }));
  const blackStart = numbers(all.err, "black_start"), blackEnd = numbers(all.err, "black_end");
  const range = (numbers(first.out, "lavfi.signalstats.YMAX")[0] ?? 255) - (numbers(first.out, "lavfi.signalstats.YMIN")[0] ?? 0);
  return { cuts: cuts.map(one), still, black: blackStart.map((start, i) => ({ start: one(start), end: one(blackEnd[i]) })), emptyFirstFrame: range < 24 };
}

/** How many of the last 12 seconds look like the last frame. Small changes do not count, for example a cursor that blinks. */
async function endHold(file, seconds) {
  const W = 96, H = 54, size = W * H, rate = 10;
  const { raw } = await run(FFMPEG, ["-hide_banner", "-loglevel", "error", "-ss", String(Math.max(0, seconds - 12)), "-i", file, "-an", "-vf", `fps=${rate},scale=${W}:${H},format=gray`, "-f", "rawvideo", "-"]);
  const count = Math.floor(raw.length / size);
  let same = 0;
  for (; same < count; same++) {
    let changed = 0;
    for (let i = 0; i < size; i++) if (Math.abs(raw[(count - 1 - same) * size + i] - raw[(count - 1) * size + i]) > 24) changed++;
    if (changed > size * 0.01) break;
  }
  return same / rate;
}

async function sound(file) {
  const { err } = await run(FFMPEG, ["-hide_banner", "-nostats", "-i", file, "-vn", "-af", "silencedetect=n=-50dB:d=2,ebur128=peak=true:framelog=quiet", "-f", "null", "-"]);
  const end = err.slice(err.lastIndexOf("Summary:"));
  return { loudness: numbers(end, "I")[0] ?? null, peak: numbers(end, "Peak")[0] ?? null, silences: numbers(err, "silence_start").map((start, i) => ({ start: one(Math.max(0, start)), end: one(numbers(err, "silence_end")[i] ?? NaN) })) };
}

// Name one font file. Without it, FFmpeg can search all fonts for 10 seconds.
const FONT = ["/System/Library/Fonts/Supplemental/Arial.ttf", "/System/Library/Fonts/Helvetica.ttc", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf", "/usr/share/fonts/dejavu-sans-fonts/DejaVuSans.ttf", "/usr/share/fonts/TTF/DejaVuSans.ttf", "C:/Windows/Fonts/arial.ttf"].find(existsSync);
const LABEL = FONT && `drawtext=fontfile='${FONT.replace(":", "\\:")}':text='%{eif\\:t\\:d}.%{eif\\:mod(t*10\\,10)\\:d} s':x=6:y=h-23:fontsize=20:fontcolor=white`;
/** Keeps the first frame of each step, so that the label is its real time. The label goes under the picture. */
const every = (step, width) => `select='gte(t,selected_n*${step})',scale=${width}:-2,format=rgb24,pad=iw:ih+28`;
async function sheet(args, before, after, target) {
  const make = (label) => run(FFMPEG, ["-hide_banner", "-loglevel", "error", "-y", ...args, "-an", "-vf", [before, label, after].filter(Boolean).join(","), "-frames:v", "1", "-q:v", "3", target]);
  // Some FFmpeg builds cannot write text. The pictures are still useful without the time.
  if (LABEL) try { return await make(LABEL), target; } catch {}
  return await make(), target;
}

/** One picture from chosen moments. */
async function moments(file, times, width, columns, target) {
  const dir = mkdtempSync(join(tmpdir(), "check-video-"));
  try {
    await Promise.all(times.map((t, i) => run(FFMPEG, ["-hide_banner", "-loglevel", "error", "-y", "-ss", String(t), "-i", file, "-frames:v", "1", "-vf", `scale=${width}:-2`, join(dir, `${String(i).padStart(3, "0")}.png`)])));
    await run(FFMPEG, ["-hide_banner", "-loglevel", "error", "-y", "-i", join(dir, "%03d.png"), "-vf", `tile=${columns}x${Math.ceil(times.length / columns)}:padding=12:color=gray`, "-frames:v", "1", "-q:v", "2", target]);
  } finally { rmSync(dir, { recursive: true, force: true }); }
  return target;
}

export function judge(f, p, a, place) {
  const fix = [], consider = [], limit = PLACES[place], short = Math.min(f.width, f.height), ratio = f.width / f.height, T = one(f.seconds);
  if (p.emptyFirstFrame) fix.push("The first frame is empty. It is the picture people see in the feed before the video plays. Start on the product, with no fade from black.");
  const start = p.still.find((s) => s.start <= 0.2);
  if (start && start.end - start.start >= 2) fix.push(`Nothing moves for the first ${one(start.end)} s. Something must move in the first second.`);
  else if (start && start.end > 1.2) consider.push(`Nothing moves for the first ${one(start.end)} s. Can the action start sooner?`);
  for (const b of p.black) if (b.start > 0.2 && b.end < T - 0.3 && b.end - b.start >= 0.4) fix.push(`Black screen from ${b.start} to ${b.end} s. It looks like the end of the video.`);
  for (const s of p.still) if (s.start > 0.2 && s.end < T - 0.3 && s.end - s.start > 4) consider.push(`The picture does not move from ${s.start} to ${s.end} s. Keep this only if there is something to read.`);
  const last = p.cuts.at(-1);
  if (p.black.some((b) => b.start > 0.2 && b.end >= T - 0.3)) consider.push("The video ends on black. Many players keep the last frame on the screen. End on the card with the address.");
  else if (last && T - last < 3) fix.push(`The last cut is ${one(T - last)} s before the end. Hold the end card for 3 to 5 s.`);
  else if (p.endHold < 2.5) consider.push(`The last picture is complete for only ${p.endHold} s. If it is the end card, hold it for 3 to 5 s, so that people can read and type the address.`);
  const cutRate = Math.round((p.cuts.length / f.seconds) * 60);
  if (cutRate > 20) consider.push(`${cutRate} cuts a minute. Fast cutting got fewer saves. Let the action inside the shot make the pace.`);
  if (f.seconds > limit.seconds) fix.push(`${T} s is too long for ${limit.note} (${limit.seconds} s).`);
  if (f.bytes > limit.bytes) fix.push(`${Math.round(f.bytes / MB)} MB is too big for ${limit.note} (${Math.round(limit.bytes / MB)} MB).`);
  if (short < 720) fix.push(`${f.width}x${f.height} is too small. Render at 1920x1080.`);
  else if (short < 1080) consider.push(`${f.width}x${f.height}. Small interface text is sharper at 1920x1080.`);
  if (f.fps < 23) fix.push(`${one(f.fps)} frames a second looks broken. Use 30 or 60.`);
  if (!f.steady) consider.push("The frame rate changes during the video. Render again with a fixed rate: ffmpeg -i in.mp4 -r 30 -c:a copy out.mp4");
  if (f.codec !== "h264" || f.pixels !== "yuv420p") fix.push(`The format is ${f.codec}, ${f.pixels}. Some sites and phones cannot play it. Convert: ffmpeg -i in.mp4 -c:v libx264 -crf 17 -pix_fmt yuv420p -movflags +faststart -c:a aac -b:a 192k out.mp4`);
  if (f.startsFast === false) consider.push("The file must download fully before it plays on a web page. Fix: ffmpeg -i in.mp4 -c copy -movflags +faststart out.mp4");
  if (place === "vertical" && ratio > 0.6) fix.push(`The shape is ${f.width}x${f.height}. ${limit.note} need 1080x1920.`);
  if (place.startsWith("x") && ratio < 0.9) consider.push("This is a tall video. 97% of launch videos on X are 16:9 or 4:3.");
  if (!f.sound) consider.push("There is no sound track. It must work without sound, but sound makes it feel finished.");
  else if (a.loudness === null || a.loudness < -50) consider.push("The sound track is silent.");
  else {
    const louder = "ffmpeg -i in.mp4 -c:v copy -af loudnorm=I=-14:TP=-1.5:LRA=11 -c:a aac -b:a 192k out.mp4";
    // Clicks and key sounds alone have a low average and a normal peak.
    if (a.loudness < -20 && a.peak > -14) consider.push(`The average loudness is ${a.loudness} LUFS. This is normal if there are only clicks and short sounds. With a voice or music, make it louder: ${louder}`);
    else if (a.loudness > -12.5 || a.loudness < -17) fix.push(`The loudness is ${a.loudness} LUFS. Sites play at about -14. Fix: ${louder}`);
    if (a.peak !== null && a.peak > -0.5) fix.push(`The sound peaks at ${a.peak} dB and can crackle. Keep it under -1 dB (the loudness command above does this).`);
  }
  return { fix, consider, cutsPerMinute: cutRate };
}

async function main(args) {
  if (args.includes("--help") || args.includes("-h")) return console.log(HELP), 0;
  const option = (name) => { const i = args.indexOf(name); return i < 0 ? null : args[i + 1]; };
  const values = ["--out", "--script", "--for"].map(option), file = args.find((a) => !a.startsWith("-") && !values.includes(a));
  const place = option("--for") ?? "x";
  if (!file) return console.error(`${HELP}\n\nGive the path of a video.`), 2;
  if (!PLACES[place]) return console.error(`--for must be one of: ${Object.keys(PLACES).join(", ")}.`), 2;
  const out = resolve(option("--out") ?? join(dirname(resolve(file)), `${basename(file, extname(file))}-check`));
  const { lastFrame, ...f } = await facts(file), T = f.seconds;
  mkdirSync(out, { recursive: true });

  const wide = f.width >= f.height, step = Math.max(0.05, lastFrame / 23), at = (t) => Math.max(0, Math.min(lastFrame, t)); // 24 pictures: the first and the last frame are always there
  const jobs = [
    sheet(["-t", "6", "-i", file], every(0.5, wide ? 640 : 360), `tile=${wide ? "4x3" : "6x2"}:padding=6:color=gray`, join(out, "opening.jpg")),
    sheet(["-i", file], every(step, wide ? 426 : 240), `tile=${wide ? "6x4" : "12x2"}:padding=6:color=gray`, join(out, "film.jpg")),
    moments(file, [1, 3, T * 0.35, T * 0.55, T * 0.75, T - 1].map(at), wide ? 390 : 290, 3, join(out, "phone.jpg")),
  ];
  const beats = option("--script") ? JSON.parse(readFileSync(option("--script"), "utf8")).beats : null;
  if (beats) jobs.push(moments(file, beats.map((b) => at(b.start + (b.end - b.start) * 0.75)), wide ? 640 : 360, 3, join(out, "script.jpg")));
  const [p, hold, a, ...pictures] = await Promise.all([picture(file, T), endHold(file, lastFrame), f.sound ? sound(file) : { loudness: null, peak: null, silences: [] }, ...jobs]);

  p.endHold = hold;
  const { fix, consider, cutsPerMinute } = judge(f, p, a, place);
  const measured = { ...f, seconds: one(T), fps: one(f.fps), megabytes: one(f.bytes / MB), cuts: p.cuts, cutsPerMinute, still: p.still, black: p.black, endHold: hold, loudness: a.loudness, peak: a.peak };
  delete measured.bytes;
  if (args.includes("--json")) console.log(JSON.stringify({ ok: !fix.length, measured, fix, consider, pictures }, null, 2));
  else {
    const list = (name, items) => (items.length ? `\n${name} (${items.length})\n${items.map((x) => `- ${x}`).join("\n")}\n` : "");
    console.log(`${basename(file)}: ${measured.seconds} s, ${f.width}x${f.height}, ${measured.fps} fps, ${measured.megabytes} MB. ${p.cuts.length} cuts. The last picture holds for ${hold >= 11.5 ? "12 s or more" : `${hold} s`}. ${f.sound ? `Loudness ${a.loudness} LUFS, peak ${a.peak} dB.` : "No sound."}
${list("FIX", fix)}${list("CONSIDER", consider)}
LOOK AT THESE PICTURES
- ${pictures[0]}
  The first 6 s, one picture each half second. Is the product there by 5 s? Is the first picture interesting?
- ${pictures[1]}
  The whole film, one picture each ${one(step)} s. Can you tell the story from the pictures only?
- ${pictures[2]}
  Six moments at the width of a phone. Can you read every word without zoom?${pictures[3] ? `\n- ${pictures[3]}\n  One picture for each part of the script, in order. Does each one show what the script promised?` : ""}

${fix.length ? "Fix these things, render again, and run the check again." : "The file is fine. Now judge the pictures."}`);
  }
  return fix.length ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2)).then((code) => (process.exitCode = code), (e) => { console.error(e.message); process.exitCode = 2; });
