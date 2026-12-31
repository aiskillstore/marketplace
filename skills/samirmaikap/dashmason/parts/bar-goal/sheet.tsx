'use client';

import { Columns, Icon, Panel } from './everyday';
import { useBarGoal } from './shared';
import type { BarGoalProps } from './shared';
import './sheet.css';

/** Sheet: one line across the sheet is the goal. The day you are on comes forward. */
export function BarGoalSheet(props: BarGoalProps) {
  const chart = useBarGoal(props);
  const { goal } = chart;
  const aim = (amount: string) => (
    <>
      <span>{goal.label}</span>
      <b>{amount}</b>
    </>
  );
  return (
    <Panel chart={chart} className="bar-goal-sheet" aim={aim}>
      <Columns chart={chart} isSheet foot={(isMade) => isMade && <Icon name="tick" />} />
    </Panel>
  );
}
