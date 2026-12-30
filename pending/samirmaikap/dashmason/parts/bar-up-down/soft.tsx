'use client';

import { Columns, Panel } from './everyday';
import { useBarUpDown } from './shared';
import type { BarUpDownProps } from './shared';
import './soft.css';

/** Soft: every month is a round button on zero. Won grows up out of it, lost grows down. */
export function BarUpDownSoft(props: BarUpDownProps) {
  const chart = useBarUpDown(props);
  return (
    <Panel chart={chart} className="bar-up-down-soft">
      <Columns chart={chart} isSoft />
    </Panel>
  );
}
