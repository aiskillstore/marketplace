/** Shapes and widths in the drawings, in pixels. No React in here. */

/** Two decimals are enough for a drawing, and they come out the same on every machine. */
export const fix = (value: number) => Number(value.toFixed(2));

export const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));

/** How far a round piece reaches when it is `part` of the largest one: its area grows with the part. */
export const radiusOf = (part: number, largest: number, least: number) => Math.max(least, largest * Math.sqrt(part));

/** A round body that stands upright: `radius` wide to both sides, its round ends look `flat` high. */
export const body = (x: number, top: number, bottom: number, radius: number, flat: number) => {
  const arc = `A${fix(radius)} ${fix(radius * flat)} 0 0 1`;
  return `M${fix(x - radius)} ${fix(top)}${arc} ${fix(x + radius)} ${fix(top)}V${fix(bottom)}${arc} ${fix(x - radius)} ${fix(bottom)}Z`;
};

/** How far a circle or ellipse has come up at `share` of its half width, from 0 at its end to 1 in its middle. */
export const archAt = (share: number) => Math.sqrt(Math.max(0, 1 - (1 - share) ** 2));

/** How far a point is from a box. */
export const distance = (x: number, y: number, box: { left: number; right: number; top: number; bottom: number }) => Math.hypot(clamp(x, box.left, box.right) - x, clamp(y, box.top, box.bottom) - y);

/** Leaves out the names of months that would touch the one before, or a word that stands at `end`. */
export function freeMonths<Month extends { at: number; width: number }>(months: Month[], end: number) {
  let last = -Infinity;
  return months.filter(({ at, width }) => {
    if (at < last + 8 || at + width + 8 > end) return false;
    last = at + width;
    return true;
  });
}

/** How wide letters are in Figtree in bold, for a size of 1. */
const widths: [letters: string, width: number][] = [
  [" .,:;'’|ijlI", 0.26],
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
  size * [...text].reduce((sum, letter) => sum + (widthOfLetter.get(letter) ?? (letter > '\u2e7f' ? 1.05 : /\p{Lu}/u.test(letter) ? 0.72 : 0.6)), 0);

/** Cuts a text short with dots, so that it needs no more than `room`. */
export function shorten(text: string, room: number, widthIn: (text: string) => number) {
  if (widthIn(text) <= room) return text;
  const letters = [...text];
  while (letters.length > 1 && widthIn(`${letters.join('').trimEnd()}…`) > room) letters.pop();
  return `${letters.join('').trimEnd()}…`;
}
