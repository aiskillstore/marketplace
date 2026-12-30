/** What more than one design draws with. Everything counts in pixels. No React in here. */

export type Point = [x: number, y: number];

/** A size for a style. With more digits the browser would write it in another way than the server. */
export const tidy = (value: number) => Math.round(value * 100) / 100;
export const at = ([x, y]: Point) => `${tidy(x)} ${tidy(y)}`;
export const mix = (from: number, to: number, part: number) => from + (to - from) * part;
export const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));

/** About how wide a text is, rather too wide than too narrow. It needs no browser, so a server draws the same. */
export function widthOf(text: string, size: number, bold = false): number {
  const width = [...text].reduce((sum, letter) => {
    if (/[\s.,:;'|ijl]/.test(letter)) return sum + 4.2;
    if (letter > '\u2e7f') return sum + 15;
    if (/[mwMNOQW%@]/.test(letter)) return sum + 13;
    if (/[-−()frt]/.test(letter)) return sum + 6;
    return sum + (/[a-z]/.test(letter) ? 7.8 : 9.2);
  }, 0);
  return ((width * size) / 14) * (bold ? 1.05 : 1);
}

/** Places at even steps, with both ends. */
export function spread(from: number, to: number, step: number): number[] {
  const count = Math.max(1, Math.round((to - from) / step));
  return Array.from({ length: count + 1 }, (_, i) => from + ((to - from) * i) / count);
}

/** A curve as a line. One point alone is a round spot. */
export const lineAlong = (y: (x: number) => number, from: number, to: number, step: number) =>
  to - from < 1 ? `M${at([from, y(from)])}h.01` : `M${spread(from, to, step).map((x) => at([x, y(x)])).join('L')}`;

/** Finds the piece between two points that holds x, and how far along it x is. Before the first and after the last point nothing changes. */
function pieceAt(points: Point[], x: number) {
  const inside = clamp(x, points[0]![0], points.at(-1)![0]);
  let i = 0;
  while (i < points.length - 2 && inside > points[i + 1]![0]) i++;
  return { i, way: inside - points[i]![0] };
}

const climbsOf = (points: Point[]) => points.slice(1).map(([x, y], i) => (y - points[i]![1]) / (x - points[i]![0]));

/** The softest curve through all points. Between two of them it can swing a little above or below both. */
export function softCurve(points: Point[]): (x: number) => number {
  const end = points.length - 1;
  if (!end) return () => points[0]![1];
  const climbs = climbsOf(points);
  const widths = points.slice(1).map(([x], i) => x - points[i]![0]);

  // A natural cubic spline: one bend for each point, so that slope and bend are the same on both sides of it
  const share = [0];
  const rest = [0];
  for (let i = 1; i < end; i++) {
    const line = 2 * (widths[i - 1]! + widths[i]!) - widths[i - 1]! * share[i - 1]!;
    share[i] = widths[i]! / line;
    rest[i] = (3 * (climbs[i]! - climbs[i - 1]!) - widths[i - 1]! * rest[i - 1]!) / line;
  }
  const bends = points.map(() => 0);
  for (let i = end - 1; i > 0; i--) bends[i] = rest[i]! - share[i]! * bends[i + 1]!;

  return (x) => {
    const { i, way } = pieceAt(points, x);
    const slope = climbs[i]! - (widths[i]! * (bends[i + 1]! + 2 * bends[i]!)) / 3;
    return points[i]![1] + way * (slope + way * (bends[i]! + (way * (bends[i + 1]! - bends[i]!)) / (3 * widths[i]!)));
  };
}

/** A round curve that never swings above or below its points. */
export function calmCurve(points: Point[]): (x: number) => number {
  if (points.length < 2) return () => points[0]![1];
  const climbs = climbsOf(points);
  const slopes = points.map((_, i) => {
    const [before, after] = [climbs[i - 1], climbs[i]];
    if (before === undefined || after === undefined) return before ?? after!;
    return before * after <= 0 ? 0 : (2 * before * after) / (before + after);
  });
  return (x) => {
    const { i, way } = pieceAt(points, x);
    const [[fromX, from], [toX, to]] = [points[i]!, points[i + 1]!];
    const width = toX - fromX;
    const t = way / width;
    const u = 1 - t;
    return from * u * u * (1 + 2 * t) + to * t * t * (3 - 2 * t) + width * t * u * (slopes[i]! * u - slopes[i + 1]! * t);
  };
}
