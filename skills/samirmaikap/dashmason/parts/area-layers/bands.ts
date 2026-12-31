/** The shapes of Soft, Sheet and Two-tone. Every time is one step of 100 units, and the whole height is 100. Nothing in here knows about React, words or colours. */

const tidy = (value: number) => Number(value.toFixed(3));

/** The next round number above a value. */
function roundUp(value: number): number {
  if (value <= 0) return 0;
  const size = 10 ** Math.floor(Math.log10(value));
  return tidy(([1, 1.2, 1.6, 2, 3, 4, 5, 6, 8].find((step) => step * size >= value) ?? 10) * size);
}

/** An edge of a layer: its height at every time, and how steep it is there. */
type Edge = { heights: number[]; slopes: number[] };

/** Slopes that never swing a line above or below its amounts. */
function slopesOf(heights: number[]): number[] {
  const rises = heights.slice(1).map((height, i) => height - heights[i]!);
  return heights.map((_, i) => {
    const [before, after] = [rises[i - 1], rises[i]];
    return before === undefined || after === undefined || before * after <= 0 ? 0 : (2 * before * after) / (before + after);
  });
}

/** Both edges of every layer, away from the zero line. They are added up from the layers, slopes included, so no layer can cut into another. */
function pileUp(rows: number[][]): [Edge, Edge][] {
  let edge: Edge = { heights: (rows[0] ?? []).map(() => 0), slopes: (rows[0] ?? []).map(() => 0) };
  return rows.map((row) => {
    const slopes = slopesOf(row);
    const from = edge;
    edge = { heights: row.map((amount, i) => from.heights[i]! + amount), slopes: slopes.map((slope, i) => from.slopes[i]! + slope) };
    return [from, edge];
  });
}

/** Amounts above zero lie on the zero line, those below hang under it. */
export function drawBands(rows: (number | null)[][]) {
  const count = rows[0]?.length ?? 0;
  const above = pileUp(rows.map((row) => row.map((amount) => Math.max(0, amount ?? 0))));
  const below = pileUp(rows.map((row) => row.map((amount) => Math.min(0, amount ?? 0))));
  const tops = above.at(-1)?.[1].heights ?? [];
  const highest = roundUp(Math.max(0, ...tops));
  const bottom = -roundUp(-Math.min(0, ...(below.at(-1)?.[1].heights ?? []))) || 0;
  const isFlat = highest === bottom;
  const top = isFlat ? 1 : highest;
  const y = (sum: number) => tidy(((top - sum) / (top - bottom)) * 100);

  // A line is level for half a step at both ends
  const middle = (i: number) => i * 100 + 50;
  const there = ({ heights, slopes }: Edge) =>
    heights
      .map((height, i) =>
        i
          ? `C${middle(i) - 66.7} ${y(heights[i - 1]! + slopes[i - 1]! / 3)} ${middle(i) - 33.3} ${y(height - slopes[i]! / 3)} ${middle(i)} ${y(height)}`
          : `M0 ${y(height)}H50`,
      )
      .join('');
  const back = ({ heights, slopes }: Edge) =>
    heights
      .map((height, i) =>
        i < count - 1
          ? `C${middle(i) + 66.7} ${y(heights[i + 1]! - slopes[i + 1]! / 3)} ${middle(i) + 33.3} ${y(height + slopes[i]! / 3)} ${middle(i)} ${y(height)}`
          : `V${y(height)}H${middle(i)}`,
      )
      .reverse()
      .join('');
  const band = ([inner, outer]: [Edge, Edge]) => (outer.heights.some((height, i) => height !== inner.heights[i]) ? `${there(outer)}H${count * 100}${back(inner)}H0Z` : '');

  return {
    /** One path for each layer. */
    bands: rows.map((_, i) => band(above[i]!) + band(below[i]!)),
    /** The height of the pile at every time, in percent from the top. */
    tops: tops.map(y),
    zero: y(0),
    /** The numbers of the scale: over the drawing, and under it where something is below zero. */
    top: isFlat || !highest ? undefined : highest,
    bottom: bottom || undefined,
  };
}
