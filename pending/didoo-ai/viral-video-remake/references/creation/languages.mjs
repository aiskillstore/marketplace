// The languages this deployment speaks, as data.
//
//   import { LANGUAGES, LANGUAGE_CODES } from './languages.mjs';
//
// `meta.language` carries one of these codes. Stage 2 maps its language part into
// `<whisperx:Alignment language=…>` (`zh-Hant` becomes `zh`); the speech model comes from the
// execution configuration, and language only decides alignment. A code outside this table is not
// available in this deployment — the validator rejects it, because a language without a prepared
// alignment model would fail after the speech model had already been paid for.
//
// The columns are facts about this deployment, not preferences:
//
//   name   the language in English. Agent material is English only; the same closed set is stated
//          in plan-values.md.
//   unit   what one pronunciation unit is: a syllable for a language that spaces its words, one
//          character for Chinese and Japanese, one syllable block for Korean.
//   rates  authoring delivery density in units per second, slow / normal / fast. `en`, `zh`, `ja`
//          and `es` are the four the local estimator reads directly, so a plan measured with it and
//          a plan measured from this table agree. `de`, `fr`, `pt`, `ko`, `vi`
//          and `tr` are placed from one cross-language study's ratios (Coupé et al. 2019, read-aloud
//          articulation rate) against `en`: that study measures articulation, the estimator measures
//          a delivery density including pauses, so its absolute numbers cannot be
//          copied — only its ratios between languages. `id` is the one row from a separate study (a
//          conversational speaking rate). `uk` is from a separate Ukrainian read-speech study whose
//          full-speech tempo is 4.7 syllables/s (Batmuth 1977, reported by Ishchenko); its slow and
//          fast values use the same 0.8x / 1.25x spread as the other derived rows. Both are estimates
//          from different speaking tasks, not a measurement from the local estimator.
//
// plan-values.md states the same table for the agent; `references/creation/estimate-units.mjs`
// counts the units the local estimator cannot (`ko`, `tr`, `uk`) and divides by this table's rate.
//
// Keep this file dependency-free and free of Node built-ins: the validator imports it, and the
// guard runs it without a project.

// Traditional Chinese is its own code because a plan has to say which script its lines are written in;
// the alignment language is `zh` either way, and the script picks the face.
//
// Its rate is `zh`'s rather than an independent figure: the two scripts share codepoints and are read at
// the same pace, so one measurement answers for both. A revision moves the two rows together.
export const LANGUAGES = {
  en: { name: 'English', unit: 'syllable', rates: { slow: 4.2, normal: 4.6, fast: 5.6 } },
  zh: { name: 'Chinese', unit: 'character', rates: { slow: 4.2, normal: 5.25, fast: 6.5625 } },
  'zh-Hant': { name: 'Chinese (Traditional)', unit: 'character', rates: { slow: 4.2, normal: 5.25, fast: 6.5625 } },
  ja: { name: 'Japanese', unit: 'character', rates: { slow: 6, normal: 7.5, fast: 9.375 } },
  es: { name: 'Spanish', unit: 'syllable', rates: { slow: 4.72, normal: 5.9, fast: 7.375 } },
  de: { name: 'German', unit: 'syllable', rates: { slow: 3.5, normal: 4.4, fast: 5.5 } },
  fr: { name: 'French', unit: 'syllable', rates: { slow: 4, normal: 5, fast: 6.3 } },
  pt: { name: 'Portuguese (Brazil)', unit: 'syllable', rates: { slow: 4.7, normal: 5.9, fast: 7.4 } },
  ko: { name: 'Korean', unit: 'syllable block', rates: { slow: 4.1, normal: 5.1, fast: 6.4 } },
  id: { name: 'Indonesian', unit: 'syllable', rates: { slow: 3.5, normal: 4.4, fast: 5.5 } },
  vi: { name: 'Vietnamese', unit: 'syllable', rates: { slow: 3, normal: 3.8, fast: 4.8 } },
  tr: { name: 'Turkish', unit: 'syllable', rates: { slow: 4.1, normal: 5.1, fast: 6.4 } },
  uk: { name: 'Ukrainian', unit: 'syllable', rates: { slow: 3.8, normal: 4.7, fast: 5.9 } },
};

// The order is plan-values.md's order: a reader comparing the two statements compares them in
// this sequence.
export const LANGUAGE_CODES = Object.keys(LANGUAGES);

// The script family a language is set in. The validator compares a CJK typography card's leading
// face against this family, so the mapping has one home rather than a copy beside that check.
export function scriptOfLanguage(language) {
  return { zh: 'zh', 'zh-Hant': 'tc', ja: 'ja', ko: 'ko' }[language] ?? 'latin';
}
