// The rules a carousel has to meet. Each function returns a list of plain sentences, one per problem.

import { asksIn, captionProblems } from "./caption.mjs";
import { textContrast } from "./contrast.mjs";

export const MAX_SLIDES = 20;
const MAX_ALT = 1000;
const SAFE_MARGIN = 48;
const GRID_RATIO = 3 / 4; // the profile grid shows the cover cropped to 3:4
// A phone shows the 1080 px slide about 390 points wide: 40 px is read at 14 points, 30 px at 11.
const MIN_SENTENCE = 40;
const MIN_LABEL = 30;
const SENTENCE_RUN = 540; // px from the first letter to the last, on all lines: about six words
const LARGE_TEXT = 60; // px, or 48 px when bold

const PLACEHOLDER = /\[(?:check|confirm|tbd|todo|insert|your|add|name|price|date|link)\b[^\]]*\]|lorem ipsum/i;

const quote = (text) => `"${text.length > 48 ? `${text.slice(0, 45)}...` : text}"`;

const squash = (text) => text.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
const numbersIn = (text) => (text.match(/\d+(?:[.,:]\d+)*/g) ?? []).map((number) => number.replace(/,/g, ""));

/** Alt text written before the last change to a slide still quotes the old words. */
function altTextRules({ alt, copy, texts, hasPictures }) {
  if (!alt) return ['has no alt text: add data-alt="..." to its .slide element'];
  const problems = [];
  if (alt.length > MAX_ALT) problems.push(`has ${alt.length} characters of alt text, the limit is ${MAX_ALT}`);
  if (/^(?:image|picture|photo|graphic) of\b/i.test(alt)) problems.push('has alt text that starts with "Image of": screen readers already say that');
  if (hasPictures) return problems; // words inside a photo cannot be read here
  const shown = `${copy} ${texts.map((item) => item.text).join(" ")}`;
  const numbers = new Set(numbersIn(shown));
  const quotes = [...alt.matchAll(/[“"「『]([^“”"「」『』]{2,})[”"」』]/g)].map((match) => match[1]);
  for (const words of quotes.filter((words) => !squash(shown).includes(squash(words)))) problems.push(`has alt text that quotes ${quote(words)}, which is not on the slide`);
  const foreign = [...new Set(numbersIn(alt).filter((number) => !numbers.has(number)))];
  if (foreign.length > 0) problems.push(`has alt text with a number that is not on the slide: ${foreign.join(", ")} (write a count of things as a word)`);
  return problems;
}

export function slideRules(slide, { width, height, isFirst, pictures }) {
  const problems = [];
  if (Math.abs(slide.width - width) > 0.5 || Math.abs(slide.height - height) > 0.5) {
    problems.push(`is ${Math.round(slide.width)}x${Math.round(slide.height)}, must be ${width}x${height}: give .slide that exact width and height, box-sizing: border-box and overflow: hidden`);
    return problems;
  }
  if (!slide.inView) problems.push("cannot be brought into view: stack the .slide sections one below the other");
  if (pictures.size.width !== width || pictures.size.height !== height) {
    problems.push(`came out as a ${pictures.size.width}x${pictures.size.height} picture, must be ${width}x${height}`);
  }
  problems.push(...altTextRules(slide));
  for (const part of slide.cutParts) problems.push(`the slide cuts off ${part}: keep it inside, or mark it data-bleed if it runs off on purpose`);
  for (const source of slide.brokenImages) problems.push(`has a picture that did not load: ${source}`);
  if (PLACEHOLDER.test(slide.copy)) problems.push(`still shows a placeholder: ${slide.copy.match(PLACEHOLDER)[0]}`);

  const side = Math.max(SAFE_MARGIN, isFirst ? Math.round((width - height * GRID_RATIO) / 2) + 24 : 0);
  for (const text of slide.texts.filter((item) => !item.decor)) {
    const name = quote(text.text);
    if (text.cutBy === "slide") problems.push(`text cut off by the edge of the slide: ${name}`);
    else if (text.cutBy) problems.push(`text cut off by its box: ${name}`);
    else if (text.spills) problems.push(`text runs out of its box: ${name}`);
    else if (text.lines.some((line) => line.left < side - 1 || line.right > width - side + 1 || line.top < SAFE_MARGIN - 1 || line.bottom > height - SAFE_MARGIN + 1)) {
      problems.push(`text outside the safe area (${side} px at the sides, ${SAFE_MARGIN} px top and bottom${side > SAFE_MARGIN ? "; the profile grid crops the cover to 3:4" : ""}): ${name}`);
    }
    const [minimum, kind] = text.run >= SENTENCE_RUN ? [MIN_SENTENCE, "a sentence"] : [MIN_LABEL, "a label"];
    if (text.size < minimum - 0.5) problems.push(`text too small for a phone (${Math.round(text.size)} px, minimum ${minimum} for ${kind}): ${name}`);
    const needed = text.size >= LARGE_TEXT || (text.size >= 48 && text.weight >= 700) ? 3 : 4.5;
    const contrast = textContrast(pictures.withText, pictures.without, text.lines);
    if (contrast === null) problems.push(`text cannot be seen (covered, or the same colour as what is behind it): ${name}`);
    else if (contrast < needed) problems.push(`low contrast ${contrast.toFixed(1)}:1, needs ${needed}:1: ${name}`);
  }
  for (const [a, b] of slide.overlaps) problems.push(`two texts overlap: ${quote(a)} and ${quote(b)}`);
  return problems;
}

export function lastSlideRules(slide) {
  const problems = [];
  if (slide.asks.length === 0) problems.push("has no call to action: put data-cta on the element that asks for one thing");
  if (slide.asks.length > 1) problems.push(`marks ${slide.asks.length} calls to action (${slide.asks.map(quote).join(", ")}): keep one`);
  const kinds = asksIn(slide.copy);
  if (kinds.length > 1) problems.push(`asks for ${kinds.length} things (${kinds.join(", ")}): keep one`);
  return problems;
}

export function repeatedAltText(slides) {
  const seen = new Map();
  return slides.flatMap((slide, index) => {
    const first = seen.get(slide.alt);
    if (slide.alt && first === undefined) seen.set(slide.alt, index);
    return slide.alt && first !== undefined ? [`slides ${first + 1} and ${index + 1} have the same alt text`] : [];
  });
}

export function captionRules(caption) {
  const placeholder = caption.match(PLACEHOLDER);
  return [...captionProblems(caption), ...(placeholder ? [`still has a placeholder: ${placeholder[0]}`] : [])];
}
