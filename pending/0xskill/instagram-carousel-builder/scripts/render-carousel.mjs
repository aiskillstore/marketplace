#!/usr/bin/env node
// Turn carousel.html into upload-ready PNG slides, a contact sheet and a list of alt texts, and
// check every slide and the caption. Draws with the Chrome, Edge or Chromium already on the
// machine. No npm packages. Node 18+.

import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { NO_BROWSER, evaluate, findBrowser, loadPage, openPage, screenshot } from "./lib/browser.mjs";
import { mainColour } from "./lib/colour.mjs";
import { decodePng, pngSize } from "./lib/png.mjs";
import { MAX_SLIDES, captionRules, lastSlideRules, repeatedAltText, slideRules } from "./lib/rules.mjs";
import { fontSamples, measureSlide, prepareSlides, showGlyphs } from "./lib/slide-layout.mjs";

const SIZES = ["1080x1350", "1080x1440", "1080x1080"];

const HELP = `render-carousel.mjs - draw and check an Instagram carousel

Usage:
  node scripts/render-carousel.mjs <folder> [--size 1080x1350] [--browser <path>]

The folder holds what you wrote:
  carousel.html   one <section class="slide" data-alt="..."> per slide, stacked, each exactly the
                  slide size; data-cta on the one element of the last slide that asks for something
  caption.txt     the caption, ready to paste

Run it as early as you like, even with one slide and no caption yet: it draws what is there and lists
what is missing. It writes next to them:
  slides/slide-01.png ...   upload these in order
  contact-sheet.png         all slides at about phone size; open it and look
  alt-text.txt              the alt text of every slide, from data-alt

Options:
  --size      ${SIZES.join(" | ")} (default ${SIZES[0]})
  --browser   path to Chrome, Edge, Chromium or Brave, when it is not found by itself

Checked: slide size, slide count (2-${MAX_SLIDES}), text cut off, spilling, overlapping, hidden, too small, too
faint or outside the safe area, shapes and boxes cut off by the edge, alt text (there, and quoting
only what is on the slide), one call to action on the last slide and one in the caption, caption
limits. It also prints the main colour of every slide, to compare with the colours asked for.
Text needs 40 px, or 30 px when it is a label: shorter than half the slide, all lines end to end.
Something that runs off the slide on purpose (a horizon, a cropped wheel) gets data-bleed.
Text that is only a shape (a giant cropped numeral, letters in a background pattern) can be left
out of the text checks with data-decor on its element.

Exit code: 0 all good, 1 problems listed (the pictures are still written), 2 wrong input, 3 no browser.`;

class InputError extends Error {}

function parseArgs(argv) {
  const args = { folder: null, size: SIZES[0], browser: undefined, help: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") args.help = true;
    else if (arg === "--size" || arg === "--browser") {
      if (argv[i + 1] === undefined) throw new InputError(`${arg} needs a value`);
      args[arg.slice(2)] = argv[(i += 1)];
    } else if (arg.startsWith("--")) throw new InputError(`unknown option ${arg} (see --help)`);
    else if (args.folder === null) args.folder = resolve(arg);
    else throw new InputError("one folder at a time");
  }
  if (!SIZES.includes(args.size)) throw new InputError(`--size must be ${SIZES.join(", ")}`);
  return args;
}

/** Which font each font name really became: a missing font is replaced without a word. */
async function replacedFonts(page) {
  const { root } = await page.send("DOM.getDocument");
  const notes = [];
  for (const family of await evaluate(page, fontSamples)) {
    const { nodeId } = await page.send("DOM.querySelector", { nodeId: root.nodeId, selector: `[data-font-sample="${escapeQuotes(family)}"]` });
    const { fonts } = await page.send("CSS.getPlatformFontsForNode", { nodeId });
    const used = [...fonts].sort((a, b) => b.glyphCount - a.glyphCount)[0];
    // The system may name the cut as well: "Avenir Next Demi Bold" is still "Avenir Next".
    if (used && !used.isCustomFont && !used.familyName.toLowerCase().startsWith(family.toLowerCase())) {
      notes.push(`the font "${family}" is not on this machine; "${used.familyName}" was used`);
    }
  }
  return notes;
}

const escapeQuotes = (value) => value.replace(/["\\]/g, "\\$&");

async function drawSlides(page, count, { width, height }, folder) {
  const slides = [];
  const colours = [];
  const problems = [];
  for (let index = 0; index < count; index += 1) {
    const slide = await evaluate(page, measureSlide, index);
    const picture = await screenshot(page);
    await evaluate(page, showGlyphs, false);
    const without = await screenshot(page);
    await evaluate(page, showGlyphs, true);
    writeFileSync(join(folder, `slide-${String(index + 1).padStart(2, "0")}.png`), picture);
    const pictures = { size: pngSize(picture), withText: decodePng(picture), without: decodePng(without) };
    const found = [
      ...slideRules(slide, { width, height, isFirst: index === 0, pictures }),
      ...(index === count - 1 ? lastSlideRules(slide) : []),
    ];
    problems.push(...found.map((problem) => `slide ${index + 1}: ${problem}`));
    slides.push(slide);
    colours.push(mainColour(pictures.without));
  }
  return { slides, colours, problems: [...problems, ...repeatedAltText(slides)] };
}

async function drawContactSheet(page, count, { width, height }, folder) {
  const columns = count <= 4 ? count : Math.min(5, Math.ceil(count / 2));
  const thumb = { width: 432, height: Math.round((432 * height) / width) };
  const gap = 28;
  const sheet = {
    width: columns * (thumb.width + gap) + gap,
    height: Math.ceil(count / columns) * (thumb.height + gap) + gap,
  };
  const images = Array.from({ length: count }, (_, i) => `<img src="slides/slide-${String(i + 1).padStart(2, "0")}.png">`).join("");
  const source = join(folder, ".contact-sheet.html");
  writeFileSync(
    source,
    `<!doctype html><style>body{margin:0;padding:${gap}px;box-sizing:border-box;background:#d9dade;display:grid;grid-template-columns:repeat(${columns},${thumb.width}px);gap:${gap}px}img{display:block;width:${thumb.width}px;height:${thumb.height}px}</style>${images}`,
  );
  try {
    await loadPage(page, pathToFileURL(source).href, sheet);
    writeFileSync(join(folder, "contact-sheet.png"), await screenshot(page));
  } finally {
    rmSync(source);
  }
}

async function render({ folder, size, browser }) {
  const source = join(folder, "carousel.html");
  if (!existsSync(source)) throw new InputError(`${source} is missing (see --help)`);
  const captionFile = join(folder, "caption.txt");
  const caption = existsSync(captionFile) ? readFileSync(captionFile, "utf8") : null;
  const captionProblems = caption === null ? ["is missing: write caption.txt"] : captionRules(caption);
  if (browser && !existsSync(browser)) throw new InputError(`there is no program at ${browser}`);
  const executable = findBrowser(browser);
  if (!executable) {
    console.error(NO_BROWSER);
    return 3;
  }
  const [width, height] = size.split("x").map(Number);
  const page = await openPage(executable);
  try {
    const pageErrors = [];
    page.on("Runtime.exceptionThrown", ({ exceptionDetails }) => pageErrors.push(`script error in carousel.html: ${exceptionDetails.exception?.description ?? exceptionDetails.text}`));
    page.on("Network.loadingFailed", ({ errorText, type }) => {
      if (type !== "Image") pageErrors.push(`a ${type.toLowerCase()} file did not load (${errorText})`); // pictures are named per slide
    });
    await loadPage(page, pathToFileURL(source).href, { width, height });
    const count = await evaluate(page, prepareSlides);
    if (count === 0) throw new InputError('carousel.html has no element with class "slide" (see --help)');

    const slidesFolder = join(folder, "slides");
    mkdirSync(slidesFolder, { recursive: true });
    for (const old of readdirSync(slidesFolder).filter((name) => /^slide-\d\d\.png$/.test(name))) rmSync(join(slidesFolder, old));
    const { slides, colours, problems } = await drawSlides(page, count, { width, height }, slidesFolder);
    const notes = [
      ...(await replacedFonts(page)),
      ...(caption !== null && !/(?<![\p{L}\p{N}_.])@[\p{L}\p{N}_.]+/u.test(caption) ? ["the caption names no @account; add it if you know it"] : []),
    ];
    writeFileSync(join(folder, "alt-text.txt"), `${slides.map((slide, i) => `Slide ${i + 1}\n${slide.alt}`).join("\n\n")}\n`);
    await drawContactSheet(page, count, { width, height }, folder);

    const wrongCount = count < 2 || count > MAX_SLIDES ? [`${count} slide(s): a carousel has 2 to ${MAX_SLIDES}`] : [];
    const all = [...pageErrors, ...wrongCount, ...problems, ...captionProblems.map((problem) => `the caption ${problem}`)];
    console.log(`${count} slides at ${size} in ${slidesFolder}`);
    console.log(`main colour per slide: ${colours.map((colour, i) => `${i + 1} ${colour}`).join(", ")}`);
    for (const note of notes) console.log(`note: ${note}`);
    if (all.length > 0) {
      console.log(`\n${all.length} problem(s) to fix in carousel.html or caption.txt:`);
      for (const problem of all) console.log(`  - ${problem}`);
    } else {
      console.log("all checks passed");
    }
    console.log(`\nNow open ${join(folder, "contact-sheet.png")} and look at it: the checks cannot see whether a slide is any good.`);
    return all.length > 0 ? 1 : 0;
  } finally {
    await page.close();
  }
}

try {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || args.folder === null) {
    console.log(HELP);
    process.exitCode = args.help ? 0 : 2;
  } else {
    process.exitCode = await render(args);
  }
} catch (error) {
  console.error(`error: ${error.message}`);
  process.exitCode = 2;
}
