#!/usr/bin/env node
// When is every word sung? Listens to the song, or reads a timed file, and draws the answer for your own eyes.
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { decode, seconds, writeWav } from "./lib/audio.mjs";
import { listen } from "./lib/listen.mjs";
import { readSheet, readTimed } from "./lib/lyrics.mjs";
import { PULSE_RATE, feel } from "./lib/pulse.mjs";
import { getModels, openReader, voiceNets } from "./lib/models.mjs";
import { command, drawPages, openProject, readArgs, readWords, run, songOf, wordsFile } from "./lib/project.mjs";
import { RATE, liftVoice } from "./lib/voice.mjs";

const HELP = `Usage: node scripts/align.mjs <project-dir> <lyrics.txt | lyrics.lrc | lyrics.srt> [--listen]
       node scripts/align.mjs <project-dir> --fix "12=28.30 40=+0.15 41=-0.1"
       node scripts/align.mjs <project-dir> --look

A plain sheet is laid over the song by listening: the voice is lifted out of the mix, then every word is found in it.
It listens three times; where the three disagree, a word is marked doubtful (yellow, with the other places as thin strokes).
Section names like [Chorus] are skipped; write a line as often as it is sung. English only. About 1 minute for a minute of song.
An .lrc or .srt file is taken at its word: no listening, no download. If it has only line times, the words inside a line
are spread by length and marked "guessed", often half a second off; add --listen to find them in the song instead,
with the times of the lines as a guide.
--fix    set the start of words by number: a second, or a shift with + or -. Pictures of those lines are drawn again.
--look   draw the pictures of all lines.
Writes song/words.json and song/look/*.jpg for the lines with doubtful words: the voice as a spectrum, each word at its start.
`;
const [WIDE, TALL, PER] = [1600, 300, 3];
const BAND = 0.25; // of the band stays in the pictures: lifting takes away held notes

const save = (dir, words, { duration, beat, first, level }) => writeFileSync(wordsFile(dir), `${JSON.stringify({ duration: Number(duration.toFixed(3)), beat, first, level, words: words.map((w, i) => ({ i, w: w.w, line: w.line, start: Number(w.start.toFixed(3)), end: Number(w.end.toFixed(3)), ...(w.doubt ? { doubt: w.doubt } : {}), ...(w.guessed ? { guessed: true } : {}), ...(w.byEye ? { byEye: true } : {}) })) }).replaceAll('{"i"', '\n{"i"')}\n`);

/** Three lines to a picture: the spectrum up to 7 kHz, a stroke and the number of the word where it is said to start. */
const draw = async (dir, only) => {
  const { words } = readWords(dir);
  const [folder, voice] = [join(dir, "song/look"), existsSync(join(dir, "song/voice.wav")) ? join(dir, "song/voice.wav") : songOf(dir)];
  mkdirSync(folder, { recursive: true });
  if (!only) for (const f of readdirSync(folder)) rmSync(join(folder, f));
  if (only?.size === 0) return;
  const lines = [...new Set(words.map((w) => w.line))].map((line) => words.filter((w) => w.line === line));
  const pages = [];
  for (let p = 0; p < lines.length; p += PER) {
    const group = lines.slice(p, p + PER);
    if (only && !group.some((l) => l.some((w) => only.has(w.i)))) continue;
    const strips = group.map((l) => {
      const from = Math.max(0, l[0].start - 0.5), long = Math.max(2.4, l.at(-1).end + 0.5 - from);
      const png = run("ffmpeg", ["-v", "error", "-ss", from.toFixed(3), "-t", long.toFixed(3), "-i", voice, "-lavfi", `aresample=14000,aformat=channel_layouts=mono,apad=whole_dur=${long.toFixed(3)},showspectrumpic=s=${WIDE}x${TALL}:legend=0:scale=log:color=magma:drange=75`, "-frames:v", "1", "-f", "image2pipe", "-c:v", "png", "-"], { encoding: "buffer" }).stdout;
      const x = (t) => (((t - from) / long) * 100).toFixed(2);
      const ticks = Array.from({ length: Math.floor(long / 0.25) + 1 }, (_, k) => (Math.ceil(from * 4) + k) / 4).filter((t) => t < from + long).map((t) => `<i style="left:${x(t)}%">${t % 1 ? "" : t}</i>`).join("");
      return `<div class="s"><img src="data:image/png;base64,${png.toString("base64")}">${ticks}${l.flatMap((w) => w.doubt ?? []).map((t) => `<u style="left:${x(t)}%"></u>`).join("")}${l.map((w, k) => `<b class="${w.guessed || w.doubt ? "d" : ""}" style="left:${x(w.start)}%;padding-top:${4 + (k % 3) * 27}px">${w.i} ${w.w.replace(/</g, "&lt;")}</b>`).join("")}</div>`;
    });
    pages.push({ file: join(folder, `lines-${String(group[0][0].line).padStart(2, "0")}-${String(group.at(-1)[0].line).padStart(2, "0")}.jpg`), html: `<style>body{margin:0;background:#000;font:600 20px sans-serif;color:#fff}.s{position:relative;height:${TALL + 26}px;width:${WIDE}px;overflow:hidden}img{display:block;width:100%;height:${TALL}px}b{position:absolute;top:0;height:${TALL}px;border-left:2px solid #3ff;padding-left:5px;box-sizing:border-box;text-shadow:0 0 5px #000,0 0 3px #000;white-space:nowrap}.d{border-color:#ff4;color:#ff4}u{position:absolute;top:0;height:${TALL}px;border-left:2px dotted #ff4}i{position:absolute;top:${TALL}px;height:26px;border-left:1px solid #888;padding-left:3px;font:14px sans-serif;color:#bbb}</style>${strips.join("")}` });
  }
  await drawPages(pages, WIDE, (TALL + 26) * PER);
  console.log(`look at: ${pages.map(({ file }) => file).join("\n         ")}`);
};
const hear = async (dir, song, words) => {
  const deaf = words.filter((w) => !w.letters);
  if (deaf.length) throw new Error(`listening knows English only and cannot read "${deaf.slice(0, 5).map((w) => w.w).join(" ")}"; use an .lrc or .srt file for this song`);
  await getModels();
  const load = createRequire(join(dir, "package.json"));
  const ort = await import(pathToFileURL(load.resolve("onnxruntime-web")).href);
  const began = Date.now();
  const voice = join(dir, "song/voice.wav");
  const lifted = await liftVoice(ort, song, await voiceNets());
  writeWav(voice, lifted, RATE);
  const heard = await listen(ort, await openReader(ort), decode(voice), decode(song), words);
  const mix = decode(song, { rate: RATE });
  writeWav(voice, lifted.map((v, i) => v * (1 - BAND) + (mix[i] ?? 0) * BAND), RATE);
  console.log(`listened in ${((Date.now() - began) / 1000).toFixed(0)} s`);
  return heard;
};

command(HELP, async (argv) => {
  const { words: [path, sheet], options } = readArgs(argv, ["listen", "look"]);
  const dir = openProject(path);
  if (options.look) return draw(dir);
  if (options.fix) {
    const old = readWords(dir);
    const { words, duration } = old;
    const set = new Map(options.fix.trim().split(/[\s,]+/).map((f) => { const m = f.match(/^(\d+)=([+-]?)(\d+(?:\.\d+)?)$/); if (!m || !words[m[1]]) throw new Error(`cannot read "${f}"; write number=second, for example 12=28.30`); const w = words[m[1]]; return [w.i, m[2] ? w.start + Number(m[2] + m[3]) : Number(m[3])]; }));
    const moved = words.map((w) => (set.has(w.i) ? { ...w, start: set.get(w.i), doubt: undefined, guessed: undefined, byEye: true } : w));
    const wrong = moved.find((w, i) => i && w.start < moved[i - 1].start);
    if (wrong) throw new Error(`word ${wrong.i} "${wrong.w}" would start before the word in front of it`);
    save(dir, moved.map((w, i) => ({ ...w, end: Math.min(Math.max(w.end, w.start + 0.08), moved[i + 1]?.start ?? duration) })), old);
    return draw(dir, set);
  }
  if (!sheet || !existsSync(sheet)) throw new Error(`no lyrics file ${sheet ?? ""}`);
  const [text, song] = [readFileSync(sheet, "utf8"), songOf(dir)];
  const duration = seconds(song);
  const timed = readTimed(text, sheet, duration);
  const words = timed?.map((w, i) => (i && timed[i - 1].line === w.line ? w : { ...w, given: w.start })) ?? readSheet(text);
  if (!words.length) throw new Error(`${sheet} has no words to sing`);
  const done = timed && !options.listen ? timed : await hear(dir, song, words);
  const music = feel(decode(song, { rate: PULSE_RATE }));
  save(dir, done, { duration, ...music });
  const doubt = done.flatMap((w, i) => (w.guessed || w.doubt ? [i] : []));
  console.log(`${done.length} words on ${done.at(-1).line + 1} lines, ${done[0].start.toFixed(2)}-${done.at(-1).end.toFixed(2)} s of ${duration.toFixed(1)} s; about ${Math.round(60 / music.beat)} beats a minute\n${doubt.length} ${timed && !options.listen ? "times are guessed from the line" : "words are doubtful"}: ${doubt.map((i) => `${i} "${done[i].w}" ${done[i].start.toFixed(2)}${done[i].doubt?.length ? ` or ${done[i].doubt.join(" or ")}` : ""}`).join(", ") || "none"}`);
  await draw(dir, new Set(doubt));
});
