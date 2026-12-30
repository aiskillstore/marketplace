import type { Shape, Stage } from './set';

/** Two decimals are enough for a drawing, and they come out the same on every machine. */
const round = (value: number) => Math.round(value * 100) / 100;

/** Writes a path with round numbers: path`M${x} ${y}H${right}Z` */
export function path(parts: TemplateStringsArray, ...values: (number | string)[]) {
  return parts.reduce((text, part, index) => {
    const value = values[index - 1] ?? '';
    return text + (typeof value === 'number' ? round(value) : value) + part;
  });
}

/** Top left, top right, bottom right, bottom left. */
export type Corners = [number, number, number, number];

export function roundedBox(x: number, y: number, width: number, height: number, corners: number | Corners) {
  const [a, b, c, d] = typeof corners === 'number' ? [corners, corners, corners, corners] : corners;
  const right = x + width;
  const bottom = y + height;
  return path`M${x + a} ${y}H${right - b}A${b} ${b} 0 0 1 ${right} ${y + b}V${bottom - c}A${c} ${c} 0 0 1 ${right - c} ${bottom}H${x + d}A${d} ${d} 0 0 1 ${x} ${bottom - d}V${y + a}A${a} ${a} 0 0 1 ${x + a} ${y}Z`;
}

/** A button of one fixed shape. The light runs through it from the left. */
export function whole(shape: string, stage: Stage, x: number): Shape {
  return stage === 'rest' ? { ground: shape } : { ground: shape, groundFrom: x - 1, light: shape, lightTo: x };
}
