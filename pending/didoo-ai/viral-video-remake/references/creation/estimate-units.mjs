#!/usr/bin/env node
// Count a wording's pronunciation units for a language the local estimator cannot count, and give its
// estimated seconds.
//
//   node references/creation/estimate-units.mjs --language ko --text "…" [--rate <units per second>]
//   node references/creation/estimate-units.mjs --language tr <wording file> [--rate <units per second>]
//   node references/creation/estimate-units.mjs --language uk <wording file> [--rate <units per second>]
//
// The local estimator admits only `en`, `zh`, `ja`, `es` and `auto`. Korean, Turkish and Ukrainian
// are outside that set, and its English counter strips the letters that carry their syllables — the
// Hangul blocks, the Turkish vowels ı ö ü, and Cyrillic. So this counts those units and divides by
// the rate the plan's language table states. The wording is normalized to NFKC first, matching the
// local estimator, so compatibility forms such as full-width Latin count like their canonical forms:
//
//   ko  one unit per precomposed Hangul syllable block, so a decomposed block counts once rather
//       than as its conjoining jamo.
//   tr  one unit per Turkish vowel (a e ı i o ö u ü, and the circumflexed â î û that loanwords
//       keep). Turkish is syllabic: a word has one syllable per vowel, and adjacent vowels are
//       separate syllables.
//   uk  one unit per Ukrainian vowel (а е є и і ї о у ю я). Ukrainian is syllabic the same way;
//       the apostrophe and й are not syllables of their own.
//
// The wording to count is the spoken wording: hand this the plan's speech after removing its
// anchors rather than the raw marker text.
import { readFileSync } from 'node:fs';
import { LANGUAGES } from './languages.mjs';

const COUNTABLE = new Set(['ko', 'tr', 'uk']);
const USAGE = 'usage: node references/creation/estimate-units.mjs --language ko|tr|uk --text "…" [--rate <units per second>]';

const args = process.argv.slice(2);
const languageIndex = args.indexOf('--language');
const language = languageIndex === -1 ? undefined : args[languageIndex + 1];
const textIndex = args.indexOf('--text');
const file = args.find((value, index) => !value.startsWith('--')
  && args[index - 1] !== '--rate'
  && args[index - 1] !== '--text'
  && args[index - 1] !== '--language');
const rateIndex = args.indexOf('--rate');
const defaultRate = COUNTABLE.has(language) ? LANGUAGES[language].rates.normal : undefined;
const rate = rateIndex === -1 ? defaultRate : Number(args[rateIndex + 1]);

if (!COUNTABLE.has(language)) {
  console.error(USAGE);
  process.exit(2);
}
if (textIndex === -1 && file === undefined) {
  console.error('--text or a wording file is required');
  process.exit(2);
}
if (!Number.isFinite(rate) || rate <= 0) {
  console.error('--rate needs a positive number of units per second');
  process.exit(2);
}

let wording;
if (textIndex === -1) {
  try {
    wording = readFileSync(file, 'utf8');
  } catch (e) {
    console.error(`cannot read ${file}: ${e.message}`);
    process.exit(2);
  }
} else {
  wording = args[textIndex + 1];
  if (typeof wording !== 'string') {
    console.error('--text needs the wording');
    process.exit(2);
  }
}

const text = wording.normalize('NFKC');
const units = language === 'ko'
  ? [...text].filter((character) => /[\uac00-\ud7a3]/.test(character)).length
  : language === 'uk'
    ? [...text].filter((character) => /[аеєиіїоуюя]/u.test(character.toLowerCase())).length
    : [...text].filter((character) => /[aeıioöuüâîûAEIİOÖUÜÂÎÛ]/u.test(character)).length;
if (units === 0) {
  console.error(language === 'ko' ? 'the wording contains no Hangul syllables'
    : language === 'uk' ? 'the wording contains no Ukrainian vowels' : 'the wording contains no Turkish vowels');
  process.exit(1);
}
console.log(`${units} units, ${rate} units/s, ${(units / rate).toFixed(2)}s`);
