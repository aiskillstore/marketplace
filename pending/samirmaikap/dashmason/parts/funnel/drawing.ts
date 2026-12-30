/** Places, lengths and lines of words, in pixels. No React in here. */

import type { Run, Weight } from './data';

/** Two decimals are enough for a drawing, and they come out the same on every machine. */
export const fix = (value: number) => Number(value.toFixed(2));

export const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));

export const sum = (values: number[]) => values.reduce((all, value) => all + value, 0);

/** A colour with some percent of white in it, or of black where `light` is below zero. */
export const shade = (colour: string, light: number) => (light ? `color-mix(in oklab, ${colour} ${fix(100 - Math.abs(light))}%, ${light < 0 ? 'black' : 'white'})` : colour);

/** How wide letters are in Figtree at weight 600, for a size of 1. */
const letters: [letters: string, width: number][] = [
  [".'’", 0.225],
  [' ,il', 0.243],
  [':;jI|', 0.28],
  ['!', 0.307],
  ['()fr', 0.373],
  ['t-/', 0.403],
  ['sz', 0.473],
  ['aäàâ?kx', 0.519],
  ['cçeéèêvJLF$–y', 0.547],
  ['nuüñh', 0.564],
  ['oöóTdbpqgßEP£¥', 0.588],
  ['SB', 0.611],
  ['0123456789+−#YRZ<', 0.63],
  ['KX&A…€', 0.67],
  ['DUÜÄV', 0.702],
  ['CGH', 0.742],
  ['NOQÖ', 0.78],
  ['%w', 0.81],
  ['mM', 0.858],
  ['W', 0.975],
];
const widthOfLetter = new Map(letters.flatMap(([some, width]) => [...some].map((letter) => [letter, width] as const)));
const widthOfWeight: Record<Weight, number> = { 500: 0.992, 600: 1, 700: 1.013 };

/** How many pixels a text needs. It is known before the first drawing, also on a server. */
export const widthOf = (text: string, size: number, weight: Weight) =>
  size * widthOfWeight[weight] * sum([...text].map((letter) => widthOfLetter.get(letter) ?? (letter > '\u2e7f' ? 1.05 : /\p{Lu}/u.test(letter) ? 0.72 : 0.6)));

export type Measure = typeof widthOf;

/** Lines of words. `width` is the longest one, `isCut` says that words are missing. */
export type Block = { lines: Run[][]; width: number; isCut: boolean };

export const lengthOf = (runs: Run[], size: number, wide: Measure) => sum(runs.map(([text, weight]) => wide(text, size, weight)));

/** The same words with the last ones left out, so that they and three dots need no more than `room`. */
function shorten(runs: Run[], room: number, size: number, wide: Measure): Run[] {
  const rest = [...runs];
  let [text, weight] = rest.pop() ?? (['', 500] as const);
  const dotted = () => [...rest, [`${text.trimEnd()}…`, weight] as const];
  while (text && lengthOf(dotted(), size, wide) > room) text = text.trimEnd().slice(0, -1);
  return text ? dotted() : rest;
}

/** Words of one weight become one piece again. */
const joined = (runs: Run[]) =>
  runs.reduce<Run[]>((line, [text, weight]) => {
    const last = line.at(-1);
    return last?.[1] === weight ? [...line.slice(0, -1), [last[0] + text, weight]] : [...line, [text, weight]];
  }, []);

/** Breaks a sentence into at most `rows` lines that are no longer than `room`. */
export function wrap(runs: Run[], room: number, size: number, wide: Measure, rows = 9): Block {
  const words = runs.flatMap(([text, weight]) => (text.match(/\S+\s*|\s+/g) ?? []).map((word): Run => [word, weight]));
  const fits = (line: Run[]) => lengthOf(line, size, wide) <= room;
  /** A space at the end of a line needs no room. */
  const trimmed = (line: Run[]) => line.map(([text, weight], i): Run => [i === line.length - 1 ? text.trimEnd() : text, weight]);
  const lines: Run[][] = [];
  let isCut = false;

  for (const word of words) {
    const line = lines.at(-1);
    if (line && fits(trimmed([...line, word]))) {
      line.push(word);
    } else if (line && lines.length === rows) {
      lines[rows - 1] = shorten([...line, word], room, size, wide);
      isCut = true;
      break;
    } else {
      const isTooLong = !fits(trimmed([word]));
      lines.push(isTooLong ? shorten([word], room, size, wide) : [word]);
      isCut ||= isTooLong;
    }
  }

  const whole = lines.map((line) => joined(trimmed(line))).filter((line) => line.length);
  return { lines: whole, width: Math.max(0, ...whole.map((line) => lengthOf(line, size, wide))), isCut };
}
