'use client';

import { ChoiceRows, fillOf } from './rows';
import type { RowsDrawing } from './rows';
import { box } from './shapes';
import type { Piece } from './shapes';
import type { ChoiceProps } from './shared';
import './nest.css';

/** A case. Every item has a compartment of its own. */
export const ChoiceNest = (props: ChoiceProps) => <ChoiceRows look="nest" drawing={drawing} {...props} />;

const drawing: RowsDrawing = {
  several: ({ width, height, rows }) => [
    { path: box(0, 0, width, height, 20), look: 'body' },
    ...rows.map((row): Piece => ({ path: box(6, row.y, width - 12, row.height, 13), look: row.isOff ? 'off' : 'cell', item: row.item })),
    ...rows.map((row): Piece => {
      const isPartly = row.picked > 0 && row.picked < 1;
      return { path: box(9, row.y + 3, isPartly ? fillOf(row, 9, width - 18) : width - 18, row.height - 6, 10), look: row.picked ? 'on' : 'clear', item: row.item };
    }),
  ],
  one: ({ width, height, rows }) => [
    { path: box(0, 0, width, height, 20), look: 'body' },
    { path: box(6, 6, width - 12, height - 12, 13), look: 'cell' },
    ...rows.map((row, index): Piece => {
      const top = index ? 0 : 3;
      const bottom = index < rows.length - 1 ? 0 : 3;
      return { path: box(9, row.y + top, width - 18, row.height - top - bottom, 10), look: row.picked ? 'on' : 'clear', item: row.item };
    }),
  ],
};
