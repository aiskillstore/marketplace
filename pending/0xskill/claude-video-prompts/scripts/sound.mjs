#!/usr/bin/env node
// Voice, music, effects and captions for a short video, from one file: <project>/sound.json.
// Plain Node (>= 20) and FFmpeg; the voice and the listening run through `npx hyperframes@0.9.33`.
// Format and advice: references/sound.md.
import { resolve } from "node:path";
import { BEDS } from "./lib/sound/beds.mjs";
import { loadConfig } from "./lib/sound/config.mjs";
import { makeMix } from "./lib/sound/mix.mjs";
import { AMBIENCES, EFFECTS } from "./lib/sound/names.mjs";
import { verifyFile } from "./lib/sound/verify.mjs";
import { makeVoice } from "./lib/sound/voice.mjs";

const list = (items) => Object.entries(items).map(([name, what]) => `  ${name.padEnd(10)} ${typeof what === "string" ? what : `${what.bpm} BPM, ${what.mood}`}`).join("\n");

const HELP = `Usage:
  node sound.mjs voice  <project> [--install]   speak every line, time the words, write the cues file
  node sound.mjs mix    <project>               music + effects + scene sound under the voice → soundtrack
  node sound.mjs verify <video>  [--project <project>] [--tolerance 0.15]
                                               loudness, true peak, silence, words heard, caption timing

<project> is the folder with sound.json. "voice" writes cues.json (line, word and caption times and every
resolved cue, in seconds) for the picture to read; "mix" writes the soundtrack the composition plays.
Run voice again after changing a line, mix again after changing music or effects. Exit code 1 on failure,
2 when the local voice needs a one-time install (--install, after asking the user).

Music beds:
${list(BEDS)}

Effects:
${list(EFFECTS)}

Scene sound (ambience):
${list(AMBIENCES)}
`;

const option = (args, name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
};

const main = () => {
  const [command, target, ...rest] = process.argv.slice(2);
  if (!command || command === "--help" || command === "-h" || rest.includes("--help")) {
    console.log(HELP);
    return 0;
  }
  if (!target) throw new Error(`"${command}" needs a path. Run with --help.`);
  if (command === "voice") {
    makeVoice(loadConfig(resolve(target)), { install: rest.includes("--install") });
    return 0;
  }
  if (command === "mix") {
    makeMix(loadConfig(resolve(target)));
    return 0;
  }
  if (command === "verify") {
    const project = option(rest, "--project");
    const { ok } = verifyFile(resolve(target), { projectDir: project && resolve(project), tolerance: Number(option(rest, "--tolerance", 0.15)) });
    return ok ? 0 : 1;
  }
  throw new Error(`unknown command "${command}". Run with --help.`);
};

try {
  process.exitCode = main();
} catch (error) {
  console.error(error.message);
  process.exitCode = error.code === "NEEDS_INSTALL" ? 2 : 1;
}
