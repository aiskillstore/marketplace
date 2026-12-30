export type Corner = readonly [x: number, y: number, radius: number];

/** A shape from corner to corner, each with its own roundness, inner corners as well. */
export function rounded(corners: Corner[]) {
  const count = corners.length;
  const parts = corners.map(([x, y, radius], index) => {
    /** The point where the round part begins, on the way to another corner. */
    const towards = ([toX, toY]: Corner) => {
      const share = Math.min(0.5, radius / Math.hypot(toX - x, toY - y));
      return `${round(x + (toX - x) * share)} ${round(y + (toY - y) * share)}`;
    };
    const before = corners[(index + count - 1) % count] as Corner;
    const after = corners[(index + 1) % count] as Corner;
    return `L${towards(before)}Q${round(x)} ${round(y)} ${towards(after)}`;
  });
  return `${parts.join('').replace('L', 'M')}Z`;
}

export const round = (value: number) => Math.round(value * 100) / 100;

export const box = (x: number, y: number, width: number, height: number, radius: number) =>
  rounded([[x, y, radius], [x + width, y, radius], [x + width, y + height, radius], [x, y + height, radius]]);

/** How wide a text is, in parts of its size. A little more than it needs, so it always fits. */
export const widthOf = (text: string) => [...text].reduce((sum, letter) => sum + (/[\s.,]/.test(letter) ? 0.25 : /[%M]/.test(letter) ? 0.95 : 0.56), 0);

export const line = (x: number, y: number, width: number) => `M${round(x)} ${round(y)}h${round(width)}`;
