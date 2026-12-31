#!/usr/bin/env node
// Start a film project: the renderer (kit/), an empty film (film/) and the user's song (song/).
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { seconds } from "./lib/audio.mjs";
import { SIZES, command, install, readArgs, run } from "./lib/project.mjs";

const HELP = `Usage: node scripts/new.mjs <project-dir> <song file> [--aspect 9:16 | 16:9 | 1:1] [--cut 45.2-75]

Makes the folder, copies the song into it unchanged, and installs the packages (Three.js, esbuild, ONNX Runtime Web, fonts;
about 200 MB on disk, from npm). Default shape 9:16. --cut takes only these seconds of the song: only if the user wants a part.
`;
/** "My Song (final mix 2).wav" → "My Song"; empty when the file name says nothing. */
const titleOf = (song) => {
  const name = basename(song, extname(song)).replace(/[([].*?[)\]]/g, " ").replace(/[_-]+/g, " ").replace(/^\s*\d+[\s.]+/, "").replace(/\b(final|mix|mixdown|master|mastered|demo|export|bounce|copy|v\d+)\b/gi, " ").replace(/\s+/g, " ").trim();
  if (/^((song|track|audio|recording|untitled|new|\d+)\s*)*$/i.test(name)) return "";
  return name === name.toLowerCase() ? name.replace(/(^|\s)\S/g, (c) => c.toUpperCase()) : name;
};
command(HELP, async (argv) => {
  const { words: [path, song], options } = readArgs(argv);
  if (!song) throw new Error("give the song file: new.mjs <project-dir> <song file>");
  const [dir, aspect] = [resolve(path), options.aspect ?? "9:16"];
  if (!SIZES[aspect]) throw new Error(`--aspect must be one of ${Object.keys(SIZES).join(", ")}`);
  if (existsSync(join(dir, "kit"))) throw new Error(`${dir} is a project already`);
  if (!existsSync(song)) throw new Error(`no file ${song}`);
  const cut = options.cut?.split("-").map(Number);
  if (cut && !(cut[1] > cut[0])) throw new Error("--cut needs two seconds, for example 45.2-75");
  cpSync(fileURLToPath(new URL("../assets/starter", import.meta.url)), dir, { recursive: true });
  mkdirSync(join(dir, "song"), { recursive: true });
  const copy = join(dir, "song", cut ? "song.wav" : `song${extname(song).toLowerCase() || ".audio"}`);
  if (cut) run("ffmpeg", ["-v", "error", "-ss", String(cut[0]), "-to", String(cut[1]), "-i", song, "-vn", copy]); else cpSync(song, copy);
  if (cut) writeFileSync(join(dir, "song/part.json"), JSON.stringify({ part: `${options.cut} s of ${seconds(song).toFixed(1)} s` }));
  const [film, title] = [join(dir, "film/film.js"), titleOf(song)];
  writeFileSync(film, readFileSync(film, "utf8").replace('aspect: "9:16"', `aspect: "${aspect}"`).replace('title: ""', `title: ${JSON.stringify(title)}`));
  install(dir);
  console.log(`ready: ${dir} (${aspect}, song ${seconds(copy).toFixed(1)} s; ${title ? `title "${title}", from the file name` : "no title in the file name: write it into film/film.js if you know it"})\nnext: node scripts/align.mjs ${path} <lyrics file>`);
});
