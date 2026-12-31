'use client';

import { DrawnList } from './drawn';
import type { Design } from './drawn';
import type { ListProps } from './shared';
import { box, each, foot } from './shapes';
import './nest.css';

const NEST: Design = {
  look: 'list-nest',
  draw: (room) => {
    const { width, height } = room;
    return [
      { fill: 'done', d: box(0, 0, width, height, 20) },
      ...each(room, ({ open }, { top, bottom, first, last, sameAbove, sameBelow }) => {
        const [side, a, b] = [open ? 3 : 8, sameAbove && !open ? 0 : 13, sameBelow && !open ? 0 : 13];
        return box(side, top + (sameAbove ? 0 : first ? 8 : 4), width - side, bottom - (sameBelow ? 0 : last ? 8 : 4), [a, a, b, b]);
      }),
    ];
  },
  tab: (x, width) => [
    { fill: 'done', d: foot(x - 8, width, 20) },
    { fill: 'todo', d: box(x, -30, width - 8, 4, 9) },
  ],
};

/** One case. What still needs you lies in it, and what is done becomes part of the case. */
export const ListNest = (props: ListProps) => <DrawnList design={NEST} {...props} />;
