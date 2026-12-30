'use client';

import { EverydayCard, Season, usePointer } from './everyday';
import type { BarManyProps } from './everyday';
import { useBarMany } from './shared';
import './soft.css';

const icons = {
  day: 'M4 20h16M7 16v-4M12 16V7M17 16v-6',
  week: 'M4 6.5h16V20H4zM4 10.5h16M8.5 4v4M15.5 4v4',
};

/** Soft: every week is a soft block of its days. The day you are on and its week stand on top. */
export function BarManySoft(props: BarManyProps) {
  const chart = useBarMany(props);
  const { on, point } = usePointer(chart);
  const { days, weeks } = chart;
  const height = props.height ?? 220;
  const week = weeks.find(({ last }) => on <= last);
  const readings = week ? [{ kind: 'day' as const, ...days[on]! }, { kind: 'week' as const, ...week }] : [];
  return (
    <EverydayCard chart={chart} name="soft" height={height}>
      <div className="bar-many-pair" aria-hidden="true">
        {readings.map(({ kind, amount, when }) => (
          <div key={kind} className={`bar-many-reading is-${kind}`}>
            <span className="bar-many-icon">
              <svg viewBox="0 0 24 24">
                <path d={icons[kind]} />
              </svg>
            </span>
            <span>
              <span className="bar-many-span">{when}</span>
              <b>{amount}</b>
            </span>
          </div>
        ))}
      </div>
      <Season chart={chart} on={on} point={point} height={height} />
    </EverydayCard>
  );
}
