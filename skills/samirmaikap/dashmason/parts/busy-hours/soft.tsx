'use client';

import { Grid, Panel, isNarrow, nameRoom, useWeek } from './everyday';
import type { BusyHoursProps } from './shared';
import './soft.css';

const icons = { clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 7.500V12l3 2', calendar: 'M4 6.500h16V20H4zM4 10.500h16M8.500 4v4M15.500 4v4' };

/** Soft: every day is a soft block of 24 hours. The hour and its day stand on top. */
export function BusyHoursSoft(props: BusyHoursProps) {
  const chart = useWeek(props);
  const { week, chosen, wide } = chart;
  const narrow = isNarrow(chart);
  const day = chosen && week.days[chosen.day];
  // In the longest writing that fits in half of the card, or in a narrow one in all of it
  const room = narrow ? chart.width - 110 : chart.width / 2 - 108;
  const total = day?.totals.find((text) => wide(text, 22) <= room) ?? day?.totals.at(-1);

  return (
    <Panel
      chart={chart}
      className="busy-hours-soft"
      top={
        <div className="busy-hours-pair">
          <Block icon="clock" when={chosen?.when} amount={chosen?.amount} />
          <Block icon="calendar" when={day?.name} amount={total} />
        </div>
      }
    >
      <Grid chart={chart} sides={{ name: nameRoom(chart, narrow ? 38 : 42, 8), left: narrow ? 10 : 12, right: narrow ? 7 : 8 }} />
    </Panel>
  );
}

const Block = ({ icon, when, amount }: { icon: keyof typeof icons; when?: string; amount?: string }) => (
  <div className={`busy-hours-block is-${icon}`}>
    <svg viewBox="-12 -12 48 48" aria-hidden="true">
      <path d={icons[icon]} />
    </svg>
    <div>
      <p className="busy-hours-when">{when}</p>
      <p className="busy-hours-amount">{amount}</p>
    </div>
  </div>
);
