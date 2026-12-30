'use client';

import { Block } from './block';
import type { Way } from './block';
import type { MenuProps } from './shared';
import { box, hang, list } from './shapes';
import './nest.css';

const way: Way = {
  look: 'nest',
  least: 276,
  beside: 68,
  plan: (stand) => {
    const plan = list(stand, 12, 4, 8, undefined, 12);
    return { ...plan, height: plan.height + 8 };
  },
  draw: (stand, { items, last, end, height }) => ({
    body: hang(stand, height, 20),
    hole: box(8, 8, stand.width - 16, end - 8, 12),
    items: items.map(({ x, y, w, h }) => box(x, y + 1, w, h - 2, 9)),
    last: last && box(8, last.y, stand.width - 16, last.h, 12),
  }),
};

/** The order is the case, and its actions lie inside it. What cannot be taken back has a box of its own. */
export const MenuNest = (props: MenuProps) => <Block {...props} way={way} />;
