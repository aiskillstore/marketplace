/** Small tools for shapes and words, in pixels. No React in here. */

/** Two decimals are enough for a drawing, and they come out the same on every machine. */
export const fix = (value: number) => Number(value.toFixed(2));

export const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));

export const sum = (values: number[]) => values.reduce((all, value) => all + value, 0);

/** `small` in a card of 340 px, `large` from 720 px on, and in between what lies in between. */
export const between = (width: number, small: number, large: number) => small + (large - small) * clamp((width - 340) / 380, 0, 1);

/** How wide letters are in Figtree in bold, for a size of 1. */
const widths: [letters: string, width: number][] = [
  [" .,:;'’|ijlI\u00a0", 0.26],
  ['!()frt-/', 0.4],
  ['sz', 0.47],
  ['aäàâkxcçeéèêvJLF$?–', 0.555],
  ['nuüñhyoöóTdbpqgßEPS£¥', 0.59],
  ['0123456789+−#BZR', 0.632],
  ['YKX&€', 0.68],
  ['ADUVÄÜ…', 0.715],
  ['CGH', 0.745],
  ['NOQÖ', 0.79],
  ['%wmM', 0.86],
  ['W', 0.985],
];
const widthOfLetter = new Map(widths.flatMap(([letters, width]) => [...letters].map((letter) => [letter, width] as const)));

/** How many pixels a text needs. It is known before the first drawing, also on a server. */
export const widthOf = (text: string, size: number) =>
  size * sum([...text].map((letter) => widthOfLetter.get(letter) ?? (letter > '\u2e7f' ? 1.05 : /\p{Lu}/u.test(letter) ? 0.72 : 0.6)));
