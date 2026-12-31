/** Where something stands, in pixels from the upper left corner of the drawing. */
export type Box = { x: number; y: number; width: number; height: number };

/** Two decimals are enough for a drawing, and they come out the same on every machine. */
export const round = (value: number) => Math.round(value * 100) / 100;

/** The numbers from 0 up to `count`, without `count` itself. */
export const range = (count: number) => Array.from({ length: count }, (_, index) => index);

/** A corner of a shape: its place, and the radius that rounds it. */
export type Corner = [x: number, y: number, radius: number];

/** A shape with level and upright sides. The corners run clockwise. One that points inwards is rounded inwards. */
export function outline(corners: Corner[]) {
  const commands = corners.map(([x, y, radius], index) => {
    const [beforeX, beforeY] = corners[index - 1] ?? corners[corners.length - 1]!;
    const [afterX, afterY] = corners[index + 1] ?? corners[0]!;
    const from = { x: Math.sign(beforeX - x), y: Math.sign(beforeY - y) };
    const to = { x: Math.sign(afterX - x), y: Math.sign(afterY - y) };
    const outwards = from.y * to.x > from.x * to.y ? 1 : 0;
    const start = `${round(x + from.x * radius)} ${round(y + from.y * radius)}`;
    const end = `${round(x + to.x * radius)} ${round(y + to.y * radius)}`;
    return `${index ? 'L' : 'M'}${start}A${radius} ${radius} 0 0 ${outwards} ${end}`;
  });
  return `${commands.join('')}Z`;
}

/** A box with its own radius for each corner: upper left, upper right, lower right, lower left. */
export function roundedBox({ x, y, width, height }: Box, a: number, b = a, c = a, d = a) {
  return outline([
    [x, y, a],
    [x + width, y, b],
    [x + width, y + height, c],
    [x, y + height, d],
  ]);
}

/** Boxes side by side, each as wide as its own words plus the same room for all. Where the words do not fit, the longest gives way. */
export function rowOfTabs(words: number[], row: Box, gap = 0): Box[] {
  const widths = [...words];
  const room = () => (row.width - gap * (widths.length - 1) - widths.reduce((sum, width) => sum + width, 0)) / widths.length;
  while (room() < 22) widths[widths.indexOf(Math.max(...widths))]! -= 1;

  const extra = room();
  let at = row.x;
  return widths.map((width) => {
    const x = Math.round(at);
    const end = Math.round(at + width + extra);
    at += width + extra + gap;
    return { x, y: row.y, width: end - x, height: row.height };
  });
}
