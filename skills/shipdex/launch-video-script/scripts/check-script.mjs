#!/usr/bin/env node
// Checks a timed launch video script. Needs Node 18 or newer and no packages.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const HELP = `Check a timed launch video script.

  node check-script.mjs script.json            report in plain text
  node check-script.mjs script.json --json     the same report as JSON
  node check-script.mjs script.json --table    the script as a Markdown table, to show a person
  node check-script.mjs --example              a script that passes, to copy the format from
  cat script.json | node check-script.mjs -    read from standard input

Exit code: 0 nothing to fix, 1 something to fix, 2 the file cannot be read.`;

export const EXAMPLE = {
  product: "Refundly",
  length: 28,
  cta: "refundly.example",
  proof: [
    { claim: "13 refunds", source: "sample data, marked on screen" },
    { claim: "38 seconds", source: "screen recording take-3.mov, 0:04 to 0:42" },
    { claim: "$50", source: "the rule that the viewer sees at 9 s" },
  ],
  beats: [
    { start: 0, end: 4.5, type: "hook", product: true, show: "Refundly refund table, full screen. 14 labels change from Waiting to a green Refunded, one after the other. A clock runs to 0:38. Label: 10x speed.", text: "Your agent approved 13 refunds in 38 seconds" },
    { start: 4.5, end: 8, type: "pain", show: "The same work by hand. One browser tab opens for each customer until the bar is full. A big counter goes from 1 to 14.", text: "By hand, you open 14 tabs" },
    { start: 8, end: 13.5, type: "demo", show: "The words 'Approve refunds under $50' type into the rule box. The cursor clicks Save. The answer '13 of 14 refunds match' appears.", text: "Give it one rule" },
    { start: 13.5, end: 20, type: "demo", show: "Close-up of the photo in one order: an open box and a broken vase. The agent types this in the note. The label changes to Refunded.", text: "It checks every order" },
    { start: 20, end: 24, type: "demo", show: "Back to the table. Only the $289 row is yellow. The cursor clicks Approve and the row turns green. The green fills the screen.", text: "Over $50, it asks you" },
    { start: 24, end: 28, type: "cta", show: "Green end card with the name, one line and the address. Nothing moves for the last 3 seconds.", text: "Refundly. Clear your refunds today: refundly.example" },
  ],
};

const TYPES = ["hook", "pain", "reveal", "demo", "proof", "outcome", "cta", "story"];
const EMPTY = /\b(revolutioni[sz]\w*|revolutionary|game[- ]chang\w+|seamless(?:ly)?|effortless(?:ly)?|supercharg\w+|unleash\w*|unlock\w*|empower\w*|elevate\w*|streamlin\w+|leverag\w+|cutting[- ]edge|next[- ]gen(?:eration)?|state[- ]of[- ]the[- ]art|world[- ]class|best[- ]in[- ]class|all[- ]in[- ]one|one[- ]stop|robust|reimagin\w+|reinvent\w*|the future of|to the next level|fast[- ]paced world|say goodbye to|ai[- ]powered|powered by ai|like never before|what matters most|and so much more)\b/gi;
const VAGUE = /\b(montage|various|abstract|dynamic (?:visual|shot|transition|animation)s?|sleek|modern (?:ui|interface|office)|futuristic|b-?roll|(?:people|team|person|users?) (?:working|smiling|collaborating)|happy (?:team|customer|user)s?|engaging visuals?|visuals? of|shows? (?:the )?(?:features?|benefits?|product|app|ui|dashboard)|key features)\b/i;
const STOCK = /\b(particles?|gradient background|glowing orbs?|floating (?:icons|shapes|cards)|neon grid|glass ?morphism|stock (?:footage|video)s?)\b/i;
const CLAIM = /[$€£]\s?\d+(?:[.,]\d+)*(?:\s?(?:k|m|bn?|million|billion)\b)?|\b\d+(?:[.,]\d+)*\s?(?:%|percent\b|×|\+|(?:x|k|m|bn|ms|s|sec|secs|seconds?|min|mins|minutes?|hours?|days?|weeks?|months?|years?|times|users?|customers?|teams?|companies|people|developers?|stars|countries|million|billion|refunds?|tasks?|tickets?|calls?)\b)|\b\d{1,3}(?:,\d{3})+\b/gi;
const MANY = /\b(?:dozens|hundreds|thousands|millions|billions) of [a-z]+/gi;
const SUPERLATIVE = /\b(fastest|cheapest|smartest|best|the only|first ever|world'?s first|number one|#1|most (?:accurate|advanced|powerful|secure))\b/gi;
const COMMON = new Set("a an and are as at be but by for from has have i in into is it its just of on one or our so than that the their them then there they this to up us was we what when while who will with you your".split(" "));

const words = (s) => String(s ?? "").split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));
const digits = (s) => (String(s).match(/\d[\d,.]*/g) ?? []).map((d) => d.replace(/,/g, "").replace(/\.$/, ""));
const cards = (b) => (Array.isArray(b.text) ? b.text : b.text ? [b.text] : []).map(String).filter((t) => t.trim());
const sec = (n) => `${Math.round(n * 10) / 10} s`;
const span = (b) => `${Math.round(b.start * 10) / 10}-${sec(b.end)}`;
/** Seconds a viewer needs: 0.33 s for each word (broadcast subtitle pace) and 0.3 s to find the text. */
export const readingTime = (text) => Math.max(0.9, 0.3 + 0.33 * words(text).length);

/** Problems with the file itself. An empty list means that check() can run. */
export function validate(s) {
  if (!s || typeof s !== "object" || Array.isArray(s)) return ["The file must hold one JSON object. Run with --example to see the format."];
  const bad = [];
  if (!s.product) bad.push('"product" is missing: the name that viewers must remember.');
  if (!(s.length > 0)) bad.push('"length" is missing: the length of the video in seconds.');
  if (!s.cta) bad.push('"cta" is missing: the exact address, command or words that end the video.');
  if (!Array.isArray(s.beats) || !s.beats.length) return [...bad, '"beats" is missing: a list of parts, each with start, end, type and show.'];
  s.beats.forEach((b, i) => {
    const at = `beats[${i}]`;
    if (typeof b?.start !== "number" || typeof b?.end !== "number") bad.push(`${at}: "start" and "end" must be numbers in seconds.`);
    else if (b.end <= b.start) bad.push(`${at}: "end" (${b.end}) must be after "start" (${b.start}).`);
    if (!TYPES.includes(b?.type)) bad.push(`${at}: "type" is ${JSON.stringify(b?.type)}. Use one of: ${TYPES.join(", ")}.`);
  });
  return bad;
}

export function check(s) {
  const fix = [], consider = [];
  const b = s.beats, first = b[0], last = b[b.length - 1];
  const share = (types) => b.filter((x) => types.includes(x.type)).reduce((t, x) => t + x.end - x.start, 0);

  // 1. The timeline is complete.
  if (first.start > 0.05) fix.push(`Nothing is planned for 0-${sec(first.start)}. The first frame is what people see in the feed.`);
  b.slice(1).forEach((x, i) => {
    const gap = x.start - b[i].end;
    if (gap > 0.25) fix.push(`Nothing is planned for ${sec(b[i].end)} to ${sec(x.start)}.`);
    if (gap < -0.05) fix.push(`The parts at ${span(b[i])} and ${span(x)} overlap.`);
  });
  if (Math.abs(last.end - s.length) > 0.3) fix.push(`The last part ends at ${sec(last.end)}, but "length" is ${sec(s.length)}.`);

  // 2. The product comes early.
  const logoOnly = (x) => x.type === "reveal" && /\blogo\b/i.test(x.show ?? ""); // A logo is not the product.
  const seen = b.map((x) => (typeof x.product === "number" ? x.product : x.product === true || (x.product !== false && ["reveal", "demo"].includes(x.type) && !logoOnly(x)) ? x.start : null)).filter((x) => x !== null);
  const productAt = seen.length ? Math.min(...seen) : null;
  if (productAt === null) fix.push('No part shows the real product. Mark the parts that do with "product": true.');
  else if (productAt > 10) fix.push(`The product appears at ${sec(productAt)}. Show it in the first 5 s, and never after 10 s.`);
  else if (productAt > 5) consider.push(`The product appears at ${sec(productAt)}. The strongest videos show it in the first 5 s. Can the opening shot be the product itself?`);

  // 3. A short pain, a long demo.
  const pain = share(["pain"]), demo = share(["demo"]), demoShare = demo / s.length;
  if (pain > 8) fix.push(`The problem takes ${sec(pain)}. Keep it to 8 s or less, or cut it.`);
  if (!demo) fix.push('No part has the type "demo". Show the product doing the job.');
  else if (demoShare < 0.35) fix.push(`The demo fills ${Math.round(demoShare * 100)}% of the time. Aim for 50% or more.`);
  else if (demoShare < 0.5) consider.push(`The demo fills ${Math.round(demoShare * 100)}% of the time. 50% or more did better.`);

  // 4. People can hear it and read it.
  let spoken = 0, spokenTime = 0;
  for (const x of b) {
    const time = x.end - x.start, say = words(x.say), shown = cards(x);
    if (say.length) {
      spoken += say.length; spokenTime += time;
      const rate = say.length / time;
      if (rate > 2.9) fix.push(`${span(x)}: ${say.length} spoken words in ${sec(time)} is too fast (${rate.toFixed(1)} words a second). Say ${Math.floor(time * 2.4)} words or fewer.`);
      else if (rate > 2.6) consider.push(`${span(x)}: the voice is fast (${rate.toFixed(1)} words a second). 2.2 to 2.5 is easy to follow.`);
    }
    for (const card of shown) {
      const n = words(card).length, has = time / shown.length, need = readingTime(card);
      if (n > 14) fix.push(`${span(x)}: ${n} words on one card. Use 3 to 7 words, 14 at most: "${card.slice(0, 48)}..."`);
      else if (has + 0.05 < need) fix.push(`${span(x)}: "${card}" needs ${sec(need)} to read, but it gets ${sec(has)}. Use fewer words or more time.`);
    }
    if (say.length > 5 && shown.length) {
      const key = (list) => list.map((w) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "")).filter((w) => w && !COMMON.has(w));
      const heard = new Set(key(say)), read = key(shown.flatMap((c) => words(c)));
      if (read.length > 3 && read.filter((w) => heard.has(w)).length / read.length < 0.3) consider.push(`${span(x)}: the viewer hears one sentence and reads a different one. Show the key words of the voice.`);
    }
  }
  const opening = b.filter((x) => x.start < 5);
  if (!opening.some((x) => cards(x).length)) fix.push("No words are on screen in the first 5 s. Many people watch with the sound off.");

  // 5. The hook and the end.
  const hook = cards(first)[0] ?? first.say ?? "", n = words(hook).length;
  if (n > 16) consider.push(`The first line has ${n} words. 7 to 13 words did best.`);
  else if (n && n < 5) consider.push(`The first line has ${n} words. Very short openings did worse than 7 to 13 words. Does it say what is special?`);
  if (first.end - first.start > 8) consider.push(`The first part lasts ${sec(first.end - first.start)}. Change the picture after 3 to 5 s.`);
  const endText = [...cards(last), last.say ?? ""].join(" ").toLowerCase();
  if (last.type !== "cta") fix.push('The last part is not a "cta". End with one thing to do.');
  else {
    if (!cards(last).join(" ").toLowerCase().includes(String(s.cta).toLowerCase())) fix.push(`The end card does not show "${s.cta}".`);
    const hold = last.end - last.start;
    if (hold < 3) fix.push(`The end card stays for ${sec(hold)}. Hold it for 3 to 5 s so that people can read and type it.`);
    else if (hold > 12) consider.push(`The end card stays for ${sec(hold)}. 3 to 5 s is enough.`);
    if ((endText.match(/\b[\w-]+\.(?:com|ai|dev|io|app|co|so|org|net|sh|example)\b/g) ?? []).filter((x, i, all) => all.indexOf(x) === i).length > 1) consider.push("The end card has more than one address. Give one thing to do.");
  }
  if (!b.some((x) => cards(x).join(" ").toLowerCase().includes(String(s.product).toLowerCase()))) fix.push(`"${s.product}" is never on screen as text. Muted viewers cannot learn the name.`);

  // 6. Every claim is true and every shot is clear.
  const proven = (s.proof ?? []).filter((p) => p?.claim && p?.source);
  const empty = [], unclear = [];
  const known = new Set([...proven.flatMap((p) => digits(p.claim)), ...digits(s.product), ...digits(s.cta)]);
  for (const x of b) {
    const said = [...cards(x), x.say ?? ""].join(" . ");
    for (const claim of new Set(said.match(CLAIM) ?? [])) if (!digits(claim).every((d) => known.has(d))) fix.push(`${span(x)}: "${claim.trim()}" has no source. Add it to "proof" with the file or link that shows it, or cut it.`);
    for (const claim of new Set(said.match(MANY) ?? [])) if (!proven.some((p) => p.claim.toLowerCase().includes(claim.toLowerCase()))) fix.push(`${span(x)}: "${claim}" has no source. Write the real number and add it to "proof", or cut it.`);
    for (const word of new Set((said.match(SUPERLATIVE) ?? []).map((w) => w.toLowerCase()))) if (!proven.some((p) => p.claim.toLowerCase().includes(word))) consider.push(`${span(x)}: can you prove "${word}"? Show the test, or cut the word.`);
    for (const word of new Set((said.match(EMPTY) ?? []).map((w) => w.toLowerCase()))) empty.push(`"${word}" (${span(x)})`);
    if (VAGUE.test(x.show ?? "")) unclear.push(`${span(x)} ("${x.show.match(VAGUE)[0]}")`);
    else if (words(x.show).length < 5) unclear.push(`${span(x)} (too short)`);
    if (STOCK.test(x.show ?? "")) consider.push(`${span(x)}: "${x.show.match(STOCK)[0]}" looks like a template. Use the screens, colors and type of the product.`);
  }
  if (unclear.length) fix.push(`Nobody can film these shots yet: ${unclear.join(", ")}. Write exactly what is on screen and what moves.`);
  if (empty.length) consider.push(`A competitor could say this too: ${empty.join(", ")}. Say what the product does.`);
  if (/\blogo\b/i.test(first.show ?? "") && productAt !== first.start) fix.push("The video opens on a logo. Open on the product or on its result.");

  // 7. The length fits the content.
  if (s.length > 140) consider.push("X stops free accounts at 140 s. Longer videos need X Premium.");
  if (s.length > 60 && s.length <= 120) consider.push("60 to 120 s got the weakest response. Cut to 45 s or less, or keep it only for one complete, real job.");
  if (b.length > 6 && s.length < 60) consider.push(`${b.length} parts in ${sec(s.length)} is a lot. Which part can go?`);

  const stats = { length: s.length, beats: b.length, productAt, painSeconds: pain, demoShare: Math.round(demoShare * 100) / 100, hookWords: n, wordsPerSecond: spokenTime ? Math.round((spoken / spokenTime) * 10) / 10 : null, endCardSeconds: Math.round((last.end - last.start) * 10) / 10 };
  return { ok: !fix.length, stats, fix, consider };
}

export function table(s) {
  const cell = (t) => String(t ?? "").replace(/\|/g, "\\|").replace(/\n/g, " ") || "-";
  const voice = s.beats.some((b) => b.say);
  const head = ["Time", "Part", "On screen", "Words on screen", ...(voice ? ["Voice"] : [])];
  const rows = s.beats.map((b) => [span(b), b.type, b.show, cards(b).join(" / "), ...(voice ? [b.say] : [])]);
  return [head, head.map(() => "---"), ...rows].map((r) => `| ${r.map(cell).join(" | ")} |`).join("\n");
}

function report(s, r) {
  const { stats: t } = r;
  const list = (name, items) => (items.length ? `\n${name} (${items.length})\n${items.map((x) => `- ${x}`).join("\n")}\n` : "");
  return `${s.product}: ${sec(t.length)}, ${t.beats} parts. Product at ${t.productAt === null ? "never" : sec(t.productAt)}. Demo ${Math.round(t.demoShare * 100)}% of the time. Problem ${sec(t.painSeconds)}.${t.wordsPerSecond ? ` Voice ${t.wordsPerSecond} words a second.` : ""}
${list("FIX", r.fix)}${list("CONSIDER", r.consider)}
${r.ok ? "Nothing to fix. Now read it aloud once, and once with only the words on screen." : "Change these things, then run the check again."}`;
}

function main(args) {
  if (args.includes("--help") || args.includes("-h")) return console.log(HELP), 0;
  if (args.includes("--example")) return console.log(JSON.stringify(EXAMPLE, null, 2)), 0;
  const file = args.find((a) => a === "-" || !a.startsWith("-"));
  if (!file) return console.error(`${HELP}\n\nGive the path of a script.`), 2;
  let s;
  try { s = JSON.parse(readFileSync(file === "-" ? 0 : file, "utf8")); } catch (e) { return console.error(`Cannot read ${file}: ${e.message}`), 2; }
  const bad = validate(s);
  if (bad.length) return console.error(`The script is not complete:\n${bad.map((x) => `- ${x}`).join("\n")}\nRun with --example to see a correct file.`), 2;
  if (args.includes("--table")) return console.log(table(s)), 0;
  const r = check(s);
  console.log(args.includes("--json") ? JSON.stringify(r, null, 2) : report(s, r));
  return r.ok ? 0 : 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = main(process.argv.slice(2));
