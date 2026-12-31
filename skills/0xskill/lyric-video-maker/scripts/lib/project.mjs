// A film project on disk: install its exact packages, bundle it into one page, open that page in Chrome.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { seconds } from "./audio.mjs";
import { launchChrome } from "./chrome.mjs";

/** Seconds a film may run before the first word; after that its title must stand in the first second. */
export const SILENT = 0.9;
/** Output sizes. The film names its own in film/film.js. */
export const SIZES = { "9:16": [1080, 1920], "16:9": [1920, 1080], "1:1": [1080, 1080] };
export const FPS = 30;

/** Words and --options of a command line. `flags` take no value. */
export const readArgs = (argv, flags = []) => {
  const [words, options] = [[], {}];
  for (let i = 0; i < argv.length; i += 1) {
    const name = argv[i].startsWith("--") ? argv[i].slice(2) : null;
    if (!name) words.push(argv[i]);
    else if (flags.includes(name)) options[name] = true;
    else { options[name] = argv[i + 1]; i += 1; if (options[name] === undefined) throw new Error(`--${name} needs a value`); }
  }
  return { words, options };
};
/** Run a command-line tool: help, and errors as one line. */
export const command = (help, main) => {
  const argv = process.argv.slice(2);
  if (argv.length === 0 || argv.includes("--help")) { console.log(help); return; }
  main(argv).catch((error) => { console.error(error.message); process.exitCode = 1; });
};
export const run = (cmd, args, options = {}) => {
  const done = spawnSync(cmd, args, { encoding: "utf8", maxBuffer: 1 << 28, ...options });
  if (done.error) throw new Error(`${cmd} could not start: ${done.error.message}`);
  if (done.status !== 0) throw new Error(`${cmd} failed:\n${String(done.stderr).trim().split("\n").slice(-8).join("\n")}`);
  return done;
};

export const openProject = (path) => {
  const dir = resolve(path ?? ".");
  for (const file of ["package.json", "kit/film.js", "film/film.js"]) if (!existsSync(join(dir, file))) throw new Error(`${dir} is not a film project (no ${file}); make one with new.mjs`);
  return dir;
};
export const install = (dir) => {
  const { dependencies } = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
  const missing = Object.entries(dependencies).filter(([name, version]) => { const file = join(dir, "node_modules", name, "package.json"); return !existsSync(file) || (/^\d/.test(version) && JSON.parse(readFileSync(file, "utf8")).version !== version); });
  if (!missing.length) return;
  console.log(`installing ${missing.map(([name, version]) => `${name}@${version}`).join(", ")}`);
  run("npm", ["install", "--ignore-scripts", "--no-audit", "--no-fund"], { cwd: dir, shell: process.platform === "win32" });
};
/** The song as the user gave it, copied into the project by new.mjs. */
export const songOf = (dir) => { const name = readdirSync(join(dir, "song")).find((f) => f.startsWith("song.")); if (!name) throw new Error("no song in song/; make the project with new.mjs"); return join(dir, "song", name); };
export const wordsFile = (dir) => join(dir, "song/words.json");
export const readWords = (dir) => { if (!existsSync(wordsFile(dir))) throw new Error("song/words.json is missing: run align.mjs first"); const data = JSON.parse(readFileSync(wordsFile(dir), "utf8")), long = seconds(songOf(dir)); if (Math.abs(data.duration - long) > 0.05) throw new Error(`song/words.json says ${data.duration} s, the song lasts ${long.toFixed(2)} s: the film runs to the last sound of the song; put the duration back`); return data; };
/** The name the film shows in its first second, or "". */
export const titleIn = (dir) => JSON.parse(`"${readFileSync(join(dir, "film/film.js"), "utf8").match(/^\s*title:\s*"((?:[^"\\]|\\.)*)"/m)?.[1] ?? ""}"`);
export const aspectOf = (dir) => { const name = readFileSync(join(dir, "film/film.js"), "utf8").match(/aspect:\s*["'](\d+:\d+)["']/)?.[1]; if (!SIZES[name]) throw new Error(`film/film.js: aspect must be one of ${Object.keys(SIZES).join(", ")}`); return name; };
/** A page of our own making, as pictures: html is drawn at width × height. */
export const drawPages = async (pages, width, height) => {
  const chrome = await launchChrome();
  try { for (const { html, file } of pages) { const page = join(tmpdir(), `lyric-page-${process.pid}.html`); writeFileSync(page, `<!doctype html><meta charset="utf-8">${html}`); const tab = await chrome.openPage(page, { width, height, scale: 1 }); writeFileSync(file, await tab.shot({ format: "jpeg", quality: 88 })); rmSync(page, { force: true }); } } finally { await chrome.close(); }
};

let opened = 0;
/** Bundle the project and open it. scale 1 = full size. Returns { chrome, tab, total }. */
export const openFilm = async (dir, scale) => {
  readWords(dir);
  const size = SIZES[aspectOf(dir)];
  install(dir);
  const { build } = createRequire(join(dir, "package.json"))("esbuild");
  const opentype = { name: "opentype", setup: (b) => b.onResolve({ filter: /^https:.*opentype/ }, () => b.resolve("opentype.js", { kind: "import-statement", resolveDir: dir })) }; // Three.js loads it from a CDN; the film must work offline
  const { outputFiles } = await build({ entryPoints: [join(dir, "kit/film.js")], bundle: true, write: false, format: "iife", target: "chrome120", minify: true, loader: { ".woff": "binary", ".woff2": "binary", ".ttf": "binary", ".otf": "binary", ".json": "json", ".png": "dataurl", ".jpg": "dataurl", ".svg": "text" }, logLevel: "silent", plugins: [opentype] })
    .catch(({ errors = [], message }) => { throw new Error(errors.length ? errors.slice(0, 6).map(({ text, location }) => `${location ? `${location.file}:${location.line}: ` : ""}${text}`).join("\n") : message); });
  const [w, h] = size.map((v) => Math.round((v * scale) / 2) * 2);
  const logo = ["logo.svg", "logo.png"].map((name) => join(dir, "film", name)).find(existsSync);
  const mark = logo ? `<img alt="" src="data:image/${logo.endsWith("svg") ? "svg+xml" : "png"};base64,${readFileSync(logo).toString("base64")}">` : "";
  const page = readFileSync(join(dir, "kit/page.html"), "utf8").replaceAll("__W__", w).replaceAll("__H__", h).replaceAll("__CW__", size[0] / 2).replaceAll("__CH__", size[1] / 2).replace("__MARK__", mark).replace("__CODE__", () => outputFiles[0].text.replaceAll("</script", "<\\/script"));
  const file = join(dir, `build/film-${process.pid}-${opened += 1}.html`); // its own page: another script may open the film in another size at the same moment
  mkdirSync(join(dir, "build"), { recursive: true });
  writeFileSync(file, page);
  const chrome = await launchChrome();
  try {
    const tab = await chrome.openPage(file, { width: size[0] / 2, height: size[1] / 2, scale: (w * 2) / size[0] });
    await tab.run("window.__READY__");
    return { chrome, tab, total: await tab.run("__FILM__.total") };
  } catch (error) { await chrome.close(); throw error; } finally { rmSync(file, { force: true }); }
};
/** Messages the page wrote: shader errors, failed code. */
export const report = (tab) => { if (tab.problems.length) console.log(`the page reported ${tab.problems.length} problem(s):\n${[...new Set(tab.problems)].slice(0, 6).join("\n").slice(0, 3000)}`); };
