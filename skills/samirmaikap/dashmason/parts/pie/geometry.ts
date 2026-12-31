/** Lines and circles. Every drawing has its middle at 0, 0. */

export type Point = [x: number, y: number];

export const TURN = Math.PI * 2;

/** Two decimals are enough for a drawing, and they come out the same on every machine. */
export const round = (value: number) => Math.round(value * 100) / 100;

/** A place on a circle. `turn` goes from 0 to 1, clockwise from the top. */
export const onCircle = (turn: number, radius: number): Point => [Math.sin(turn * TURN) * radius, -Math.cos(turn * TURN) * radius];

/** `steps` + 1 numbers at even distances. */
export const spread = (from: number, to: number, steps: number) => Array.from({ length: steps + 1 }, (_, i) => from + ((to - from) * i) / steps);

export const spot = ([x, y]: Point) => `${round(x)} ${round(y)}`;

/** A path from point to point. */
export const pathOf = (points: Point[]) => `M${points.map(spot).join('L')}`;

export const circlePath = (radius: number) => `M0 ${-radius}A${radius} ${radius} 0 1 1 0 ${radius}A${radius} ${radius} 0 1 1 0 ${-radius}Z`;

type SliceShape = {
  /** Two radii. A pie has no hole: `inner` is 0. */
  inner: number;
  outer: number;
  /** The room between two slices. */
  gap: number;
  corner: number;
};

/** A slice with round corners: a smaller shape, and a line of the same colour around it that is twice the corner wide. */
export function slicePath({ from, to }: { from: number; to: number }, { inner, outer, gap, corner }: SliceShape) {
  const share = to - from;
  if (share > 0.9999) return { path: circlePath(outer - corner) + (inner ? circlePath(inner + corner) : ''), line: 2 * corner };

  // A thin slice has no room for all of the gap and the corner
  const sine = Math.sin(Math.min(share, 0.5) * Math.PI);
  const fit = Math.min(1, ((inner || outer * 0.6) * sine) / (gap / 2 + corner));
  const own = corner * fit;
  const away = (gap / 2) * fit + own;

  const [near, far] = [inner + own, outer - own];
  const turnOf = (radius: number) => Math.asin(Math.min(1, away / radius)) / TURN;
  const arc = (radius: number, isBack: boolean) => {
    const [start, end] = [onCircle(from + turnOf(radius), radius), onCircle(to - turnOf(radius), radius)];
    const isLong = share - 2 * turnOf(radius) > 0.5 ? 1 : 0;
    const [first, last] = isBack ? [end, start] : [start, end];
    return `${spot(first)}A${round(radius)} ${round(radius)} 0 ${isLong} ${isBack ? 0 : 1} ${spot(last)}`;
  };
  // Without a hole, both sides meet in the middle. More than half a pie goes around it
  const middle = share < 0.5 ? [onCircle((from + to) / 2, away / sine)] : [onCircle(to - 0.25, away), onCircle(from + 0.25, away)];
  return { path: `M${arc(far, false)}L${inner ? arc(near, true) : middle.map(spot).join('L')}Z`, line: round(2 * own) };
}
