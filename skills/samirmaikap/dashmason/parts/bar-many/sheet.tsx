'use client';

import { clamp, fix, widthOf } from './drawing';
import { EverydayCard, Season, usePointer } from './everyday';
import type { BarManyProps } from './everyday';
import { useBarMany } from './shared';
import './sheet.css';

/** How far the flag may pass the side of the sheet. */
const over = 10;

/** Sheet: the day you are on comes forward as a light blue flag, with its amount. */
export function BarManySheet(props: BarManyProps) {
  const chart = useBarMany(props);
  const { on, point } = usePointer(chart);
  const { days, width } = chart;
  const height = props.height ?? 230;
  const day = days[on];

  // Pixels from the left side of the bars. The sheet reaches `side` farther
  const side = width < 440 ? 12 : 16;
  const pitch = width / Math.max(1, days.length);
  const stem = Math.max(14, pitch + 8);
  const flag = day ? Math.min(width + 2 * (side + over), widthOf(day.amount, 22) + widthOf(day.when, 15) + 46) : 0;
  const keepIn = (left: number, wide: number) => clamp(-side - over, left, width + side + over - wide);
  const x = keepIn((on + 0.5) * pitch - stem / 2, stem);
  const left = keepIn(x + stem / 2 - flag / 2, flag);
  // Where the stem stands at the end of the flag, that corner is not round
  const corners = `16px 16px ${fix(clamp(0, left + flag - x - stem, 16))}px ${fix(clamp(0, x - left, 16))}px`;
  return (
    <EverydayCard chart={chart} name="sheet" height={height}>
      <Season chart={chart} on={on} point={point} height={height}>
        <div className="bar-many-stem" style={{ left: fix(x + side), width: fix(stem) }} />
        {day && (
          <div className="bar-many-flag" aria-hidden="true" style={{ left: fix(left + side), width: fix(flag), borderRadius: corners }}>
            <b>{day.amount}</b> <span>{day.when}</span>
          </div>
        )}
      </Season>
    </EverydayCard>
  );
}
