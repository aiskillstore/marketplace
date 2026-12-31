/** What more than one design draws with. Everything counts in pixels. No React in here. */

import type { Day, Year } from './data';

export type Point = [x: number, y: number];

/** A size for a drawing. With more digits the browser would write it in another way than the server. */
export const tidy = (value: number) => Math.round(value * 100) / 100;
/** A closed shape through these points. */
export const pathOf = (points: Point[]) => `M${points.map(([x, y]) => `${tidy(x)} ${tidy(y)}`).join('L')}Z`;

/** About how wide a text is, rather too wide than too narrow. It needs no browser, so a server draws the same. */
export function widthOf(text: string, size: number): number {
  const width = [...text].reduce((sum, letter) => {
    if (/[\s.,:;'|ijl]/.test(letter)) return sum + 4.2;
    if (letter > '\u2e7f') return sum + 15;
    if (/[mwMNOQW%@]/.test(letter)) return sum + 13;
    if (/[-−()frt]/.test(letter)) return sum + 6;
    return sum + (/[a-z]/.test(letter) ? 8 : 9.3);
  }, 0);
  return (width * size) / 14;
}

/** A figure as large as its place allows, in full or else short. undefined where not even the short one can be read. */
export function figureIn(year: Year, value: number, room: number) {
  for (const text of [year.numbers.full(value), year.numbers.brief(value)]) {
    const size = tidy(Math.min(22, room / (text.length * 0.56)));
    if (size >= 13) return { text, size };
  }
  return undefined;
}

/** The figure of the day that came up. There is always one, if need be small. A missing number is a dash. */
export const figureOf = (year: Year, { value }: Day, room: number) =>
  value === null ? { text: '–', size: 22 } : (figureIn(year, value, room) ?? { text: year.numbers.brief(value), size: 13 });

/** How far a shape from `from` to `to` has to move, so that it stays between 0 and `end` with a little air. */
export const shift = (from: number, to: number, end: number) => Math.max(8 - from, 0) + Math.min(end - 8 - to, 0);

/**
 * How strong a day is among the others, from 0 to 1.
 * The one per cent at the bottom and the three at the top do not stretch the scale.
 */
export function strengthIn({ sizeAt }: Year) {
  const low = sizeAt(0.01);
  const span = sizeAt(0.97) - low;
  return ({ size }: Day) => (span > 0 ? Math.max(0, Math.min(1, (size - low) / span)) : 0.36);
}

/** A colour between two tones of the style sheet. */
export const between = (from: string, to: string, part: number) => `color-mix(in oklab, var(--${from}), var(--${to}) ${Math.round(part * 100)}%)`;
