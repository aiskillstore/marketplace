'use client';

import type { CSSProperties } from 'react';
import { clamp, fix } from './drawing';
import { Grid, Panel, isNarrow, nameRoom, tileWidth, useWeek } from './everyday';
import type { BusyHoursProps } from './shared';
import './sheet.css';

/** Sheet: the week lies on one sheet. The hour you are on comes forward as a flag, with its column. */
export function BusyHoursSheet(props: BusyHoursProps) {
  const chart = useWeek(props);
  const { width, wide, chosen } = chart;
  const narrow = isNarrow(chart);
  // The line of the sheet and what stays free inside of it
  const side = (narrow ? 12 : 16) + 1.5;
  const sides = { name: nameRoom(chart, narrow ? 38 : 42, 8), left: side, right: side };
  const tile = tileWidth(chart, sides);

  const sheet = width - 2 * (narrow ? 14 : 24);
  const centre = side + sides.name + ((chosen?.hour ?? 0) + 0.5) * tile;
  // The flag stands over its column and stays on the card
  const flag = chosen ? wide(chosen.amount, 26) + 10 + wide(chosen.when, 15) + 36 : 0;
  const left = clamp(centre - flag / 2, -10, sheet + 10 - flag);
  const stem = tile + (narrow ? 8.5 : 7);

  return (
    <Panel chart={chart} className="busy-hours-sheet">
      <div className="busy-hours-box" style={{ '--flag': `${fix(left)}px`, '--flag-width': `${fix(flag)}px`, '--stem': `${fix(centre - stem / 2)}px`, '--stem-width': `${fix(stem)}px` } as CSSProperties}>
        {chosen && (
          <>
            <span className="busy-hours-stem" />
            <div className="busy-hours-flag">
              <p className="busy-hours-amount">{chosen.amount}</p>
              <p className="busy-hours-when">{chosen.when}</p>
            </div>
          </>
        )}
        <Grid chart={chart} sides={sides} />
      </div>
    </Panel>
  );
}
