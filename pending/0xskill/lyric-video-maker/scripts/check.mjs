#!/usr/bin/env node
// Every word on trial: is it there when it is sung, large enough, clear enough, held by something? And does the film move, change and rise?
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { accept, openFaults, printOf, readCheck, saveCheck } from "./lib/gate.mjs";
import { SILENT, command, openFilm, openProject, readArgs, readWords, report, run } from "./lib/project.mjs";

const HELP = `Usage: node scripts/check.mjs <project-dir> [--shot name,name]
       node scripts/check.mjs <project-dir> --accept "37=reason; 41=another reason; chorus=…"

Draws each word's moment with and without the word and measures the difference: on screen 0.12 s after it is sung, not before
it is sung, tall enough, contrast 4.5:1 against the pixels around it, inside the part of the picture that apps leave free,
resting on or held by something you can see, with nothing across it, and still in the picture when its line is over. A word with weak contrast is made clearer by itself (a local curve, kept in film/clarity.json).
Then the film: words or the title in the first second, every shot moves, no composition stays 7.5 s, the chorus is brighter or busier than the verse, enough places.
30-40 s for 40 s of film. Writes words.jpg (every word 0.12 s after it is sung, faults in red) and check.json.

render.mjs film exports nothing while a fault is open. Repair it. If it is meant, accept it, word by word, each with its own
reason: the reasons are printed for the user at the end. Sense, beauty and letters that run into each other are for your eyes.
`;
const TITLE = -1, COVERED = 0.03, HOLDER = 1.4;
const CONTRAST = 4.5, STEP = 0.37, STILL = 0.25, LONG = 7.5, LIFT = 1.35, ACROSS = 12, ROWS = 6;
const round = (v) => Math.round(v * 1000) / 1000, tone = (l) => `${Math.round((l <= 0.0031308 ? l * 12.92 : 1.055 * l ** (1 / 2.4) - 0.055) * 100)}%`;

const faultsOf = (m, safe, least) => {
  if (!m.box) return [["missing", "never on screen: the scene must draw it, and show it by word.on"]];
  const [x0, y0, x1, y1] = m.box; const list = [];
  if (m.first < 0.35 || m.same < 0.35) list.push(["late", `late: ${Math.round(Math.min(m.first, m.same) * 100)}% there 0.12 s after it is sung`]);
  if (m.before > 0.3) list.push(["early", "there 0.3 s before it is sung"]);
  if (m.contrast < CONTRAST) list.push(["contrast", `contrast ${m.contrast.toFixed(1)}: letters ${tone(m.letter)} bright on ${tone(m.ground)}, too alike to be repaired by light; change the colour of one, or put a card behind${m.area > 0.12 ? " (much of the scene moves with this word; if its letters are clear to your eye, accept it)" : ""}`]);
  if (y1 - y0 < least) list.push(["small", `only ${((y1 - y0) * 100).toFixed(1)}% of the picture tall (${(least * 100).toFixed(1)} needed)`]);
  const out = [[safe[0] - x0, "left"], [x1 - 1 + safe[1], "right"], [safe[2] - y0, "top"], [y1 - 1 + safe[3], "bottom"]].filter(([v]) => v > 0.012).map(([v, side]) => `${side} by ${(v * 100).toFixed(1)}%`);
  if (out.length) list.push(["outside", `outside the free area: ${out.join(", ")}`]);
  if (m.seen < 0.3) list.push(["cut", `the cut comes ${m.seen.toFixed(2)} s after it starts`]);
  if (m.touch?.letters && m.touch.held < m.touch.letters / 2) list.push(["loose", `floats: ${m.touch.letters - m.touch.held} of ${m.touch.letters} letters touch nothing; set it on, hang it from or stick it to something of this place (mount)`]);
  if (m.cover?.share > COVERED) list.push(["covered", `${Math.round(m.cover.share * 100)}% of it is behind something (${m.cover.what}) at ${Math.round(m.cover.x * 100)}% from the left, ${Math.round(m.cover.y * 100)}% from the top at ${m.cover.at.toFixed(1)} s; move that away, or let it pass before the word comes`]);
  return list;
};
/** Words that are no longer whole in the picture when the last word of their line is sung: one fault for a line. */
const leaving = (all) => [...Map.groupBy(all.filter((m) => m.leaves), (m) => `line-${m.line}`)].map(([key, list]) => ({ key, kind: "leaves", what: `${key}: "${list.map((m) => m.w).join(" ")}" (${list[0].shot}) ${list.some((m) => m.leaves.whole) ? "gone from the picture" : "cut off by its edge"} when "${list[0].leaves.word}", the last word of the line here, is sung; the camera keeps a line whole until it is over` }));
const mean = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0);
const alike = (a, b) => { const [p, q] = [mean(a), mean(b)]; let [ab, aa, bb] = [0, 0, 0]; a.forEach((v, i) => { ab += (v - p) * (b[i] - q); aa += (v - p) ** 2; bb += (b[i] - q) ** 2; }); return ab / Math.sqrt(aa * bb + 1e-6); };
/** Brightness and change from frame to frame (ten a second, cuts included) of some shots. */
const energy = (shots, scans) => { const own = scans.filter((s) => shots.includes(s.shot)); const long = shots.reduce((sum, s) => sum + s.to - s.from, 0); return { light: mean(own.map((s) => s.light)), change: mean(own.map((s) => s.change)) + shots.reduce((sum, s) => sum + (s.cut ?? 0), 0) / (long * 10) }; };

/** Faults of the film as a whole. */
const filmFaults = (shots, scans, total, { first, title }) => {
  const list = []; const add = (key, kind, what) => list.push({ key, kind, what });
  if (scans[0].look.every((v) => Math.abs(v - mean(scans[0].look)) < 14)) add("start", "start", "start: the first picture is empty; begin in the middle of something");
  if (first > SILENT && !title) add("start", "start", `start: nobody sings before ${first.toFixed(1)} s and no words stand in the first second; write the name of the song into film.js (title) and let the first scene carry it as a thing of its place`);
  const need = Math.min(6, Math.ceil(total / 5)); if (shots.length < need) add("places", "places", `places: ${shots.length} shots; ${need} different places at the least`);
  for (const s of shots) { const own = scans.filter((x) => x.shot === s); let from = null; for (const x of [...own, null]) { if (x && x.change < STILL) from ??= x.t; else { const to = x?.t ?? s.to; if (from !== null && to - from > 1) add(`still-${s.name}`, "still", `still-${s.name}: nothing moves from ${from.toFixed(1)} to ${to.toFixed(1)} s`); from = null; } } }
  let base = scans[0]; const stay = (to) => { if (to - base.t > LONG) add(`long-${base.shot.name}`, "long", `long-${base.shot.name}: the same composition from ${base.t.toFixed(1)} to ${to.toFixed(1)} s; cut to another place or side before ${LONG} s`); };
  scans.forEach((x, i) => { const last = scans[i - 1]; if (i && (x.shot === last.shot ? alike(x.look, base.look) < 0.5 : alike(x.look, last.look) < 0.85)) { stay(x.shot === last.shot ? x.t : x.shot.from); base = x; } }); stay(total);
  const [verse, chorus] = ["verse", "chorus"].map((part) => shots.filter((s) => s.part === part)); let lift = null;
  if (verse.length && chorus.length) { const [v, c] = [energy(verse, scans), energy(chorus, scans)]; lift = [c.light / v.light, c.change / v.change]; const text = `${lift[0].toFixed(2)} × as bright, ${lift[1].toFixed(2)} × as much change from frame to frame`; if (Math.max(...lift) < LIFT) add("chorus", "chorus", `chorus: against the verse ${text}; one of the two must reach ${LIFT}: darker or calmer verses, more light, more things, faster camera, more cuts in the chorus`); else console.log(`chorus against verse: ${text}`); }
  return { list, lift };
};
/** Every word at its moment, numbered, in sheets of 72. */
const sheets = (dir, folder, count) => Array.from({ length: Math.ceil(count / (ACROSS * ROWS)) }, (_, k) => { const n = Math.min(ACROSS * ROWS, count - k * ACROSS * ROWS); const out = join(dir, count > ACROSS * ROWS ? `words-${k + 1}.jpg` : "words.jpg"); run("ffmpeg", ["-v", "error", "-y", "-start_number", String(k * ACROSS * ROWS), "-i", join(folder, "%03d.jpg"), "-vf", `scale=iw*0.36:-2:flags=area,tile=${Math.min(n, ACROSS)}x${Math.ceil(n / ACROSS)}:padding=4`, "-frames:v", "1", "-q:v", "3", "-update", "1", out]); return out; });

command(HELP, async (argv) => {
  const { words: [path], options } = readArgs(argv); const dir = openProject(path);
  if (options.accept) { const open = openFaults(accept(dir, options.accept)); console.log(open.length ? `accepted; ${open.length} still open:\n${open.map((f) => `  ${f.what}`).join("\n")}` : "accepted; nothing is open"); return; }
  const { words } = readWords(dir); const print = printOf(dir); const { chrome, tab, total } = await openFilm(dir, 0.5);
  const folder = join(dir, `build/check-${process.pid}`); mkdirSync(folder, { recursive: true });
  try {
    const [plan, safe, least] = [await tab.run("__FILM__.plan()"), await tab.run("__FILM__.safe"), await tab.run("__FILM__.least")];
    const names = options.shot?.split(","); const unknown = names?.filter((n) => !plan.some((s) => s.name === n)); if (unknown?.length) throw new Error(`no shot "${unknown.join(", ")}" (${plan.map((s) => s.name).join(", ")})`);
    const shots = plan.filter((s) => !names || names.includes(s.name)); const all = [];
    const title = await tab.run("__FILM__.title"), first = words[0].start; const early = title && first > SILENT && shots[0] === plan[0];
    for (const i of [...(early ? [TITLE] : []), ...shots.flatMap((s) => s.words)]) {
      const m = await tab.run(`__FILM__.word(${i})`); const faults = faultsOf(m, safe, least); all.push({ ...m, faults });
      await tab.run(`__FILM__.label(${JSON.stringify(i === TITLE ? "title" : `${i} ${words[i].w}`)}, ${faults.length > 0})`); await tab.run(`__FILM__.frame(${i === TITLE ? 0.9 : Math.min(m.start + 0.12, total - 0.02)}, 5)`); writeFileSync(join(folder, `${String(all.length - 1).padStart(3, "0")}.jpg`), await tab.shot({ format: "jpeg", quality: 90 }));
    }
    await tab.run("__FILM__.label()"); const clarity = await tab.run("__FILM__.clarity()"); writeFileSync(join(dir, "film/clarity.json"), `${JSON.stringify(clarity, (_, v) => (typeof v === "number" ? round(v) : v))}\n`);
    const scans = []; for (const [k, s] of shots.entries()) { if (k && !names) s.cut = await tab.run(`__FILM__.cut(${s.from})`); for (let t = s.from + 0.04; t < Math.min(s.to, total) - 0.12; t += STEP) scans.push({ shot: s, ...(await tab.run(`__FILM__.scan(${t.toFixed(4)})`)) }); }
    const loose = []; for (const s of shots) { const held = await tab.run(`__FILM__.holders(${JSON.stringify(s.name)})`); if (held && held.seen < HOLDER) loose.push({ key: `holder-${s.name}`, kind: "holder", what: `holder-${s.name}: nobody can see what holds the words (${held.mount}, contrast ${held.seen.toFixed(1)}), so they float; give it a lighter or darker \`holder\`, or light it` }); }
    const film = names ? { list: [], lift: null } : filmFaults(shots, scans, total, { first, title });
    const faults = [...all.flatMap((m) => m.faults.map(([kind, what]) => ({ key: m.i === TITLE ? "title" : String(m.i), kind, what: `${m.i === TITLE ? "title" : m.i} "${m.w}" (${m.shot}, ${m.start.toFixed(2)} s): ${what}` }))), ...leaving(all), ...loose, ...film.list];
    const check = saveCheck(dir, { print, whole: !names, faults, accepted: readCheck(dir)?.accepted ?? [], lift: film.lift, words: all.map(({ faults: f, ...m }) => ({ ...m, faults: f.map(([, what]) => what) })) });
    const [bad, cleared] = [all.filter((m) => m.faults.length), all.filter((m) => m.contrast > m.raw + 0.3)];
    console.log(`${all.length - bad.length} of ${all.length} words pass${cleared.length ? `; ${cleared.length} made clearer by a local curve` : ""}`);
    console.log(shots.map((s) => { const e = energy([s], scans); return `${s.name} ${s.from.toFixed(1)}-${s.to.toFixed(1)} s ${s.part} light ${e.light.toFixed(0)} change ${e.change.toFixed(1)}`; }).join("\n"));
    const open = openFaults(check); console.log(open.length ? `${open.length} open:\n${open.map((f) => `  ${f.what}`).join("\n")}` : `nothing open${names ? " in these shots" : ""}`);
    if (all.length) console.log(`look at ${sheets(dir, folder, all.length).join(", ")}`);
    report(tab);
  } finally { rmSync(folder, { recursive: true, force: true }); await chrome.close(); }
});
