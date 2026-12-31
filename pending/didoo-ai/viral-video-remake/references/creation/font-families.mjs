// The plan's font whitelist, as data.
//
//   import { FONTS, GENERIC_FAMILIES } from './font-families.mjs';
//
// The whitelist exists because the film's renderer serves only the families the delivery template
// installs, and a family outside the list falls back silently there. It is stated twice for two
// readers: `references/creation/plan-values.md` is the page the agent looks values up in, and this
// file is the same table as data for the validator.
//
// `typography[].style.font` names a family from this table, and the validator reads it to reject a
// family outside the whitelist, an out-of-range weight or an unshipped italic.
//
// `min`/`max` are the weights the installed family actually serves, so a row's range is a fact about
// the package rather than a preference. `italic` says whether the package ships a real italic face; a
// family without one has no italic face, and the renderer does not synthesise one.
//
// `FONT_PACKAGES` is the package each family resolves to; the coverage guard maps a Source face back
// to a family with it. `FONT_BY_SCRIPT` lists the whitelist families that cover a CJK Script; a card painting that Script
// must lead with one of them. The keys are the values `scriptOfLanguage` returns.
// Keep this file dependency-free and free of Node built-ins: the validator imports it to enforce
// the same facts the page states.

export const FONTS = {
  'Inter': { min: 100, max: 900, italic: true },
  'Noto Sans SC': { min: 100, max: 900, italic: false },
  'TikTok Sans': { min: 300, max: 900, italic: false },
  'Archivo Black': { min: 400, max: 400, italic: false },
  'Montserrat': { min: 100, max: 900, italic: true },
  'Bebas Neue': { min: 400, max: 400, italic: false },
  'Noto Serif SC': { min: 200, max: 900, italic: false },
  'Noto Sans JP': { min: 100, max: 900, italic: false },
  'Noto Sans KR': { min: 100, max: 900, italic: false },
  'Noto Sans TC': { min: 100, max: 900, italic: false },
  'Noto Sans Arabic': { min: 100, max: 900, italic: false },
  'Noto Sans Thai': { min: 100, max: 900, italic: false },
  'Noto Sans Devanagari': { min: 100, max: 900, italic: false },
  'Noto Color Emoji': { min: 400, max: 400, italic: false },
};

// Generic families carry no installed face and are not legal in a plan font stack. They stay here so
// a reader can see why a generic fallback name is refused; the validator rejects them.
export const GENERIC_FAMILIES = [
  'sans-serif', 'serif', 'monospace', 'cursive', 'fantasy', 'system-ui',
  'ui-serif', 'ui-sans-serif', 'ui-monospace', 'ui-rounded', 'math', 'emoji', 'fangsong',
];

// The package each whitelisted family resolves to. plan-values.md states the same names; this is
// the data copy the validator reads.
export const FONT_PACKAGES = {
  'Inter': '@fontsource-variable/inter',
  'Noto Sans SC': '@fontsource-variable/noto-sans-sc',
  'TikTok Sans': '@fontsource-variable/tiktok-sans',
  'Archivo Black': '@fontsource/archivo-black',
  'Montserrat': '@fontsource-variable/montserrat',
  'Bebas Neue': '@fontsource/bebas-neue',
  'Noto Serif SC': '@fontsource-variable/noto-serif-sc',
  'Noto Sans JP': '@fontsource-variable/noto-sans-jp',
  'Noto Sans KR': '@fontsource-variable/noto-sans-kr',
  'Noto Sans TC': '@fontsource-variable/noto-sans-tc',
  'Noto Sans Arabic': '@fontsource-variable/noto-sans-arabic',
  'Noto Sans Thai': '@fontsource-variable/noto-sans-thai',
  'Noto Sans Devanagari': '@fontsource-variable/noto-sans-devanagari',
  'Noto Color Emoji': '@fontsource/noto-color-emoji',
};

// The phrase a family's `scripts` column in the agent page uses for each script key. The whitelist
// gate compares this and `FONT_BY_SCRIPT` against that column, so neither is a free-standing copy.
export const SCRIPT_LABELS = {
  zh: 'Simplified Chinese',
  tc: 'Traditional Chinese',
  ja: 'Japanese',
  ko: 'Korean',
};

// The family that must lead a text surface painted in this Script. Other Scripts have no dedicated
// family here; Latin text uses the card's own `style.font` and needs no lead.
export const FONT_BY_SCRIPT = {
  zh: ['Noto Sans SC', 'Noto Serif SC'],
  tc: ['Noto Sans TC'],
  ja: ['Noto Sans JP'],
  ko: ['Noto Sans KR'],
};
