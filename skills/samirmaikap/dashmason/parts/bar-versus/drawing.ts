/** Shapes and places in the drawing, in pixels from its upper left corner. No React in here. */

/** Two decimals are enough for a drawing, and they come out the same on every machine. */
export const fix = (value: number) => Number(value.toFixed(2));

export type Spot = [x: number, y: number];

export const polygon = (spots: Spot[]) => `M${spots.map(([x, y]) => `${fix(x)} ${fix(y)}`).join('L')}Z`;

/** Even steps from one number to another, with both ends. */
export const steps = (from: number, to: number, count: number) => Array.from({ length: count + 1 }, (_, i) => from + ((to - from) * i) / count);

/** The outline around points: the shape a round body has from the side. */
export function hull(spots: Spot[]): Spot[] {
  const sorted = [...spots].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const turn = (o: Spot, a: Spot, b: Spot) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const side = (row: Spot[]) => {
    const kept: Spot[] = [];
    for (const spot of row) {
      while (kept.length > 1 && turn(kept.at(-2)!, kept.at(-1)!, spot) <= 0) kept.pop();
      kept.push(spot);
    }
    return kept.slice(0, -1);
  };
  return [...side(sorted), ...side(sorted.reverse())];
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

/**
 * Which names show where they do not all have room: every second or third one, counted back from the bar at rest,
 * and always the chosen one. `touch` says whether two names would lie on each other.
 */
export function pickNames(count: number, rest: number, chosen: number, touch: (a: number, b: number) => boolean): boolean[] {
  const all = Array.from({ length: count }, (_, i) => i);
  const every = (step: number) => all.filter((i) => (rest - i) % step === 0);
  const step = all.slice(1).find((step) => every(step).every((i, k, row) => k === 0 || !touch(row[k - 1]!, i))) ?? count;
  return all.map((i) => i === chosen || ((rest - i) % step === 0 && (step === 1 || !touch(i, chosen))));
}

type NameRow = {
  names: string[];
  /** The middle of each bar. */
  centers: number[];
  size: number;
  width: number;
  /** How far a name may pass the side of the drawing. */
  overhang?: number;
  /** A date is still clear if its neighbour has no name. The name of a thing is not. */
  hasDates: boolean;
  rest: number;
  chosen: number;
  /** Half of what the chosen bar covers, if it comes forward and is wider than the others. */
  reach?: number;
};

/**
 * Names side by side under their bars. Where they do not all have room, the names of things are cut short, and of dates only
 * every second or third one shows.
 */
export function nameRow({ names, centers, size, width, overhang = 0, hasDates, rest, chosen, reach = 0 }: NameRow) {
  const pitch = Math.min(width, ...centers.slice(1).map((x, i) => x - centers[i]!));
  const isCut = !hasDates && pitch > size * 2.8;
  const room = isCut ? Math.min(pitch - 5, 2 * (centers[0]! + overhang) - 3, 2 * (pitch - reach)) : width + 2 * overhang;
  const half = names.map((name) => Math.min(widthOf(name, size), room) / 2);
  const middles = centers.map((x, i) => Math.max(half[i]! - overhang, Math.min(width + overhang - half[i]!, x)));
  const isCovered = (a: number, b: number) => a === chosen && Math.abs(centers[a]! - middles[b]!) < reach + half[b]!;
  const touch = (a: number, b: number) => Math.abs(middles[a]! - middles[b]!) < half[a]! + half[b]! + 4 || isCovered(a, b) || isCovered(b, a);
  return { shown: isCut ? names.map(() => true) : pickNames(names.length, rest, chosen, touch), middles, half, room, isCut };
}
