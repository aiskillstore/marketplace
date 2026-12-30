/** Numbers and outlines. No React in here. */

export type Point = [x: number, y: number];

export const round = (value: number) => Number(value.toFixed(2));
export const lerp = (from: number, to: number, part: number) => from + (to - from) * part;
export const clamp = (value: number, least: number, most: number) => Math.max(least, Math.min(most, value));
export const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
/** What is left after going round and round: -1 of 7 is 6. */
export const wrap = (value: number, count: number) => ((value % count) + count) % count;

/** The numbers from `from` to `to`, in equal steps, both ends included. */
export const steps = (from: number, to: number, count: number) => Array.from({ length: count + 1 }, (_, i) => lerp(from, to, i / count));

export const line = (points: Point[]) => points.map((point) => point.map(round).join(' ')).join('L');

/** A closed outline: along the first points and back along the second ones. */
export const between = (there: Point[], back: Point[]) => `M${line(there)}L${line([...back].reverse())}Z`;

/** A piece of a ring that begins at the top. `part` goes from 0 to 1. */
export function ringPath(x: number, y: number, outer: number, inner: number, part: number) {
  const at = (radius: number, turn: number) => `${round(x + radius * Math.sin(turn * 2 * Math.PI))} ${round(y - radius * Math.cos(turn * 2 * Math.PI))}`;
  const arc = (radius: number, to: number, isLarge: boolean, isForward: boolean) => `A${round(radius)} ${round(radius)} 0 ${isLarge ? 1 : 0} ${isForward ? 1 : 0} ${at(radius, to)}`;
  if (part >= 0.999) return [outer, inner].map((radius) => `M${at(radius, 0)}${arc(radius, 0.5, true, radius === outer)}${arc(radius, 0, true, radius === outer)}Z`).join('');
  return `M${at(outer, 0)}${arc(outer, part, part > 0.5, true)}L${at(inner, part)}${arc(inner, 0, part > 0.5, false)}Z`;
}

/** The slope at every number, so that a curve through them never rises above or falls below them. */
export function slopes(values: number[]) {
  const rises = values.slice(1).map((value, i) => value - values[i]!);
  return values.map((_, i) => {
    const [before, after] = [rises[i - 1], rises[i]];
    if (before === undefined || after === undefined) return before ?? after ?? 0;
    return before * after <= 0 ? 0 : 2 / (1 / before + 1 / after);
  });
}

/** Points on a smooth curve through the numbers. The first of each pair goes from 0 to 1. */
export function curve(numbers: number[], between = 5): Point[] {
  const values = numbers.length > 1 ? numbers : [numbers[0] ?? 0, numbers[0] ?? 0];
  const slope = slopes(values);
  const count = (values.length - 1) * between;
  return Array.from({ length: count + 1 }, (_, step) => {
    const i = Math.min(Math.floor(step / between), values.length - 2);
    const t = step / between - i;
    const [square, cube] = [t * t, t * t * t];
    const height = values[i]! * (2 * cube - 3 * square + 1) + slope[i]! * (cube - 2 * square + t) + values[i + 1]! * (3 * square - 2 * cube) + slope[i + 1]! * (cube - square);
    return [step / count, height];
  });
}

/** One row opens to `high`, and the others share what is left of the whole. `now` says how far each one is open. */
export function rowHeights(now: number[], whole: number, high: number) {
  const most = Math.max(...now);
  const open = now.map((part) => (part > 0 && part >= most ? lerp(whole / now.length, high, part) : 0));
  const rest = (whole - sum(open)) / open.filter((height) => !height).length;
  return open.map((height) => height || rest);
}

/** Where each one begins when they stand below each other. */
export const stack = (heights: number[], top: number) => heights.map((_, i) => top + sum(heights.slice(0, i)));
