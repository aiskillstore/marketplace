'use client';

import { DropdownPiece } from './piece';
import type { DropdownProps } from './shared';
import { box } from './shapes';
import type { Way } from './shapes';
import './nest.css';

const way: Way = {
  look: 'dropdown-nest',
  closed: 60,
  field: 56,
  end: 10,
  draw(part, { width, open, pick }, { y, h, high }) {
    if (part) return [box(16, 3, width - 32, h[part]! - 6, 10)];
    if (!open) return [box(0, 0, width, 60, 20), box(136, 7, width - 143, 46, 14)];
    const above = y[pick || 1]!;
    const below = pick ? above + 44 : above;
    return [box(0, 0, width, high, 20), pick > 1 ? box(10, 56, width - 20, above - 56, 12) : '', below < high - 10 ? box(10, below, width - 20, high - 10 - below, 12) : ''];
  },
  start: (part) => (part ? 28 : 20),
  room: (part, { width }) => width - (part ? 48 : 202),
  nameRoom: ({ width, open }) => (open ? width - 68 : 106),
  ring: () => [16, 3, 16, 3],
};

/** A box in a box. The other choices lie inside, yours is part of the box itself. */
export function DropdownNest(props: DropdownProps) {
  return <DropdownPiece way={way} {...props} />;
}
