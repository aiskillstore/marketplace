#!/usr/bin/env node
// Turns an HTML film (made with film.js) into an MP4. Needs Node 22 or newer, FFmpeg, and Chrome, Edge or Chromium. No packages.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { cpus, homedir, tmpdir } from "node:os";
import { basename, dirname, extname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { makeTrack } from "./sound.mjs";

const HELP = `Turn an HTML film into an MP4.

  node render.mjs film.html --stills 0,4.5,22     pictures of these moments. Look at them first.
  node render.mjs film.html --check               text that is too small, too short on screen, cut off or covered
  node render.mjs film.html --draft               a small, fast MP4
  node render.mjs film.html                       film.mp4 at full size, with the sounds of the film
  node render.mjs film.html --music track.mp3 --voice voice.wav --out launch.mp4

Options
  --out FILE        where to write (for --stills: a folder)
  --from S --to S   only this part of the film, without sound
  --fps N           frames a second (default: the value in film(), 30)
  --no-sound        no sound track
  --workers N       pages that draw at the same time (default ${Math.max(2, Math.min(6, Math.floor(cpus().length / 2)))})
  --json            print the result as JSON

Set CHROME_PATH or FFMPEG_PATH if a program is not found.
Exit code: 0 done, 1 --check found something to fix, 2 it did not work.`;

const FFMPEG = process.env.FFMPEG_PATH || "ffmpeg";
/** Seconds to read a text: 0.33 s for each word and 0.3 s to find it. */
const readingTime = (text) => Math.max(0.9, 0.3 + 0.33 * text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length);

function findChrome() {
  const { LOCALAPPDATA = "", PROGRAMFILES = "", "PROGRAMFILES(X86)": X86 = "" } = process.env, home = homedir();
  const known = [
    process.env.CHROME_PATH,
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", `${home}/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`, "/Applications/Chromium.app/Contents/MacOS/Chromium", "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge", "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
    "/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser", "/snap/bin/chromium", "/usr/bin/microsoft-edge",
    ...[PROGRAMFILES, X86, LOCALAPPDATA].flatMap((p) => [`${p}/Google/Chrome/Application/chrome.exe`, `${p}/Microsoft/Edge/Application/msedge.exe`]),
  ].find((p) => p && existsSync(p));
  if (known) return known;
  // Playwright and Puppeteer keep their own copy.
  for (const cache of [`${home}/Library/Caches/ms-playwright`, `${home}/.cache/ms-playwright`, `${home}/.cache/puppeteer/chrome`]) {
    if (!existsSync(cache)) continue;
    const file = readdirSync(cache, { recursive: true }).map(String).find((p) => /(?:^|[\\/])(?:chrome|chrome-headless-shell|Chromium|Google Chrome for Testing)$/.test(p) && statSync(join(cache, p)).isFile());
    if (file) return join(cache, file);
  }
  throw new Error("Chrome, Edge or Chromium is not found. Install one, or set CHROME_PATH to the program.");
}

function ffmpeg(args, keep = false) {
  return new Promise((done, fail) => {
    const p = spawn(FFMPEG, ["-hide_banner", "-nostats", ...(keep ? [] : ["-loglevel", "error"]), "-y", ...args], { stdio: ["ignore", "ignore", "pipe"] });
    let err = "";
    p.stderr.on("data", (d) => (err += d));
    p.on("error", (e) => fail(e.code === "ENOENT" ? new Error("FFmpeg is not installed: https://ffmpeg.org/download.html") : e));
    p.on("close", (code) => (code === 0 ? done({ err }) : fail(new Error(`FFmpeg: ${err.trim().split("\n").slice(-3).join("\n")}`))));
  });
}

/** A very small client for the browser's own remote protocol. */
export class Browser {
  static async open() {
    const b = new Browser(), profile = mkdtempSync(join(tmpdir(), "film-"));
    b.process = spawn(findChrome(), ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check", "--disable-updater-scheduler", "--hide-scrollbars", "--mute-audio", "--allow-file-access-from-files", "--force-color-profile=srgb", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows", "--autoplay-policy=no-user-gesture-required", ...(process.getuid?.() === 0 ? ["--no-sandbox"] : []), "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
    const stopped = new Promise((done) => b.process.once("exit", done));
    // A helper of the browser, for example its updater, can hold this pipe open for many minutes. Without destroy(), Node waits for it.
    b.close = async () => { b.process.kill(); await stopped; b.process.stderr.destroy(); rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); };
    const giveUp = async (e) => { await b.close(); throw e; };
    const address = await new Promise((done, fail) => {
      let text = "";
      b.process.stderr.on("data", (d) => { text += d; const m = text.match(/DevTools listening on (ws:\S+)/); if (m) done(m[1]); });
      b.process.on("exit", () => fail(new Error(`The browser stopped: ${text.trim().split("\n").at(-1)}`)));
      setTimeout(() => fail(new Error("The browser did not start in 30 seconds.")), 30000).unref();
    }).catch(giveUp);
    b.socket = new WebSocket(address); b.calls = new Map(); b.events = []; b.id = 0;
    await new Promise((done, fail) => { b.socket.onopen = done; b.socket.onerror = () => fail(new Error("Cannot talk to the browser.")); }).catch(giveUp);
    b.socket.onclose = () => b.calls.forEach((call) => call.fail(new Error("The browser stopped.")));
    b.socket.onmessage = ({ data }) => {
      const m = JSON.parse(data), call = b.calls.get(m.id);
      if (call) { b.calls.delete(m.id); m.error ? call.fail(new Error(m.error.message)) : call.done(m.result); }
      else b.events.forEach((listen) => listen(m));
    };
    return b;
  }
  send(method, params = {}, sessionId) { return new Promise((done, fail) => { if (this.socket.readyState > 1) return fail(new Error("The browser stopped.")); const id = ++this.id; this.calls.set(id, { done, fail }); this.socket.send(JSON.stringify({ id, method, params, sessionId })); }); }

  /** Opens the film in its own window and waits until it is ready. */
  async page(url, width, height, scale) {
    const { targetId } = await this.send("Target.createTarget", { url: "about:blank", newWindow: true, width, height });
    const { sessionId } = await this.send("Target.attachToTarget", { targetId, flatten: true });
    const send = (method, params) => this.send(method, params, sessionId), problems = [];
    this.events.push((m) => {
      if (m.sessionId !== sessionId) return;
      if (m.method === "Runtime.exceptionThrown") problems.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
      if (m.method === "Network.loadingFailed" && !m.params.canceled) problems.push(`A file did not load: ${m.params.errorText}`);
    });
    await Promise.all([send("Page.enable"), send("Runtime.enable"), send("Network.enable"), send("Page.addScriptToEvaluateOnNewDocument", { source: "window.__rendering = true" }), send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: scale, mobile: false }), send("Emulation.setFocusEmulationEnabled", { enabled: true })]);
    const run = async (expression) => {
      const { result, exceptionDetails: bad } = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
      if (bad) throw new Error((bad.exception?.description ?? bad.text).split("\n")[0].replace(/^(?:Uncaught )?(?:\w*Error: )?/, ""));
      return result.value;
    };
    const loaded = new Promise((done) => this.events.push((m) => m.sessionId === sessionId && m.method === "Page.loadEventFired" && done()));
    const { errorText } = await send("Page.navigate", { url });
    if (errorText) throw new Error(`Cannot open the page: ${errorText}`);
    await loaded;
    const film = await run("(async () => { if (!window.filmReady) throw new Error('The page does not call film(). Load film.js and call film({ duration }, (f) => { ... }).'); const f = window.__film = await window.filmReady; return { duration: f.duration, width: f.width, height: f.height, fps: f.fps, cues: f.cues }; })()").catch((e) => { throw new Error([e.message, ...problems.filter((p) => !p.includes(e.message))].join("\n")); });
    return { film, run, send, problems };
  }
}

const seek = (page, t) => page.run(`(async () => { await __film.seek(${t}); await new Promise((d) => requestAnimationFrame(() => requestAnimationFrame(d))); })()`);
const shoot = async (page, quality) => { const { data } = await page.send("Page.captureScreenshot", { format: "jpeg", quality, optimizeForSpeed: true }); return Buffer.from(data, "base64"); };

/** Reads the film every 0.1 s and lists text that a viewer cannot read. */
async function checkText(page) {
  const { duration, width, height } = page.film, step = 0.1, fix = [], consider = [], unit = Math.min(width, height) / 1080;
  const everything = await page.run(`(async () => { const all = []; for (let i = 0; i * ${step} < ${duration}; i++) { await __film.seek(i * ${step}); all.push(__film.readable()); } return all; })()`);
  const quote = (t) => `"${t.length > 46 ? `${t.slice(0, 45)}…` : t}"`, at = (n) => `${Math.round(n * 10) / 10} s`;
  // A number that counts up is one text, not a hundred.
  const same = (x) => x.text.replace(/\d+/g, "#"), texts = new Map(), pairs = new Map(), unseen = new Map();
  // Text behind something solid is not on the screen. That is right for a wipe, and wrong if nobody ever sees the text.
  const samples = everything.map((list, i) => list.filter((x) => { if (x.covered !== "all") return true; if (!unseen.has(same(x))) unseen.set(same(x), { text: x.text, first: i * step }); return false; }));
  samples.forEach((list, i) => {
    for (const x of list) {
      if (x.opacity < 0.85) continue;
      const key = same(x), e = texts.get(key) ?? { ...x, first: i * step, seen: 0, biggest: 0, over: 0, cutFor: 0, hidden: 0 }, [l, t, r, b] = x.box;
      e.seen += step; e.last = i * step; e.biggest = Math.max(e.biggest, x.size);
      if (!x.interface && (l < -2 || t < -2 || r > width + 2 || b > height + 2)) e.over += step;
      if (x.cut) e.cutFor += step;
      if (x.covered) e.hidden += step;
      texts.set(key, e);
    }
    const own = list.filter((x) => !x.interface && x.opacity > 0.5);
    own.forEach((a, n) => own.slice(n + 1).forEach((b) => {
      const w = Math.min(a.box[2], b.box[2]) - Math.max(a.box[0], b.box[0]), h = Math.min(a.box[3], b.box[3]) - Math.max(a.box[1], b.box[1]), key = `${a.text}|${b.text}`;
      if (w > 6 && h > Math.min(a.size, b.size) * 0.35) pairs.set(key, { a: a.text, b: b.text, at: pairs.get(key)?.at ?? i * step, n: (pairs.get(key)?.n ?? 0) + 1 });
    }));
  });
  for (const [key, e] of unseen) if (!texts.has(key)) fix.push(`${quote(e.text)} is never visible. Something covers it from ${at(e.first)}.`);
  for (const e of texts.values()) {
    if (e.over >= 0.45) fix.push(`${quote(e.text)} goes over the edge of the picture at ${at(e.first)}.`);
    if (e.cutFor >= 0.45) fix.push(`${quote(e.text)} does not fit in its box at ${at(e.first)}. If you want the cut, use overflow: clip.`);
    if (e.hidden >= 0.45) fix.push(`Something covers a part of ${quote(e.text)} (first on screen at ${at(e.first)}).`);
    if (e.interface) continue;
    if (e.biggest < 40 * unit) fix.push(`${quote(e.text)} is ${Math.round(e.biggest)} px at ${at(e.first)}. On a phone that is about ${Math.round((e.biggest * 390) / width)} px. Use ${Math.round(56 * unit)} px or more.`);
    const need = readingTime(e.text);
    if (e.seen + 0.15 < need && e.last < duration - 0.3) fix.push(`${quote(e.text)} can be read for ${at(e.seen)} at ${at(e.first)}. It needs ${at(need)}.`);
  }
  for (const p of pairs.values()) if (p.n >= 3) fix.push(`${quote(p.a)} and ${quote(p.b)} are on top of each other at ${at(p.at)}.`);
  let small = null;
  [...samples, null].forEach((list, i) => {
    const biggest = list ? Math.max(0, ...list.filter((x) => x.opacity > 0.5).map((x) => x.size)) : Infinity;
    if (biggest < 48 * unit) small = { from: small?.from ?? i * step, size: Math.max(small?.size ?? 0, biggest) };
    else { if (small && i * step - small.from > 1.5) consider.push(`From ${at(small.from)} to ${at(i * step)} ${small.size ? `the biggest text is ${Math.round(small.size)} px. Zoom in, or add a line of ${Math.round(72 * unit)} px` : "there are no words. Is the picture clear without them"}${small.size ? "." : "?"}`); small = null; }
  });
  return { fix, consider };
}

async function drawFilm(browser, first, url, { size, fps, from, to, workers, quality, out, track }) {
  const count = Math.max(1, Math.round((to - from) * fps)), pages = [first, ...(await Promise.all(Array.from({ length: Math.min(workers, count) - 1 }, () => browser.page(url, first.film.width, first.film.height, size))))];
  const encoder = spawn(FFMPEG, ["-hide_banner", "-loglevel", "error", "-y", "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", String(fps), "-i", "-", ...(track ? ["-i", track] : []), "-map", "0:v", ...(track ? ["-map", "1:a", "-c:a", "aac", "-b:a", "192k"] : []), "-vf", "scale=in_color_matrix=bt601:in_range=pc:out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int,format=yuv420p,setparams=range=tv:color_primaries=bt709:color_trc=bt709:colorspace=bt709", "-c:v", "libx264", "-preset", quality > 90 ? "medium" : "veryfast", "-crf", quality > 90 ? "16" : "24", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv", "-movflags", "+faststart", out], { stdio: ["pipe", "ignore", "pipe"] });
  let err = "", next = 0, written = 0;
  encoder.stderr.on("data", (d) => (err += d));
  const finished = new Promise((done, fail) => { encoder.on("error", (e) => fail(e.code === "ENOENT" ? new Error("FFmpeg is not installed: https://ffmpeg.org/download.html") : e)); encoder.on("close", (code) => (code === 0 ? done() : fail(new Error(`FFmpeg: ${err.trim()}`)))); });
  finished.catch(() => {}); encoder.stdin.on("error", () => {});
  const ready = new Map(), pause = () => new Promise((done) => setTimeout(done, 5));
  await Promise.race([finished, Promise.all(pages.map(async (page) => {
    while (next < count) {
      const i = next++;
      await seek(page, from + i / fps);
      ready.set(i, await shoot(page, quality));
      while (ready.has(written)) { const frame = ready.get(written); ready.delete(written++); if (!encoder.stdin.write(frame)) await new Promise((done) => encoder.stdin.once("drain", done)); }
      while (next < count && i - written > pages.length * 4) await pause();
      if (process.stderr.isTTY && i % 15 === 0) process.stderr.write(`\r${Math.round((100 * written) / count)}%  `);
    }
  }))]).catch((e) => { next = count; encoder.kill("SIGKILL"); throw e; }); // Without this, FFmpeg waits for more pictures and the program does not end.
  encoder.stdin.end();
  await finished;
  if (process.stderr.isTTY) process.stderr.write("\r      \r");
}

async function main(args) {
  if (args.includes("--help") || args.includes("-h")) return console.log(HELP), 0;
  const VALUES = ["--out", "--from", "--to", "--fps", "--workers", "--stills", "--music", "--voice"], given = {};
  let input = null;
  for (let i = 0; i < args.length; i++) {
    if (VALUES.includes(args[i])) given[args[i].slice(2)] = args[++i];
    else if (["--check", "--draft", "--no-sound", "--json"].includes(args[i])) given[args[i].slice(2)] = true;
    else if (args[i].startsWith("--")) return console.error(`There is no option ${args[i]}. Run with --help.`), 2;
    else input = resolve(args[i]);
  }
  if (!input) return console.error(`${HELP}\n\nGive the path of an HTML film.`), 2;
  for (const file of [input, given.music, given.voice].filter(Boolean)) if (!existsSync(file)) return console.error(`This file does not exist: ${file}`), 2;
  if (typeof WebSocket === "undefined") return console.error(`Node 22 or newer is needed. This is Node ${process.versions.node}.`), 2;

  const name = basename(input, extname(input)), url = pathToFileURL(input).href, began = Date.now();
  const say = (result, text) => console.log(given.json ? JSON.stringify(result, null, 2) : text);
  const browser = await Browser.open(), work = mkdtempSync(join(tmpdir(), "film-"));
  try {
    const stills = given.stills?.split(",").map(Number), size = given.draft || stills ? 0.5 : 1;
    // The size of the film is known only after it opens.
    let first = await browser.page(url, 1920, 1080, size);
    const { width, height, duration } = first.film;
    if (width !== 1920 || height !== 1080) first = await browser.page(url, width, height, size);

    if (stills || given.check) {
      const result = {}, text = [];
      if (stills) {
        if (stills.some((t) => !(t >= 0))) return console.error("--stills needs seconds, for example --stills 0,4.5,22"), 2;
        const folder = resolve(given.out ?? join(dirname(input), "stills"));
        mkdirSync(folder, { recursive: true });
        result.files = [];
        for (const t of stills) { await seek(first, Math.min(t, duration)); const file = join(folder, `${name}-${t.toFixed(2).padStart(6, "0")}s.jpg`); writeFileSync(file, await shoot(first, 92)); result.files.push(file); }
        text.push(`Pictures at half size (${width / 2}x${height / 2}):\n${result.files.map((f) => `- ${f}`).join("\n")}`);
      }
      if (given.check) {
        const r = await checkText(first), list = (title, items) => (items.length ? `\n${title} (${items.length})\n${items.map((x) => `- ${x}`).join("\n")}\n` : "");
        Object.assign(result, { ok: !r.fix.length, ...r });
        text.push(`${name}: ${duration} s, ${width}x${height}.\n${list("FIX", r.fix)}${list("CONSIDER", r.consider)}\n${r.fix.length ? "Fix the text, then run the check again." : `All text is big enough and stays long enough.${stills ? "" : " Now look at the pictures: --stills."}`}`);
      }
      say(result, text.join("\n\n"));
      return result.fix?.length ? 1 : 0;
    }

    const from = Number(given.from ?? 0), to = Math.min(duration, Number(given.to ?? duration)), part = from > 0 || to < duration;
    const fps = Number(given.fps ?? (given.draft ? Math.min(24, first.film.fps) : first.film.fps)), out = resolve(given.out ?? join(dirname(input), `${name}${part ? `-${from}-${to}` : ""}${given.draft ? "-draft" : ""}.mp4`));
    if (!(to > from) || !(fps > 0)) return console.error("--from must be before --to, and --fps must be more than 0."), 2;
    mkdirSync(dirname(out), { recursive: true });
    const track = part || given["no-sound"] ? null : await makeTrack({ cues: first.film.cues, duration, music: given.music, voice: given.voice, folder: work, ffmpeg });
    await drawFilm(browser, first, url, { size, fps, from, to, workers: Number(given.workers) || Math.max(2, Math.min(6, Math.floor(cpus().length / 2))), quality: given.draft ? 80 : 96, out, track });
    const seconds = Math.round((Date.now() - began) / 100) / 10, megabytes = Math.round(statSync(out).size / 104857.6) / 10;
    say({ file: out, seconds: to - from, width: width * size, height: height * size, fps, megabytes, sound: Boolean(track), took: seconds, problems: first.problems }, `${out}\n${Math.round((to - from) * 10) / 10} s, ${width * size}x${height * size}, ${fps} fps, ${megabytes} MB, ${track ? "with sound" : "no sound"}. It took ${seconds} s.${first.problems.length ? `\nThe page had problems:\n${first.problems.map((p) => `- ${p}`).join("\n")}` : ""}`);
    return 0;
  } finally { await browser.close(); rmSync(work, { recursive: true, force: true }); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2)).then((code) => (process.exitCode = code), (e) => { console.error(e.message); process.exitCode = 2; });
