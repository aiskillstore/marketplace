#!/usr/bin/env node
// Pictures from a film project: stills, sheets of frames, and the finished film with its sound.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { barred, readCheck } from "./lib/gate.mjs";
import { SILENT, titleIn, command, openFilm, openProject, readArgs, readWords, report, run, songOf } from "./lib/project.mjs";
import { joinParts, partsOf, record } from "./lib/record.mjs";
import { joinSound } from "./lib/sound.mjs";

const HELP = `Usage: node scripts/render.mjs <project-dir> still <second,second,…> [--out still.jpg]
       node scripts/render.mjs <project-dir> sheet [--shot <name>] [--fps 2] [--out sheet.jpg]
       node scripts/render.mjs <project-dir> film [--draft] [--shot <name,name>] [--resume]

still   chosen moments side by side, 1-2 s each. Look at these while you build.
sheet   the whole film at 2 frames a second, or one shot at 8 a second. Judge movement and rhythm here.
film    the finished film.mp4: checks it (check.mjs) if that has not been done since the last change, records it at 30 frames a
        second, puts the song under it at -14 LUFS, and draws watch-1.jpg, watch-2.jpg … from the finished file. It exports
        nothing while a fault is open. 40 s of film take 2-4 minutes on a laptop GPU, a song of 3.5 minutes 10-20: run it in the
        background. --shot records only these shots again and puts them into the film; --resume goes on after an interruption.
        --draft: draft.mp4, half size, a few samples, no check, no sound; for looking at movement only.

--samples n   renders per frame (still 14, sheet 6, draft 6, film 20). More: smoother blur and shadows.
--scale n     1 = full size (still 0.5, sheet 0.22, draft 0.5)      --crf n  film quality, 19; lower is larger
--hands n     windows that record at the same time (3); 1 on a small machine
Output paths are relative to the project folder. Frames never depend on the clock, so a slow machine gives the same film.
`;
const WATCH = 4; // pictures a second in watch-*.jpg

const stills = async (dir, mode, times, options) => {
  const [size, count, name] = { still: [0.5, 14, "still.jpg"], sheet: [0.22, 6, "sheet.jpg"] }[mode]; const [scale, samples, out] = [Number(options.scale ?? size), Number(options.samples ?? count), resolve(dir, options.out ?? name)];
  const { chrome, tab, total } = await openFilm(dir, scale); const folder = join(dir, `build/stills-${process.pid}`);
  try {
    const plan = await tab.run("__FILM__.plan()"); const shot = options.shot && plan.find((s) => s.name === options.shot);
    if (options.shot && !shot) throw new Error(`no shot "${options.shot}" (${plan.map((s) => s.name).join(", ")})`);
    const step = 1 / Number(options.fps ?? (shot ? 8 : 2)); const [from, to] = shot ? [shot.from, shot.to] : [0, total];
    const list = mode === "still" ? String(times).split(",").map(Number) : Array.from({ length: Math.floor((to - from) / step - 1e-6) + 1 }, (_, i) => Math.min(from + i * step, to - 0.02));
    if (list.some((t) => !Number.isFinite(t))) throw new Error("still needs seconds, for example: still 0.4,1.2,3");
    mkdirSync(folder, { recursive: true });
    for (const [i, t] of list.entries()) { await tab.run(`__FILM__.frame(${t.toFixed(5)}, ${samples})`); writeFileSync(join(folder, `${String(i).padStart(3, "0")}.jpg`), await tab.shot({ format: "jpeg", quality: 92 })); }
    const across = Math.min(list.length, { still: 5, sheet: 10 }[mode]);
    run("ffmpeg", ["-v", "error", "-y", "-i", join(folder, "%03d.jpg"), "-vf", `tile=${across}x${Math.ceil(list.length / across)}:padding=4`, "-frames:v", "1", "-q:v", "3", "-update", "1", out]);
    console.log(`${list.length} frames, left to right: ${list.map((t) => t.toFixed(2)).join(" ")}\n${out}`); report(tab);
  } finally { rmSync(folder, { recursive: true, force: true }); await chrome.close(); }
};
const film = async (dir, options) => {
  if (!options.draft) {
    if (barred(dir) === "stale") { console.log("checking the film first"); const { status } = spawnSync(process.execPath, [fileURLToPath(new URL("./check.mjs", import.meta.url)), dir], { stdio: "inherit" }); if (status !== 0) throw new Error("the check did not finish"); }
    const why = barred(dir); if (why) throw new Error(why);
  }
  const { chrome, tab } = await openFilm(dir, 0.1); const plan = await tab.run("__FILM__.plan()"); await chrome.close();
  const folder = join(dir, "build/parts", options.draft ? "draft" : "film"); const wanted = options.shot?.split(","); const unknown = wanted?.filter((name) => !plan.some((s) => s.name === name));
  if (unknown?.length) throw new Error(`no shot "${unknown.join(", ")}" (${plan.map(({ name }) => name).join(", ")})`);
  if (!wanted && !options.resume) rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder, { recursive: true });
  const parts = partsOf(plan, folder); const missing = wanted ? parts.filter(({ name, file }) => !wanted.includes(name) && !existsSync(file)) : [];
  if (missing.length) throw new Error(`not recorded yet: ${missing.map(({ name }) => name).join(", ")}; record the whole film first, or add these to --shot`);
  await record(dir, parts.filter(({ name, file }) => (wanted ? wanted.includes(name) : !existsSync(file))), { scale: Number(options.scale ?? (options.draft ? 0.5 : 1)), samples: Number(options.samples ?? (options.draft ? 6 : 20)), crf: options.crf ?? "19", hands: Number(options.hands ?? 3) });
  if (options.draft) { joinParts(parts, folder, join(dir, "draft.mp4")); console.log(join(dir, "draft.mp4")); return; }
  const [picture, out] = [join(dir, "build/picture.mp4"), join(dir, "film.mp4")]; joinParts(parts, folder, picture);
  const level = joinSound(picture, songOf(dir), out); const frames = parts.at(-1).end, sheet = WATCH * 24;
  const watch = Array.from({ length: Math.ceil((frames / 30) * WATCH / sheet) }, (_, k) => { const file = join(dir, `watch-${k + 1}.jpg`); run("ffmpeg", ["-v", "error", "-y", "-ss", String((k * sheet) / WATCH), "-t", String(sheet / WATCH), "-i", out, "-vf", `fps=${WATCH},scale=190:-2,tile=12x8:padding=3`, "-frames:v", "1", "-q:v", "3", "-update", "1", file]); return file; });
  console.log(`${out}: ${(frames / 30).toFixed(1)} s, ${level.lufs} LUFS, true peak ${level.peak} dBTP\nlook at ${watch.join(", ")}: ${WATCH} pictures a second from the finished file\n\n${handover(dir)}`);
};
/** What the user must hear from you, in these words. */
const handover = (dir) => {
  const { accepted, faults } = readCheck(dir); const { words } = readWords(dir); const kept = accepted.filter((a) => faults.some((f) => f.key === a.key)); const [doubt, eye] = [words.filter((w) => w.doubt || w.guessed), words.filter((w) => w.byEye)]; const list = (all) => all.map((w) => `"${w.w}" (${w.start.toFixed(1)} s)`).join(", "); const from = join(dir, "song/part.json"), title = titleIn(dir);
  const lines = ["Nobody has listened to this film; the times of the words were measured, not heard.", ...(existsSync(from) ? [`It shows a part of the song: ${JSON.parse(readFileSync(from, "utf8")).part}.`] : []), ...(title && words[0].start > SILENT ? [`The film opens with "${title}"; that name was taken from the file, not from the lyrics.`] : []), ...(doubt.length ? [`Unsure when these words begin: ${list(doubt)}.`] : []), ...(eye.length ? [`Placed by eye, from a picture of the sound: ${list(eye)}.`] : []), ...kept.map((a) => `Left as it is: ${a.what}. Reason: ${a.why}`)];
  writeFileSync(join(dir, "tell-the-user.txt"), `${lines.join("\n")}\n`); return `Tell the user, word for word:\n${lines.map((l) => `  ${l}`).join("\n")}`;
};

command(HELP, async (argv) => {
  const { words: [path, mode, times], options } = readArgs(argv, ["draft", "resume"]);
  if (!["still", "sheet", "film"].includes(mode)) throw new Error("say what to draw: still, sheet or film (see --help); every word: check.mjs");
  const dir = openProject(path); await (mode === "film" ? film(dir, options) : stills(dir, mode, times, options));
});
