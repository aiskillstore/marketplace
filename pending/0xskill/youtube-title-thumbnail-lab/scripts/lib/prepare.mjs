// Turns a validated concept into placed text and shapes, and collects its warnings.

import { mix, contrastWarnings } from "./color.mjs";
import { W, H, WORD_BUDGET, STAMP_ZONE, CJK_FONTS, COLOR_KEYS, CJK, DEFAULT_BRAND } from "./constants.mjs";
import { layoutConcept } from "./layouts.mjs";
import { isText, onImageTexts } from "./spec.mjs";
import { shapeMarkup } from "./svg.mjs";
import { fitStack, placeStack } from "./text.mjs";


export function resolveBrand(raw = {}) {
  return { ...DEFAULT_BRAND, ...raw };
}

export function resolveColors(brand, concept) {
  const colors = { ...pick(brand, COLOR_KEYS), ...concept.colors };
  return { ...colors, beforeBackground: colors.beforeBackground ?? mix(colors.background, "#6B7280", 0.6) };
}

export function pick(object, keys) {
  return Object.fromEntries(keys.filter((key) => object[key] !== undefined).map((key) => [key, object[key]]));
}

export function countWords(text) {
  let cjk = 0;
  const latin = text.replace(/\*/g, " ").replace(new RegExp(CJK.source, "gu"), () => {
    cjk += 1;
    return " ";
  });
  return latin.split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).length + Math.ceil(cjk / 2);
}

export const normalizeWords = (text) => (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter((w) => w.length > 1 || /\p{N}/u.test(w));

export function repeatsTitle(onImage, title) {
  if (CJK.test(onImage)) {
    const compact = onImage.replace(/[\s*]/g, "");
    return compact.length >= 2 && title.replace(/\s/g, "").includes(compact);
  }
  const words = normalizeWords(onImage);
  const titleWords = new Set(normalizeWords(title));
  return words.length >= 2 && words.filter((w) => titleWords.has(w)).length / words.length >= 0.75;
}

export function overlaps(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function conceptWarnings(where, prepared) {
  const { concept, placedStacks, colors, brand } = prepared;
  const warnings = [...contrastWarnings(where, concept, colors, brand)];
  const texts = onImageTexts(concept).map(([, text]) => text);
  const words = texts.reduce((sum, text) => sum + countWords(text), 0);
  if (words > WORD_BUDGET) warnings.push(`${where}: ${words} words on the image; keep it to ${WORD_BUDGET} or fewer so it reads at a glance`);
  if (concept.title && repeatsTitle(texts.join(" "), concept.title)) warnings.push(`${where}: the on-image text repeats the paired title; let the image say something the title does not`);
  for (const block of placedStacks.flat()) {
    const capAt160 = ((block.glyphs.get("H")?.top ?? 0.72) * block.size) / 8;
    if (block.readable && block.size < block.readable) warnings.push(`${where}: ${block.key} was shrunk to ${block.size} px to fit (capital letters about ${Math.round(capAt160)} px tall at 160 px wide); cut words or shorten them`);
    if (overlaps(block.box, STAMP_ZONE)) warnings.push(`${where}: ${block.key} reaches the bottom-right corner where YouTube shows the video length`);
    if (block.box.x < 16 || block.box.x + block.box.w > W - 16 || block.box.y < 12 || block.box.y + block.box.h > H - 12) warnings.push(`${where}: ${block.key} runs to the edge of the image`);
  }
  return [...warnings, ...prepared.shapes.problems.map((p) => `${where}: ${p}`)];
}

export function prepareNotes(layout, ctx) {
  for (const slot of layout.slots) {
    const note = slot.subject.note;
    if (slot.subject.image || !isText(note)) continue;
    const { x, y, w, h } = slot.rect;
    const zone = { x: x + 44, y: y + h * 0.58, w: w - 88, h: h * 0.42 - (slot.bleed ? 40 : 26) };
    const entry = ctx.uiFor(note);
    const fitted = fitStack({ key: "note", zone, align: "center", valign: "bottom", gap: 0, blocks: [{ key: "note", kind: "text", text: note, family: entry.family, weight: 700, highlight: "none", color: "text", lineHeight: 1.18, maxLines: 4, max: 28, min: 18 }] }, () => entry);
    if (!fitted) throw new Error(`the subject note "${note.slice(0, 40)}..." does not fit its slot; shorten it`);
    const [block] = placeStack(fitted);
    ctx.notes.set(slot, { ...block, glyphs: entry.glyphs, family: entry.family });
  }
}

export function prepareConcept(concept, index, brand, fonts, ctx) {
  const where = `concept ${index + 1}`;
  const colors = resolveColors(brand, concept);
  const layout = layoutConcept(concept, brand);
  const shapeKind = concept.shape ?? layout.shape;
  const entryFor = (block) => fonts.load(block.family, block.weight, block.text);
  for (const stack of layout.stacks) {
    for (const block of stack.blocks) {
      const missing = fonts.missing(block.family, block.weight, block.text);
      if (missing.length > 0) throw new Error(fontError(fonts, block, missing));
    }
  }
  const placedStacks = layout.stacks.map((stack) => {
    const fitted = fitStack(stack, entryFor);
    if (!fitted) {
      const words = stack.blocks.reduce((sum, b) => sum + countWords(b.text), 0);
      throw new Error(`${where} (${concept.layout}): the ${stack.key === "main" ? "text" : `${stack.key} label`} does not fit even at the smallest size (${words} words). Cut it to ${WORD_BUDGET} short words or fewer, or break up a very long word.`);
    }
    return placeStack(fitted).map((block) => ({ ...block, glyphs: entryFor(block).glyphs }));
  });
  prepareNotes(layout, ctx);
  const prepared = { concept: { ...concept, shapeKind }, colors, brand, layout, placedStacks };
  return { ...prepared, shapes: shapeMarkup(prepared.concept, layout, placedStacks, colors), where };
}

export function fontError(fonts, block, missing) {
  const text = block.text;
  const options = CJK_FONTS.filter((family) => fonts.missing(family, block.weight, text).length === 0 && fonts.load(family, block.weight, "").found);
  const hint = options.length > 0 ? `Installed fonts that have them: ${options.slice(0, 4).map((f) => `"${f}"`).join(", ")}. Set brand.font to one of these.` : "Set brand.font to an installed font that has them (for Chinese, Japanese or Korean, a CJK font such as \"Noto Sans CJK SC\"), or pass the font file with --font-file.";
  return `the font "${block.family}" (weight ${block.weight}) has no glyph for: ${missing.map((c) => JSON.stringify(c)).join(" ")}\nA line with a missing glyph would be drawn in a fallback font. ${hint}`;
}
