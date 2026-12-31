#!/usr/bin/env node
// Estimate how many seconds a wording needs at a chosen language and pace.
//
//   node references/creation/estimate.mjs --text "<wording>" --language en|zh|ja|es|auto --pace normal --rounding ceil
//   node references/creation/estimate.mjs --text <file|wording> --language en --rate <units per second> --json
//
// Stage 1 has no Source, so it measures each passage's wording. The unit counters live here; pacing
// rates come from languages.mjs, the same table plan-values.md states. Both require only this
// skill's JS runtime.
//
// The local estimator counts syllables for en/es, characters plus embedded Latin syllables for
// zh/ja, and can be told a direct rate. Korean, Turkish and Ukrainian are counted by
// estimate-units.mjs, which is why --language here accepts only auto|en|zh|ja|es.

import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LANGUAGES } from './languages.mjs';
import { dictionary as cmuPronouncingDictionary } from './cmu-pronouncing-dictionary.mjs';

const HERE = fileURLToPath(import.meta.url);
const ESTIMATOR_VERSION = 'local-speech-estimate@2';
const USAGE = `usage: node references/creation/estimate.mjs --text <text|file> [--language auto|en|zh|ja|es]
       [--pace slow|normal|fast | --rate <units/s>] [--rounding none|round|ceil] [--padding <s>] [--json]
       node references/creation/estimate.mjs --version`;

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

// Authored wording can carry full-width or compatibility forms. Count their NFKC form so direct
// calls and the plan-timing gate agree; the reported characters stay the submitted text's length.
const normalizeSpeechText = (text) => String(text ?? '').normalize('NFKC');

function words(text) {
  return text.match(/[\p{L}\p{N}]+(?:['’\-‐‑–][\p{L}\p{N}]+)*/gu) ?? [];
}

function looksSpanish(text) {
  if (/[ñáéíóúü¿¡]/iu.test(text)) return true;
  const tokens = words(text).map((word) => word.toLowerCase());
  if (tokens.length === 0) return false;
  const hits = tokens.filter((word) => /^(?:que|de|la|el|los|las|un|una|para|por|con|sin|pero|porque|como|más|muy|este|esta|eso|soy|eres|es|son|estoy|está|tengo|quiero|puedo|ahora|cuando|todo|nada|aquí|así)$/u.test(word)).length;
  return hits >= Math.max(2, Math.ceil(tokens.length * 0.18));
}

function detectSpeechEstimateLanguage(text) {
  text = normalizeSpeechText(text);
  const han = (text.match(/\p{Script=Han}/gu) ?? []).length;
  const kana = (text.match(/[\u3040-\u30ff]/gu) ?? []).length;
  const ascii = (text.match(/[A-Za-z]/gu) ?? []).length;
  if (kana > Math.max(han, ascii / 4)) return 'ja';
  if (han > ascii / 4) return 'zh';
  if (looksSpanish(text)) return 'es';
  return 'en';
}

function normalizedEnglishWord(word) {
  return word
    .toLowerCase()
    .replace(/’/gu, "'")
    .replace(/[‐‑–]/gu, '-')
    .replace(/[^a-z'-]/gu, '');
}

function dictionarySyllables(word) {
  const pronunciation = cmuPronouncingDictionary[word];
  if (pronunciation === undefined) return undefined;
  const syllables = pronunciation.split(' ').filter((phoneme) => /\d$/u.test(phoneme)).length;
  return syllables > 0 ? syllables : undefined;
}

function heuristicEnglishSyllables(word) {
  const normalized = word.replace(/[^a-z]/gu, '');
  if (!normalized) return 0;
  if (normalized.length <= 3) return 1;
  const stripped = normalized
    .replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/u, '')
    .replace(/^y/u, '');
  return Math.max(1, stripped.match(/[aeiouy]{1,2}/gu)?.length ?? 1);
}

function englishSyllables(word) {
  const normalized = normalizedEnglishWord(word);
  if (!normalized) return 0;
  const direct = dictionarySyllables(normalized);
  if (direct !== undefined) return direct;
  if (normalized.includes('-')) {
    return normalized
      .split('-')
      .filter(Boolean)
      .reduce((sum, part) => sum + (dictionarySyllables(part) ?? heuristicEnglishSyllables(part)), 0);
  }
  return heuristicEnglishSyllables(normalized);
}

function spanishVowelNuclei(run) {
  let nuclei = 0;
  let pending = '';
  const flush = () => {
    if (!pending) return;
    nuclei += Math.max(1, pending.match(/[aeoáéó]/gu)?.length ?? 0);
    pending = '';
  };
  for (const character of run) {
    if (character === 'í' || character === 'ú') {
      flush();
      nuclei += 1;
    } else {
      pending += character;
    }
  }
  flush();
  return nuclei;
}

function spanishSyllables(word) {
  let normalized = word.toLowerCase().normalize('NFC').replace(/[^a-záéíóúüñ]/gu, '');
  if (!normalized) return 0;
  if (normalized === 'y') normalized = 'i';
  else normalized = normalized.replace(/y$/u, 'i');
  const runs = normalized.match(/[aeiouáéíóúü]+/gu) ?? [];
  return Math.max(1, runs.reduce((sum, run) => sum + spanishVowelNuclei(run), 0));
}

export function countSpeechEstimateUnits(text, language) {
  text = normalizeSpeechText(text);
  if (language === 'zh' || language === 'ja') {
    const characters = /[\p{Script=Han}\u3040-\u30ff]/gu;
    const cjk = (text.match(characters) ?? []).length;
    const latin = words(text.replace(characters, ' '))
      .filter((word) => /[A-Za-z]/u.test(word));
    return cjk + latin.reduce((sum, word) => sum + englishSyllables(word), 0);
  }
  if (language === 'es') return words(text).reduce((sum, word) => sum + spanishSyllables(word), 0);
  return words(text).reduce((sum, word) => sum + englishSyllables(word), 0);
}

function parse(argv) {
  const allowed = new Set(['--text', '--language', '--pace', '--rate', '--rounding', '--padding']);
  const options = new Map();
  let json = false;
  for (let index = 0; index < argv.length; index++) {
    const item = argv[index];
    if (item === '--json') {
      json = true;
      continue;
    }
    if (!allowed.has(item)) throw new Error(`unknown option ${item}`);
    if (options.has(item)) throw new Error(`${item} cannot be repeated`);
    const value = argv[++index];
    if (value === undefined || value.startsWith('--')) throw new Error(`${item} requires a value`);
    options.set(item, value);
  }
  return { options, json };
}

function readText(options) {
  const raw = options.get('--text');
  if (raw === undefined) throw new Error('--text is required');
  const path = resolve(process.cwd(), raw);
  let text = raw;
  try {
    if (statSync(path).isFile()) text = readFileSync(path, 'utf8');
  } catch {
    // The argument is inline wording unless it names an existing file.
  }
  const trimmed = text.trim();
  assert(trimmed.length > 0, '--text is empty');
  return trimmed;
}

function resolveRate(policy, language) {
  assert(policy.rate !== undefined || policy.pace !== undefined, 'a pace or rate is required');
  assert(policy.pace === undefined || policy.rate === undefined, '--pace and --rate cannot be combined');
  if (policy.rate !== undefined) {
    assert(Number.isFinite(policy.rate) && policy.rate > 0, '--rate must be a positive number');
    return policy.rate;
  }
  assert(['slow', 'normal', 'fast'].includes(policy.pace), '--pace must be slow, normal or fast');
  return LANGUAGES[language].rates[policy.pace];
}

function estimate(text, options) {
  const requestedLanguage = options.get('--language') ?? 'auto';
  assert(['auto', 'en', 'zh', 'ja', 'es'].includes(requestedLanguage),
    '--language must be auto, en, zh, ja or es');
  const language = requestedLanguage === 'auto' ? detectSpeechEstimateLanguage(text) : requestedLanguage;
  const rateOption = options.get('--rate');
  const pace = options.get('--pace') ?? (rateOption === undefined ? 'normal' : undefined);
  const rounding = options.get('--rounding') ?? 'none';
  assert(['none', 'round', 'ceil'].includes(rounding), '--rounding must be none, round or ceil');
  const padding = options.get('--padding') === undefined ? 0 : Number(options.get('--padding'));
  assert(Number.isFinite(padding) && padding >= 0, '--padding must be a non-negative number');
  const policy = {
    ...(pace === undefined ? {} : { pace }),
    ...(rateOption === undefined ? {} : { rate: Number(rateOption) }),
    rounding,
    ...(padding === 0 ? {} : { paddingSec: padding }),
    language: requestedLanguage,
  };
  const units = countSpeechEstimateUnits(text, language);
  assert(units >= 1, 'the wording contains no countable speech units');
  const rate = resolveRate(policy, language);
  const raw = units / rate + (policy.paddingSec ?? 0);
  const seconds = rounding === 'ceil' ? Math.ceil(raw)
    : rounding === 'round' ? Math.round(raw) : raw;
  assert(seconds > 0 && Number.isFinite(seconds), 'the estimate rounds to zero or is not finite');
  return { language, units, seconds, rate, policy, characters: text.length };
}

function main() {
  const argv = process.argv.slice(2);
  if (argv.includes('--help')) {
    console.log(USAGE);
    return;
  }
  if (argv.length === 1 && argv[0] === '--version') {
    console.log(ESTIMATOR_VERSION);
    return;
  }
  const { options, json } = parse(argv);
  const text = readText(options);
  const result = estimate(text, options);
  if (json) {
    console.log(JSON.stringify({
      format: 'didoo.speech-estimate@1',
      text: true,
      characters: result.characters,
      units: result.units,
      language: result.language,
      policy: result.policy,
      rate: result.rate,
      seconds: result.seconds,
    }, null, 2));
    return;
  }
  const shownRate = result.rate;
  console.log(`${Number(result.seconds.toFixed(3))}s\n`);
  console.log(`  ${result.units} pronunciation units · ${result.language} · ${shownRate} units/s${result.policy.pace === undefined ? '' : ` (${result.policy.pace})`}`);
  console.log(`  padding ${result.policy.paddingSec ?? 0}s · rounding ${result.policy.rounding}`);
  console.log(`  ${result.characters} characters`);
  console.log('  Choose the request duration from this estimate, the intended performance, and the selected model\'s supported values.');
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === HERE) {
  try {
    main();
  } catch (error) {
    console.error(error.message);
    console.error(USAGE);
    process.exit(1);
  }
}
