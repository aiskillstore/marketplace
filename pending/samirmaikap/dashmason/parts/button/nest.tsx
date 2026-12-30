'use client';

import { ButtonSet, HEIGHT } from './set';
import type { Box, Drawing } from './set';
import type { ButtonProps } from './shared';
import { roundedBox } from './shapes';
import { aloneSize, mainWidth } from './sizes';
import './nest.css';

/** Every button lies this much further in than the one before it. */
const RIM = 3;

type Case = {
  /** The width of the case. It holds all the buttons that follow. */
  outer: number;
  height: number;
  corner: number;
  /** Where the inside of the button ends. */
  end: number;
  cut?: number;
};

function drawer({ outer, height, corner, end, cut }: Case, shade?: string): Box['draw'] {
  const ground = roundedBox(0, 0, outer, height, corner);
  const inside = (from: number, to: number) => roundedBox(from, RIM, to - from, height - 2 * RIM, corner - RIM);

  return (stage, x) => {
    if (stage === 'rest') return { ground, shade };
    if (stage === 'split' && cut) return { light: ground, last: inside(cut, end), shade };
    return { ground, light: inside(RIM, Math.max(38, x)), shade };
  };
}

const nest: Drawing = {
  set(plan) {
    const widths = plan.kinds.slice(1).map((kind, index) => (kind === 'more' ? 40 : (plan.names[index + 1] ?? 0) + (kind === 'second' ? 28 : 26)));
    const small = widths.reduce((sum, width) => sum + width, widths.length * RIM);
    const need = mainWidth(plan, 18) + RIM + small;
    const total = Math.max(plan.width, need);
    const main = total - small - RIM;
    const cut = main - plan.last;

    const boxes: Box[] = [{ x: 0, y: 0, width: main, faceWidth: total, height: HEIGHT, textX: 18, cut, draw: drawer({ outer: total, height: HEIGHT, corner: 18, end: main, cut }) }];
    let x = main + RIM;
    widths.forEach((width, index) => {
      const y = (index + 1) * RIM;
      const outer = total - x - y;
      const height = HEIGHT - 2 * y;
      boxes.push({ x, y, width, faceWidth: outer, height, draw: drawer({ outer, height, corner: 18 - y, end: width }) });
      x += width;
    });
    return { need, height: HEIGHT, boxes };
  },
  alone(kind, plan) {
    const { width, textX, cut: end } = aloneSize(kind, plan);
    const cut = end && end - RIM;
    const inside = roundedBox(RIM, RIM, width - 2 * RIM, HEIGHT - 2 * RIM, 17 - RIM);
    return { x: 0, y: 0, width, height: HEIGHT, textX, cut, draw: drawer({ outer: width, height: HEIGHT, corner: 17, end: width - RIM, cut }, inside) };
  },
};

/** Nest: the main button is the case. Every next one lies inside the one before it. */
export function ButtonNest(props: ButtonProps) {
  return <ButtonSet look="nest" drawing={nest} {...props} />;
}
