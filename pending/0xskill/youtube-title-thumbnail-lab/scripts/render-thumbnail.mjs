#!/usr/bin/env node
// Render YouTube thumbnail drafts (1280x720 PNG) from a JSON spec, plus a contact sheet that shows
// every concept at feed size (~320 px wide) and small (~160 px wide) next to its paired title.
// Text is measured with the same renderer that draws it, then wrapped and sized to fill its zone.
// Needs Node 18+ and @resvg/resvg-js 2.6.2 (MPL-2.0) installed in the working folder.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { RESVG_PACKAGE, RESVG_VERSION, W, H, MAX_CONCEPTS, MOBILE_UPLOAD_BYTES, WORD_BUDGET, SUBJECTS, SHAPES, UI_FONT, CJK_FONTS } from "./lib/constants.mjs";
import { resolveBrand, countWords, prepareConcept, pick, conceptWarnings } from "./lib/prepare.mjs";
import { contactSheet } from "./lib/sheet.mjs";
import { validateSpec, onImageTexts, imageMime } from "./lib/spec.mjs";
import { conceptMarkup, wrapSvg } from "./lib/svg.mjs";
import { FontBook } from "./lib/text.mjs";

const HELP = `render-thumbnail.mjs - render YouTube thumbnail drafts (1280x720 PNG) and a contact sheet

Usage:
  node scripts/render-thumbnail.mjs <thumbnails.json> --out <dir> [--deps <dir>] [--font-file <path>]... [--svg] [--no-sheet]

Setup (once, in the folder you run from or the folder given to --deps):
  npm install ${RESVG_PACKAGE}@${RESVG_VERSION}

Writes concept-1.png ... concept-N.png (1280x720) and contact-sheet.png, which shows every
concept at about 320 px and 160 px wide with its paired title, the way viewers meet it.

Spec:
{
  "brand": {                        all optional
    "background": "#111827", "background2": "#1F2937" (gradient end), "text": "#FFFFFF",
    "accent": "#FACC15", "accentText": "#111827" (text drawn on the accent),
    "font": "'Arial Black', Arial, sans-serif", "weight": 900,
    "uppercase": true, "highlight": "box" | "color", "shadow": true
  },
  "channel": "Channel name",        shown under the titles on the contact sheet (optional)
  "duration": "12:48",              optional video length, drawn as the length stamp on the contact
                                    sheet; without it the sheet shows no stamp (none is made up)
  "placeholderLabel": "PLACEHOLDER", tag on empty subject slots (write it in the user's language)
  "concepts": [                     1-${MAX_CONCEPTS} concepts
    { "name": "...", "layout": "text-left", "text": "Up to *four* words", "badge": "2026",
      "subject": { "type": "face", "note": "what goes here", "image": "me.png", "fit": "cover" },
      "shape": "arrow", "target": [0.5, 0.4], "flip": false,
      "colors": { "background": "#hex", ... }, "title": "The title this thumbnail pairs with" }
  ]
}

Layouts and their text fields:
  text-left           text (+ badge); subject on the right (flip: left)
  big-number          number (e.g. "$14" or "3x", max 10 characters) + optional text and badge
  face-words          text, one word per line, beside a large face (flip: face on the right)
  split               left {label, subject} and right {label, subject}: before / after
  screenshot-callout  text (+ badge) beside a tilted screenshot with a circle callout
Subject types: ${SUBJECTS.join(", ")} ("none" gives the text the full width).
Shapes: ${SHAPES.join(", ")}; "target" is [x, y] from 0 to 1 inside the subject slot.
Wrap words in *asterisks* to highlight them with the accent. Use "\\n" to force a line break.
"image" is a local PNG or JPEG file, relative to the spec file; nothing is downloaded.
Emoji cannot be rendered.

Warnings: low contrast (WCAG ratio), more than ${WORD_BUDGET} words on the image, text shrunk
below a size that reads at 160 px wide, text in the duration-stamp corner, on-image text that
repeats the title, a PNG over 2 MB (YouTube's mobile upload limit).

Options:
  --out <dir>          output folder (required)
  --deps <dir>         folder whose node_modules has ${RESVG_PACKAGE} (default: current folder)
  --font-file <path>   load a font file (.ttf/.otf/.ttc), e.g. a brand font; repeatable
  --svg                also write concept-N.svg (vector source for a designer)
  --no-sheet           skip the contact sheet
  --help               show this help`;


function parseArgs(argv) {
  const args = { file: null, out: null, deps: null, fontFiles: [], svg: false, sheet: true, help: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const value = () => {
      if (argv[i + 1] === undefined || argv[i + 1].startsWith("--")) throw new Error(`${arg} needs a value`);
      i += 1;
      return argv[i];
    };
    if (arg === "--help" || arg === "-h") args.help = true;
    else if (arg === "--out") args.out = value();
    else if (arg === "--deps") args.deps = value();
    else if (arg === "--font-file") args.fontFiles.push(resolve(value()));
    else if (arg === "--svg") args.svg = true;
    else if (arg === "--no-sheet") args.sheet = false;
    else if (arg.startsWith("--")) throw new Error(`unknown option ${arg} (see --help)`);
    else if (args.file === null) args.file = arg;
    else throw new Error("only one spec file at a time");
  }
  return args;
}

function loadResvg(depsDir) {
  const bases = [depsDir && resolve(depsDir), process.cwd(), dirname(fileURLToPath(import.meta.url))].filter(Boolean);
  for (const base of bases) {
    try {
      return createRequire(join(base, "noop.js"))(RESVG_PACKAGE);
    } catch {
      // not installed here; try the next folder
    }
  }
  return null;
}


function fail(message, code = 1) {
  console.error(message);
  process.exit(code);
}

function main() {
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (error) {
    fail(`error: ${error.message}`, 2);
  }
  if (args.help || args.file === null) {
    console.log(HELP);
    process.exit(args.help ? 0 : 2);
  }
  if (!args.out) fail("error: --out <dir> is required", 2);
  let spec;
  try {
    spec = JSON.parse(readFileSync(args.file, "utf8"));
  } catch (error) {
    fail(`error: cannot read ${args.file}: ${error.code === "ENOENT" ? "file not found" : error.message}`, 2);
  }
  const specDir = dirname(resolve(args.file));
  const errors = validateSpec(spec, specDir);
  if (errors.length > 0) fail(`The spec has ${errors.length} problem(s):\n${errors.map((e) => `  - ${e}`).join("\n")}`);
  const resvg = loadResvg(args.deps);
  if (!resvg) fail(`error: ${RESVG_PACKAGE} is not installed. Run this once in the folder you render from:\n  npm install ${RESVG_PACKAGE}@${RESVG_VERSION}\nor pass --deps <folder that contains node_modules/${RESVG_PACKAGE}>.`, 2);
  const { Resvg } = resvg;
  const fontOptions = { loadSystemFonts: true, fontFiles: args.fontFiles };
  const fonts = new FontBook(Resvg, fontOptions);
  const brand = resolveBrand(spec.brand);
  const warnings = [];
  if (!fonts.load(brand.font, brand.weight, "").found) warnings.push(`warning: font "${brand.font}" was not found; a fallback is used. Set brand.font to an installed font or pass --font-file.`);

  const images = new Map();
  for (const concept of spec.concepts) {
    for (const subject of [concept.subject, concept.left?.subject, concept.right?.subject]) {
      if (subject?.image && !images.has(subject.image)) {
        const buffer = readFileSync(resolve(specDir, subject.image));
        images.set(subject.image, `data:${imageMime(buffer)};base64,${buffer.toString("base64")}`);
      }
    }
  }
  const uiEntry = (text, weight) => {
    const family = fonts.pick([UI_FONT, brand.font, ...CJK_FONTS], weight, text);
    if (!family) fail(`error: no installed font has every character of "${text.slice(0, 40)}"; pass a font file with --font-file.`);
    return fonts.load(family, weight, text);
  };
  const placeholderText = spec.placeholderLabel ?? "PLACEHOLDER";
  const ctx = {
    images,
    notes: new Map(),
    uiFor: (text, weight = 700) => uiEntry(`${text}…`, weight),
    placeholder: { text: placeholderText, ...pick(uiEntry(placeholderText, 700), ["family", "glyphs"]) },
  };

  let prepared;
  try {
    prepared = spec.concepts.map((concept, index) => prepareConcept(concept, index, brand, fonts, ctx));
  } catch (error) {
    fail(`error: ${error.message}`);
  }
  mkdirSync(args.out, { recursive: true });
  prepared.forEach((item, index) => {
    const svg = wrapSvg(conceptMarkup(item, ctx, `c${index + 1}`), W, H);
    const base = join(args.out, `concept-${index + 1}`);
    if (args.svg) writeFileSync(`${base}.svg`, svg);
    const png = new Resvg(svg, { font: fontOptions, fitTo: { mode: "original" } }).render().asPng();
    writeFileSync(`${base}.png`, png);
    warnings.push(...conceptWarnings(item.where, item).map((w) => `warning: ${w}`));
    if (png.length > MOBILE_UPLOAD_BYTES) warnings.push(`warning: ${item.where}: the PNG is ${(png.length / 1048576).toFixed(1)} MB; YouTube's mobile upload limit is 2 MB (desktop allows more), so upload from a computer or export the final design as JPG`);
    const sizes = item.placedStacks.flat().map((b) => `${b.key} ${b.size}px/${b.lines.length}l`).join(", ");
    const words = onImageTexts(item.concept).reduce((sum, [, text]) => sum + countWords(text), 0);
    console.log(`concept ${index + 1}  ${item.concept.layout.padEnd(18)} ${sizes}  · ${words} word(s) · ${Math.round(png.length / 1024)} KB`);
  });
  if (args.sheet) {
    const sheet = contactSheet(prepared, spec, ctx);
    writeFileSync(join(args.out, "contact-sheet.png"), new Resvg(sheet, { font: fontOptions, fitTo: { mode: "original" } }).render().asPng());
  }
  for (const warning of warnings) console.log(warning);
  console.log(`wrote ${prepared.length} concept(s) at ${W}x${H}${args.sheet ? " and contact-sheet.png" : ""} to ${args.out}`);
}

main();
