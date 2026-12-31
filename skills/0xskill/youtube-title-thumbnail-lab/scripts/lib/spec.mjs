// Validates a thumbnails.json spec and lists the text that ends up on each thumbnail.

import { readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { MAX_CONCEPTS, TITLE_MAX, IMAGE_MAX_BYTES, LAYOUTS, SUBJECTS, SHAPES, COLOR_KEYS, EMOJI, HEX } from "./constants.mjs";


export const isText = (value) => typeof value === "string" && value.trim() !== "";

export function textProblems(where, text) {
  const problems = [];
  const emoji = text.match(EMOJI);
  if (emoji) problems.push(`${where}: emoji "${emoji[0]}" cannot be rendered; remove it`);
  if ((text.match(/\*/g) ?? []).length % 2 === 1) problems.push(`${where}: unbalanced *highlight* markers in "${text.slice(0, 40)}"`);
  return problems;
}

export function colorProblems(where, colors) {
  if (colors === undefined) return [];
  if (typeof colors !== "object" || colors === null) return [`${where} must be an object of hex colors`];
  return Object.entries(colors).flatMap(([key, value]) => {
    if (!COLOR_KEYS.includes(key)) return [`${where}.${key} is not a known field (colors are ${COLOR_KEYS.join(", ")})`];
    return HEX.test(value) ? [] : [`${where}.${key} must be a hex color like #1A2B3C (got ${JSON.stringify(value)})`];
  });
}

export function subjectProblems(where, subject, specDir) {
  if (subject === undefined) return [];
  if (typeof subject !== "object" || subject === null) return [`${where} must be an object`];
  const problems = [];
  if (subject.type !== undefined && !SUBJECTS.includes(subject.type)) problems.push(`${where}.type must be one of ${SUBJECTS.join(", ")}`);
  if (subject.note !== undefined && (typeof subject.note !== "string" || [...subject.note].length > 140)) problems.push(`${where}.note must be text of at most 140 characters`);
  if (subject.fit !== undefined && !["cover", "contain"].includes(subject.fit)) problems.push(`${where}.fit must be "cover" or "contain"`);
  if (subject.image !== undefined) {
    const path = resolve(specDir, String(subject.image));
    try {
      const size = statSync(path).size;
      if (size > IMAGE_MAX_BYTES) problems.push(`${where}.image ${subject.image} is ${(size / 1048576).toFixed(1)} MB; use a copy under 20 MB`);
      else if (!imageMime(readFileSync(path))) problems.push(`${where}.image ${subject.image} is not a PNG or JPEG file`);
    } catch {
      problems.push(`${where}.image: file not found: ${path}`);
    }
  }
  return problems;
}

export function conceptProblems(concept, index, specDir) {
  const where = `concept ${index + 1}`;
  if (typeof concept !== "object" || concept === null) return [`${where} must be an object`];
  if (!LAYOUTS.includes(concept.layout)) return [`${where}: layout must be one of ${LAYOUTS.join(", ")} (got ${JSON.stringify(concept.layout)})`];
  const problems = [...colorProblems(`${where}.colors`, concept.colors)];
  const needsText = ["text-left", "face-words", "screenshot-callout"].includes(concept.layout);
  if (needsText && !isText(concept.text)) problems.push(`${where} (${concept.layout}): "text" is required`);
  if (concept.layout === "big-number") {
    if (!isText(concept.number)) problems.push(`${where} (big-number): "number" is required`);
    else if ([...concept.number].length > 10) problems.push(`${where}: "number" has ${[...concept.number].length} characters; keep it to 10 or fewer (put the rest in "text")`);
  }
  if (concept.layout === "split") {
    for (const side of ["left", "right"]) {
      if (!isText(concept[side]?.label)) problems.push(`${where} (split): "${side}.label" is required`);
      problems.push(...subjectProblems(`${where}.${side}.subject`, concept[side]?.subject, specDir));
    }
    for (const key of ["text", "badge", "subject", "shape", "target", "flip"]) if (concept[key] !== undefined) problems.push(`${where} (split): "${key}" is not used; split takes left {label, subject} and right {label, subject} and draws its own divider and arrow`);
  } else {
    problems.push(...subjectProblems(`${where}.subject`, concept.subject, specDir));
  }
  if (concept.badge !== undefined && (!isText(concept.badge) || [...concept.badge].length > 24)) problems.push(`${where}: "badge" must be text of at most 24 characters`);
  if (concept.shape !== undefined && !SHAPES.includes(concept.shape)) problems.push(`${where}: shape must be one of ${SHAPES.join(", ")}`);
  if (concept.target !== undefined && !(Array.isArray(concept.target) && concept.target.length === 2 && concept.target.every((n) => typeof n === "number" && n >= 0 && n <= 1))) problems.push(`${where}: target must be [x, y] with numbers from 0 to 1`);
  if (concept.flip !== undefined && typeof concept.flip !== "boolean") problems.push(`${where}: flip must be true or false`);
  if (concept.title !== undefined) {
    if (!isText(concept.title)) problems.push(`${where}: "title" must be text`);
    else {
      const length = [...concept.title].length;
      if (length > TITLE_MAX) problems.push(`${where}: the paired title has ${length} characters; YouTube allows at most ${TITLE_MAX}`);
      if (/[<>]/.test(concept.title)) problems.push(`${where}: the paired title contains < or >, which YouTube does not accept in titles`);
    }
  }
  if (concept.layout !== "split" && (concept.subject?.type ?? "x") === "none" && (concept.shape ?? "none") !== "none") problems.push(`${where}: shape "${concept.shape}" needs a subject to point at`);
  for (const [key, text] of onImageTexts(concept)) problems.push(...textProblems(`${where}.${key}`, text));
  return problems;
}

export function validateSpec(spec, specDir) {
  if (typeof spec !== "object" || spec === null || Array.isArray(spec)) return ["the spec must be a JSON object"];
  const problems = [];
  const brand = spec.brand ?? {};
  if (typeof brand !== "object" || brand === null) problems.push('"brand" must be an object');
  else {
    const { font, weight, uppercase, highlight, shadow, ...colors } = brand;
    problems.push(...colorProblems("brand", colors));
    if (font !== undefined && !isText(font)) problems.push("brand.font must be a font family name");
    if (weight !== undefined && !(Number.isInteger(weight) && weight >= 100 && weight <= 900)) problems.push("brand.weight must be a whole number from 100 to 900");
    if (uppercase !== undefined && typeof uppercase !== "boolean") problems.push("brand.uppercase must be true or false");
    if (shadow !== undefined && typeof shadow !== "boolean") problems.push("brand.shadow must be true or false");
    if (highlight !== undefined && !["box", "color"].includes(highlight)) problems.push('brand.highlight must be "box" or "color"');
  }
  if (spec.duration !== undefined && !/^\d{1,2}(:\d{2}){1,2}$/.test(String(spec.duration))) problems.push('"duration" must look like "12:48" or "1:02:03"');
  if (spec.channel !== undefined && !(typeof spec.channel === "string" && [...spec.channel].length <= 60)) problems.push('"channel" must be text of at most 60 characters');
  if (spec.placeholderLabel !== undefined && !(isText(spec.placeholderLabel) && [...spec.placeholderLabel].length <= 24)) problems.push('"placeholderLabel" must be text of at most 24 characters');
  for (const key of ["channel", "placeholderLabel"]) if (typeof spec[key] === "string") problems.push(...textProblems(key, spec[key]));
  if (!Array.isArray(spec.concepts) || spec.concepts.length === 0) return [...problems, '"concepts" must be a non-empty list'];
  if (spec.concepts.length > MAX_CONCEPTS) problems.push(`${spec.concepts.length} concepts; YouTube's A/B test compares at most ${MAX_CONCEPTS} thumbnails`);
  spec.concepts.forEach((concept, index) => problems.push(...conceptProblems(concept, index, specDir)));
  return problems;
}

/** Every text that ends up on the thumbnail itself, as [key, text] pairs. */
export function onImageTexts(concept) {
  const pairs = [["badge", concept.badge], ["number", concept.number], ["text", concept.text], ["left.label", concept.left?.label], ["right.label", concept.right?.label]];
  return pairs.filter(([, text]) => typeof text === "string");
}

export function imageMime(buffer) {
  if (buffer.length > 8 && buffer.readUInt32BE(0) === 0x89504e47) return "image/png";
  if (buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "image/jpeg";
  return null;
}
