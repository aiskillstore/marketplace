/** Words that have to fit into a drawing. No React in here. */

import { clamp } from './geometry';

/** How wide a word is, as a part of the size of its letters. */
export type Measure = (word: string, weight: number) => number;

/** About as wide as Figtree. Good enough for the server, and until the font is there. */
const WIDTHS = Object.fromEntries(
  Object.entries({ ' ': 0.24, 'l.i,jI:': 0.26, 'frt-': 0.4, sz: 0.48, 'axkceLFJvT$–': 0.55, hnuoyqEbdgpPBS: 0.6, RYKX: 0.67, 'DUAVCGHN€': 0.74, 'OQ%': 0.8, wmMW: 0.88 }).flatMap(([letters, width]) => [...letters].map((letter) => [letter, width])),
);
const A_FIGURE = 0.63;
export const guess: Measure = (word, weight) => [...word].reduce((width, letter) => width + (WIDTHS[letter] ?? A_FIGURE), 0) * (weight < 700 ? 0.95 : 1);

/** No word is smaller than this. */
export const SMALLEST = 13;

export type Fitted = { word: string; size: number };

export function lettersWith(measure: Measure) {
  const wide = (word: string, size: number, weight = 700) => measure(word, weight) * size;

  /** As large as it may be, or as large as its room allows. */
  const fit = (word: string, size: number, room: number, least = SMALLEST) => clamp(room / wide(word, 1), least, Math.max(size, least));

  /** The longest way to write a number that has room at nearly its full size. */
  function choose(ways: string[], size: number, room: number, least = SMALLEST): Fitted {
    const word = ways.find((way) => room / wide(way, 1) >= Math.max(least, size * 0.7)) ?? ways.at(-1)!;
    return { word, size: fit(word, size, room, least) };
  }

  /** A heading on as few lines as it needs, at most three, and these as even as they can be. */
  function lines(text: string, room: number, size = SMALLEST): string[] {
    const words = text.split(' ');
    const splits = (from: number, count: number): string[][] =>
      count === 1
        ? [[words.slice(from).join(' ')]]
        : Array.from({ length: words.length - from - count + 1 }, (_, i) => from + i + 1).flatMap((to) => splits(to, count - 1).map((rest) => [words.slice(from, to).join(' '), ...rest]));
    let best = [text];
    for (let count = 1; count <= Math.min(3, words.length); count++) {
      const width = (split: string[]) => Math.max(...split.map((part) => wide(part, size, 600)));
      best = splits(0, count).sort((a, b) => width(a) - width(b))[0]!;
      if (width(best) <= room) break;
    }
    return best;
  }

  return { wide, fit, choose, lines };
}
export type Letters = ReturnType<typeof lettersWith>;
