#!/usr/bin/env node
// Counts and checks the text of a launch post. Needs Node 18 or newer and no packages.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const LIMITS = { x: 280, linkedin: 3000, "youtube-title": 100, "ph-tagline": 60, "ph-description": 260 };
const HELP = `Check the text of a launch post.

  node check-post.mjs post.txt                    one X post
  node check-post.mjs thread.txt                  a thread: put a line with only --- between the posts
  node check-post.mjs text.txt --for linkedin     other places: ${Object.keys(LIMITS).join(", ")}
  echo "Hello" | node check-post.mjs - --json     read from standard input, print JSON

X counts every link as 23 characters and every emoji as 2. This script does the same.
Exit code: 0 nothing to fix, 1 something to fix, 2 the text cannot be read.`;

const LINK = /https?:\/\/\S+|\b(?:[a-z0-9-]+\.)+(?:com|ai|dev|io|app|co|so|org|net|sh|xyz)(?:\/\S*)?(?![\w.])/gi;
const EMPTY = /\b(revolutioni[sz]\w*|revolutionary|game[- ]chang\w+|seamless(?:ly)?|effortless(?:ly)?|supercharg\w+|unleash\w*|unlock\w*|empower\w*|cutting[- ]edge|next[- ]gen(?:eration)?|state[- ]of[- ]the[- ]art|world[- ]class|best[- ]in[- ]class|all[- ]in[- ]one|the future of|to the next level|ai[- ]powered|like never before)\b/gi;

const words = (s) => s.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));

/** The length as X counts it. */
export function countX(text) {
  let n = 0;
  const rest = text.normalize("NFC").replace(LINK, () => ((n += 23), ""));
  for (const { segment } of new Intl.Segmenter("en", { granularity: "grapheme" }).segment(rest)) {
    if (/\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20E3/u.test(segment)) { n += 2; continue; }
    for (const c of segment) { const p = c.codePointAt(0); n += p <= 4351 || (p >= 8192 && p <= 8205) || (p >= 8208 && p <= 8223) || (p >= 8242 && p <= 8247) ? 1 : 2; }
  }
  return n;
}

export function checkPost(text, place = "x", main = true) {
  const t = text.trim(), fix = [], consider = [], limit = LIMITS[place];
  const length = place === "x" ? countX(t) : [...t].length;
  const line = t.split("\n").find((l) => l.trim()) ?? "", n = words(line).length;
  if (!t) return { length: 0, limit, firstLineWords: 0, fix: ["The text is empty."], consider };
  if (length > limit) fix.push(`${length} characters. The limit is ${limit}.${place === "x" ? " Longer posts also got fewer likes for each view." : ""}`);
  const blanks = t.match(/\[[^\]\n]{2,40}\]|\{[^}\n]{2,40}\}|\bTODO\b|\bXX+\b/g);
  if (blanks) fix.push(`Fill in ${[...new Set(blanks)].join(", ")}.`);
  if (place === "x" && /^\s*@/.test(t)) fix.push('It starts with "@". X can treat it as a reply and show it to fewer people. Start with another word.');
  if (main && (place === "x" || place === "linkedin")) {
    if (n >= 20) fix.push(`The first line has ${n} words. Lines of 20 words or more got about half the views. Use 8 words or fewer.`);
    else if (n > 12) consider.push(`The first line has ${n} words. 8 words or fewer got the most views.`);
    if (/\b(excited|thrilled|proud|happy|pleased|delighted) to\b/i.test(t)) consider.push('"Excited to" is about you. Start with what people can do now.');
  }
  const tags = t.match(/(?:^|\s)#\p{L}[\p{L}\p{N}_]*/gu) ?? [];
  if (place === "x" && tags.length) consider.push(`${tags.length === 1 ? "One hashtag" : `${tags.length} hashtags`}. Only 2% of the launch posts in our study use one. Cut it.`);
  const empty = [...new Set((t.match(EMPTY) ?? []).map((w) => w.toLowerCase()))];
  if (empty.length) consider.push(`A competitor could say this too: ${empty.map((w) => `"${w}"`).join(", ")}. Say what the product does.`);
  return { length, limit, firstLineWords: n, fix, consider };
}

function main(args) {
  if (args.includes("--help") || args.includes("-h")) return console.log(HELP), 0;
  const at = args.indexOf("--for"), place = at >= 0 ? args[at + 1] : "x";
  if (!LIMITS[place]) return console.error(`--for must be one of: ${Object.keys(LIMITS).join(", ")}.`), 2;
  const file = args.find((a, i) => (a === "-" || !a.startsWith("-")) && (at < 0 || i !== at + 1));
  if (!file) return console.error(`${HELP}\n\nGive the path of a text file.`), 2;
  let text;
  try { text = readFileSync(file === "-" ? 0 : file, "utf8"); } catch (e) { return console.error(`Cannot read ${file}: ${e.message}`), 2; }
  const posts = text.split(/^\s*---\s*$/m).filter((p, i, all) => p.trim() || all.length === 1).map((p, i) => checkPost(p, place, i === 0));
  if (args.includes("--json")) console.log(JSON.stringify(posts, null, 2));
  else posts.forEach((p, i) => {
    console.log(`${posts.length > 1 ? `Post ${i + 1}: ` : ""}${p.length} of ${p.limit} characters. First line: ${p.firstLineWords} words.`);
    for (const x of p.fix) console.log(`  FIX: ${x}`);
    for (const x of p.consider) console.log(`  CONSIDER: ${x}`);
  });
  return posts.some((p) => p.fix.length) ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = main(process.argv.slice(2));
