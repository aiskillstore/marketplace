/** Shapes and places in the drawing, in pixels from its upper left corner. No React in here. */

/** Two decimals are enough for a drawing, and they come out the same on every machine. */
export const fix = (value: number) => Number(value.toFixed(2));

/**
 * A bar from `from` to `to`, `thick` wide around the line `middle`, with a round end. Only `length` of it counts,
 * the rest lies under something else, so a bar that is shorter than its round end gets a flat curve. `isFlat`: it lies on its side.
 */
export function roundEnd(middle: number, thick: number, from: number, to: number, length: number, isFlat = false) {
  const half = thick / 2;
  const side = to > from ? 1 : -1;
  const curve = Math.min(half, length);
  const spot = (across: number, along: number) => (isFlat ? `${fix(along)} ${fix(middle + across)}` : `${fix(middle + across)} ${fix(along)}`);
  const arc = `A${isFlat ? `${fix(curve)} ${fix(half)}` : `${fix(half)} ${fix(curve)}`} 0 0 ${Number(isFlat === side > 0)}`;
  return `M${spot(-half, from)}L${spot(-half, to - side * curve)}${arc} ${spot(0, to)}${arc} ${spot(half, to - side * curve)}L${spot(half, from)}Z`;
}

/** The largest number up to `top` that still fits. It fits from zero up to some number, and never again after that. */
export function largest(top: number, fits: (value: number) => boolean) {
  if (fits(top)) return top;
  let [low, high] = [0, top];
  for (let i = 0; i < 60; i++) {
    const middle = (low + high) / 2;
    if (fits(middle)) low = middle;
    else high = middle;
  }
  return low;
}

export const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));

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
