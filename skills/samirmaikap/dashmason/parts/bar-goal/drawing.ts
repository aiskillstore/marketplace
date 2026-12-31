/** Shapes and places in the drawing, in pixels from its upper left corner. No React in here. */

/** Two decimals are enough for a drawing, and they come out the same on every machine. */
export const fix = (value: number) => Number(value.toFixed(2));

export type Spot = [x: number, y: number];
export type Corner = [x: number, y: number, radius: number];

export const polygon = (spots: Spot[]) => `M${spots.map(([x, y]) => `${fix(x)} ${fix(y)}`).join('L')}Z`;

/** A line along square corners, each one made round. Where two corners have no room, both get smaller. */
export function rounded(corners: Corner[]) {
  const count = corners.length;
  const parts = corners.map(([x, y, radius], i) => {
    const [fromX, fromY] = corners[(i + count - 1) % count]!;
    const [toX, toY] = corners[(i + 1) % count]!;
    const r = Math.min(radius, Math.hypot(fromX - x, fromY - y) / 2, Math.hypot(toX - x, toY - y) / 2);
    const toward = (a: number, b: number) => {
      const length = Math.hypot(a - x, b - y) || 1;
      return `${fix(x + ((a - x) / length) * r)} ${fix(y + ((b - y) / length) * r)}`;
    };
    const isRightTurn = (x - fromX) * (toY - y) - (y - fromY) * (toX - x) > 0;
    return `${toward(fromX, fromY)}A${fix(r)} ${fix(r)} 0 0 ${Number(isRightTurn)} ${toward(toX, toY)}`;
  });
  return `M${parts.join('L')}Z`;
}

export const roundedBox = (left: number, top: number, right: number, bottom: number, radius: number) =>
  rounded([[left, top, radius], [right, top, radius], [right, bottom, radius], [left, bottom, radius]]);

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
