/** Shapes and words in the drawing, in pixels from its upper left corner. No React in here. */
import type { Data, Write } from './data';

/** Two decimals are enough for a drawing, and they come out the same on every machine. */
export const fix = (value: number) => Number(value.toFixed(2));

export const clamp = (least: number, value: number, most: number) => Math.max(least, Math.min(most, value));

/** A box with its own corner at every side: top left, top right, bottom right, bottom left. A small box gets smaller ones. */
export function box(x: number, y: number, width: number, height: number, corners: [number, number, number, number]) {
  if (width <= 0 || height <= 0) return '';
  const [a, b, c, d] = corners.map((corner) => Math.min(corner, width / 2, height / 2)) as typeof corners;
  const [right, floor] = [x + width, y + height];
  const turn = (radius: number, toX: number, toY: number) => (radius ? `A${fix(radius)} ${fix(radius)} 0 0 1 ${fix(toX)} ${fix(toY)}` : '');
  return `M${fix(x + a)} ${fix(y)}H${fix(right - b)}${turn(b, right, y + b)}V${fix(floor - c)}${turn(c, right - c, floor)}H${fix(x + d)}${turn(d, x, floor - d)}V${fix(y + a)}${turn(a, x + a, y)}Z`;
}

/** A round body around a middle line: half circles at both ends, flatter ones where it is low. */
export function body(x: number, middle: number, width: number, height: number) {
  if (width <= 0 || height <= 0) return '';
  const bend = Math.min(width, height) / 2;
  const [top, foot] = [middle - height / 2 + bend, middle + height / 2 - bend];
  // A hair too narrow, so the browser makes the arc exactly wide enough. One that is a hair too wide would come out lower
  const arc = (toX: number, toY: number) => `A${fix(width / 2 - 0.02)} ${fix(bend)} 0 0 1 ${fix(toX)} ${fix(toY)}`;
  return `M${fix(x)} ${fix(top)}${arc(x + width, top)}V${fix(foot)}${arc(x, foot)}Z`;
}

/**
 * One soft line through the heights in the middle of the groups. The middle of group i lies at i + 1, and the line runs out softly at both ends.
 * It is a natural spline. Where that would swing below zero or far above the largest group, its slopes are held back.
 */
export function curve(sizes: number[]): (x: number) => number {
  const y = [sizes[0]! / 6, ...sizes, sizes.at(-1)! * 0.4];
  const last = y.length - 1;
  const part = (x: number) => {
    const i = clamp(0, Math.floor(x), last - 1);
    return [i, x - i, 1 - (x - i)] as const;
  };

  const [upper, right, bends] = [[0], [0], y.map(() => 0)];
  for (let i = 1; i < last; i++) {
    const pivot = 4 - upper[i - 1]!;
    upper[i] = 1 / pivot;
    right[i] = (6 * (y[i + 1]! - 2 * y[i]! + y[i - 1]!) - right[i - 1]!) / pivot;
  }
  for (let i = last - 1; i > 0; i--) bends[i] = right[i]! - upper[i]! * bends[i + 1]!;
  const free = (x: number) => {
    const [i, t, o] = part(x);
    return o * y[i]! + t * y[i + 1]! + ((o ** 3 - o) * bends[i]! + (t ** 3 - t) * bends[i + 1]!) / 6;
  };
  const top = Math.max(...y);
  const isCalm = Array.from({ length: last * 12 }, (_, i) => free(i / 12)).every((height) => height >= 0 && height <= top * 1.05);
  if (isCalm) return free;

  const steps = y.slice(1).map((height, i) => height - y[i]!);
  const slopes = y.map((_, i) => {
    const [before, after] = [steps[i - 1] ?? steps[0]!, steps[i] ?? steps[last - 1]!];
    return before * after <= 0 ? 0 : (2 * before * after) / (before + after);
  });
  return (x) => {
    const [i, t, o] = part(x);
    return y[i]! * (1 + 2 * t) * o * o + y[i + 1]! * (3 - 2 * t) * t * t + slopes[i]! * t * o * o - slopes[i + 1]! * t * t * o;
  };
}

/** About how many pixels a text needs in bold, rather too many than too few. It is known before the first drawing, also on a server. */
export function widthOf(text: string, size: number): number {
  const letters = [...text].reduce((sum, letter) => {
    if (/[\s.,:;'’|!ijlI]/.test(letter)) return sum + 0.29;
    if (letter > '\u2e7f') return sum + 1.05;
    if (/[mwMW%@]/.test(letter)) return sum + (letter === 'W' ? 1 : 0.87);
    if (/[-−()frt]/.test(letter)) return sum + 0.4;
    return sum + (/[A-Z€]/.test(letter) ? 0.74 : /\d/.test(letter) ? 0.63 : 0.58);
  }, 0);
  return letters * size;
}

export const widest = (texts: string[], size: number) => Math.max(0, ...texts.map((text) => widthOf(text, size)));

/** From the deepest to the palest colour, the one that asks for a look, and the card itself. */
export type Tone = 't0' | 't1' | 't2' | 't3' | 't4' | 'ice' | 'look' | 'card';

const tones: Tone[] = ['ice', 't4', 't2', 't0', 't1', 't3', 't4', 'ice'];

/** From the smallest to the largest group: pale at both ends and deepest in the middle. The chosen one asks for a look. */
export const toneOf = (i: number, count: number, at: number): Tone => (i === at ? 'look' : tones[clamp(0, Math.round(((i + 0.5) * 8) / count - 0.5), 7)]!);

/** A word on the drawing. `tone` is the colour it stands on, which decides whether it is light or dark. */
export type Word = { text: string; x: number; y: number; size: number; tone: Tone; kind: 'count' | 'end' | 'own-end' };

/** Where the count of a group could stand, and how many pixels it may be wide. */
export type Spot = { i: number; x: number; y: number; room: number; size: number; tone: Tone };

const most = <T,>(ways: T[][]) => ways.reduce((best, way) => (way.length > best.length ? way : best));

/** The counts, in the first way of writing them that has room in the most groups. If fewer than half have room, only the chosen group has its count. */
export function countWords({ groups, writeCount }: Data, at: number, spots: Spot[]): Word[] {
  const known = spots.filter(({ i }) => groups[i]!.value !== null);
  const ways = writeCount.map((write) =>
    known.map(({ i, room, ...spot }) => ({ i, room, word: { ...spot, kind: 'count' as const, text: write(groups[i]!.value!) } })).filter(({ room, word }) => widthOf(word.text, word.size) <= room),
  );
  const best = most(ways);
  const shown = best.length * 2 >= groups.length ? best : (ways.map((way) => way.filter(({ i }) => i === at)).find((way) => way.length) ?? []);
  return shown.map(({ word }) => word);
}

type Line = {
  y: number;
  size?: number;
  /** How far from the side of the drawing they stay. */
  edge?: number;
  /** A place that is taken, from left to right. It names the chosen group, so its two ends do not stand there again. */
  taken?: [number, number];
};

/** The sizes where one group ends and the next begins. The two of the chosen group always stand there, the others where they have room. */
export function endWords({ ends, writeSize, width }: Data & { width: number }, at: number, place: (i: number) => number, { y, size = 13, edge = 8, taken }: Line): Word[] {
  const own = [at - 1, at].filter((i) => i >= 0 && i < ends.length);
  const lay = (write: Write) => {
    const texts = ends.map(write);
    const wide = texts.map((text) => widthOf(text, size));
    const x = ends.map((_, i) => clamp(edge + wide[i]! / 2, place(i), width - edge - wide[i]! / 2));
    const [a, b] = own;
    if (a !== undefined && b !== undefined && !taken) {
      // The two of the chosen group make room for each other
      const lack = Math.max(0, (wide[a]! + wide[b]!) / 2 + 8 - (x[b]! - x[a]!));
      const [left, right] = [x[a]! - lack / 2, x[b]! + lack / 2];
      const back = Math.max(0, edge + wide[a]! / 2 - left) || Math.min(0, width - edge - wide[b]! / 2 - right);
      x[a] = left + back;
      x[b] = right + back;
    }
    const shown = taken ? [] : [...own];
    ends.forEach((_, i) => {
      const isFree = shown.every((j) => Math.abs(x[i]! - x[j]!) >= (wide[i]! + wide[j]!) / 2 + 5);
      const isTaken = taken && x[i]! + wide[i]! / 2 > taken[0] - 4 && x[i]! - wide[i]! / 2 < taken[1] + 4;
      if (isFree && !isTaken) shown.push(i);
    });
    return shown.sort((a, b) => a - b).map((i): Word => ({ text: texts[i]!, x: x[i]!, y, size, tone: 'card', kind: own.includes(i) ? 'own-end' : 'end' }));
  };
  return most(writeSize.map(lay));
}
