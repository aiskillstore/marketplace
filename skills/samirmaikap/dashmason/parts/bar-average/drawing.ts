/** Shapes and places in the drawing, in pixels from its upper left corner. No React in here. */

/** Two decimals are enough for a drawing, and they come out the same on every machine. */
export const fix = (value: number) => Number(value.toFixed(2));

export const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));

export type Spot = [x: number, y: number];

/** A line through all spots, with straight pieces so short that it looks round. */
export const lineOf = (spots: Spot[]) => spots.map(([x, y], i) => `${i ? 'L' : 'M'}${fix(x)} ${fix(y)}`).join('');
export const shapeOf = (spots: Spot[]) => `${lineOf(spots)}Z`;

/** The height of a smooth line through `values` at `place`, where 1.5 is half way between the second and the third one. */
export function smooth(values: number[], place: number) {
  const last = values.length - 1;
  const i = clamp(Math.floor(place), 0, Math.max(0, last - 1));
  const part = clamp(place - i, 0, 1);
  const [a, b, c, d] = [i - 1, i, i + 1, i + 2].map((at) => values[clamp(at, 0, last)]!) as [number, number, number, number];
  return Math.max(0, b + 0.5 * part * (c - a + part * (2 * a - 5 * b + 4 * c - d + part * (3 * (b - c) + d - a))));
}

/**
 * The rim of a plate with round corners, seen from above, where `near` and `far` say how deep it lies in the room.
 * It runs from the left end along the front to the right end, and back. The first `front` spots are the front.
 */
export function plate(left: number, right: number, near: number, far: number, corner: number) {
  const radius = Math.min(corner, (right - left) / 2, (far - near) / 2);
  const rim: Spot[] = [];
  const turn = (x: number, z: number, from: number) => {
    for (let i = 0; i <= 14; i++) {
      const angle = (from + i / 28) * Math.PI;
      rim.push([x + radius * Math.cos(angle), z + radius * Math.sin(angle)]);
    }
  };
  const side = (from: number, to: number, z: number) => {
    for (let i = 1; i < 60; i++) rim.push([from + ((to - from) * i) / 60, z]);
  };
  turn(left + radius, near + radius, 1);
  side(left + radius, right - radius, near);
  turn(right - radius, near + radius, 1.5);
  const front = rim.length;
  turn(right - radius, far - radius, 0);
  side(right - radius, left + radius, far);
  turn(left + radius, far - radius, 0.5);
  return { rim, front };
}

/** The largest number up to `top` that still fits. It fits from zero up to some number, and never again after that. */
export function largest(top: number, fits: (value: number) => boolean) {
  if (fits(top)) return top;
  let [low, high] = [0, top];
  for (let i = 0; i < 40; i++) {
    const middle = (low + high) / 2;
    if (fits(middle)) low = middle;
    else high = middle;
  }
  return low;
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
