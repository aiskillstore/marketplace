// Are the pack's search phrases confirmed, and does the text really use them?

import { normalise } from "./suggestions.mjs";

const OPENING_CHARS = 200;
const ENOUGH_PHRASES = 10;
const LATIN_ONLY = /^[\p{Script=Latin}\p{N}\p{P}\p{S}\s]+$/u;

const words = (text) => normalise(text.replace(/[^\p{L}\p{N}\p{M}]+/gu, " "));

/**
 * In Latin script the phrase must stand in the text as typed. Other scripts attach particles or
 * leave no spaces, so there each word of the phrase must be in the text.
 */
export function uses(text, phrase) {
  const haystack = words(text ?? "");
  const needle = words(phrase);
  if (LATIN_ONLY.test(phrase)) return ` ${haystack} `.includes(` ${needle} `);
  return needle.split(" ").every((word) => haystack.includes(word));
}

const quote = (items) => items.map((item) => `"${item}"`).join(", ");

function confirmFindings(pack, remembered, add) {
  const confirmed = new Set(remembered.filter(({ real }) => real).map(({ phrase }) => phrase));
  const unproven = pack.searchPhrases.filter((phrase) => !confirmed.has(normalise(phrase)));
  if (unproven.length > 0) {
    add(
      "error",
      `not confirmed by YouTube today: ${quote(unproven)}. Run search-phrases.mjs check on them; drop what is not REAL, and move what got no answer to an unchecked-phrases block`,
    );
  } else if (pack.searchPhrases.length > 0) {
    add("ok", `${pack.searchPhrases.length} listed, each confirmed by YouTube within the last day`);
  }
  if (pack.searchPhrases.length < ENOUGH_PHRASES && pack.uncheckedPhrases.length === 0) {
    add("warn", `${pack.searchPhrases.length} confirmed phrases; look for at least ${ENOUGH_PHRASES}, or tell the user the topic has fewer`);
  }
  if (pack.uncheckedPhrases.length > 0) {
    add("info", `${pack.uncheckedPhrases.length} unchecked: the pack must say that they are guesses`);
  }
}

/** Findings on the phrases: `remembered` is what search-phrases.mjs check kept of the last day. */
export function checkPhraseUse(pack, remembered) {
  const found = [];
  const add = (level, message) => found.push({ level, field: "phrases", message });
  confirmFindings(pack, remembered, add);
  const phrases = [...pack.searchPhrases, ...pack.uncheckedPhrases];
  if (phrases.length === 0) return found;

  const opening = [...(pack.description ?? "")].slice(0, OPENING_CHARS).join("");
  const places = [
    ["title", (phrase) => uses(pack.title, phrase)],
    ["other titles", (phrase) => pack.otherTitles.some((title) => uses(title, phrase))],
    ["opening", (phrase) => uses(opening, phrase)],
    ["description", (phrase) => uses(pack.description, phrase)],
    ["tags", (phrase) => (pack.tags ?? []).some((tag) => normalise(tag) === normalise(phrase))],
  ];
  const used = phrases.map((phrase) => ({
    phrase,
    where: places.filter(([, isIn]) => isIn(phrase)).map(([name]) => name),
  }));
  used.filter(({ where }) => where.length > 0).forEach(({ phrase, where }) => add("info", `"${phrase}": ${where.join(", ")}`));
  const idle = used.filter(({ where }) => where.length === 0).map(({ phrase }) => phrase);
  if (idle.length > 0) add("info", `listed but used nowhere: ${quote(idle)}`);
  for (const place of ["title", "opening"]) {
    if (!used.some(({ where }) => where.includes(place))) add("warn", `none of them is in the ${place}, word for word`);
  }
  const listed = new Set(phrases.map(normalise));
  const others = (pack.tags ?? []).filter((tag) => !listed.has(normalise(tag)));
  if (others.length > 0) add("info", `tags outside the list: ${quote(others)}. Keep names and real misspellings, drop guesses`);
  return found;
}
