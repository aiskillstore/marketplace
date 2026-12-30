'use client';

import { cornered, HeaderBar, joined } from './bar';
import type { Corner, Opened } from './bar';
import type { HeaderProps } from './shared';
import './nest.css';

/** Nest: one case with a place for everything. Open one and the case grows round it. */
export function HeaderNest(props: HeaderProps) {
  return <HeaderBar look="header-nest" outline={outline} inset={EDGE} {...props} />;
}

/** How far the case reaches past what lies in it. */
const EDGE = 8;
const OUTER = 22;
const INNER = 12;

function outline(opened: Opened) {
  const { panel, bar } = opened;
  const floor = bar.height;
  const end = opened.end + EDGE;
  const [left, right, bottom] = [panel.x - EDGE, panel.x + panel.width + EDGE, panel.y + panel.height + EDGE];
  // Close to an end of the case its round corner makes room for the part that grows.
  const [first, last] = [left < OUTER + INNER, end - right < OUTER + INNER];
  const corner = (space: number) => Math.min(INNER, Math.max(0, space / 2));
  const upper: Corner[] = [
    ...(first ? [[0, floor - OUTER, 0], [EDGE, floor - OUTER, 0], [EDGE, floor - EDGE, 0]] : [[left - INNER, floor - EDGE, 0]]) as Corner[],
    ...(last ? [[end - EDGE, floor - EDGE, 0], [end - EDGE, floor - OUTER, 0], [end, floor - OUTER, 0]] : [[right + INNER, floor - EDGE, 0]]) as Corner[],
  ];
  return {
    shape: joined(opened, { left: 14, right: 14, top: 14, bottom: 14, inner: 8 }),
    frame: cornered([
      ...upper,
      [last ? end : right + INNER, floor, last ? corner(end - right) : 0],
      [right, floor, corner(end - right)],
      [right, bottom, OUTER],
      [left, bottom, OUTER],
      [left, floor, corner(left)],
      [first ? 0 : left - INNER, floor, first ? corner(left) : 0],
    ]),
  };
}
