'use client';

import { Grid, Panel, isNarrow, nameRoom, useWeek } from './everyday';
import type { BusyHoursProps } from './shared';
import './two-tone.css';

/** Two-tone: the name of each day in a block of colour, joined to its 24 hours. */
export function BusyHoursTwoTone(props: BusyHoursProps) {
  const chart = useWeek(props);
  const { chosen } = chart;
  return (
    <Panel
      chart={chart}
      className="busy-hours-two-tone"
      top={
        <div className="busy-hours-top">
          <p className="busy-hours-when">{chosen?.when}</p>
          <p className="busy-hours-amount">{chosen?.amount}</p>
        </div>
      }
    >
      <Grid chart={chart} sides={{ name: nameRoom(chart, isNarrow(chart) ? 49 : 55, 15), left: 0, right: 0 }} />
    </Panel>
  );
}
