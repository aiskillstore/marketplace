'use client';

import { fix, polygon, steps } from './drawing';
import type { Spot } from './drawing';
import type { BarChart } from './shared';
import './round.css';

/** What the round bodies of Drums, Vials and Core are made of: walls seen from the front, light and shade. */

/** The wall of a drum from `top` to `bottom`. `bow` is how round the drum looks from the front. */
export const wall = (x: number, width: number, top: number, bottom: number, bow: number) =>
  `M${fix(x)} ${fix(top)}V${fix(bottom)}A${fix(width / 2)} ${fix(bow)} 0 0 0 ${fix(x + width)} ${fix(bottom)}V${fix(top)}Z`;

/** The whole outline of a drum, with its lid. */
export const drum = (x: number, width: number, top: number, bottom: number, bow: number) =>
  `M${fix(x)} ${fix(top)}A${fix(width / 2)} ${fix(bow)} 0 0 1 ${fix(x + width)} ${fix(top)}V${fix(bottom)}A${fix(width / 2)} ${fix(bow)} 0 0 1 ${fix(x)} ${fix(bottom)}Z`;

/** How far the front of a drum hangs down at a part of its width, from 0 to 1. */
export const sag = (part: number, bow: number) => bow * Math.sqrt(Math.max(0, 1 - (2 * part - 1) ** 2));

/** An upright strip of the wall, from one part of the width to another. */
export function strip(x: number, width: number, [from, to]: [number, number], top: number, bottom: number, bow: number) {
  const edge = (y: number, parts: number[]) => parts.map((part): Spot => [x + part * width, y + sag(part, bow)]);
  return polygon([...edge(top, steps(from, to, 12)), ...edge(bottom, steps(to, from, 12))]);
}

/** Makes soft light and shade: `filter="url(#id)"`. An SVG filter, because Safari does not blur a part of a drawing with CSS. */
export function Blur({ id, by, chart }: { id: string; by: number; chart: BarChart }) {
  const room = 40;
  return (
    <filter id={id} x={-room} y={-room} width={chart.width + 2 * room} height={chart.height + 2 * room} filterUnits="userSpaceOnUse">
      <feGaussianBlur stdDeviation={by} />
    </filter>
  );
}
