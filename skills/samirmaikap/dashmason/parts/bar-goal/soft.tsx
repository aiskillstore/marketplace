'use client';

import { Columns, Icon, Panel } from './everyday';
import { useBarGoal } from './shared';
import type { BarGoalProps } from './shared';
import './soft.css';

/** Soft: the pale track is the goal. A day that made it fills the track and grows out. */
export function BarGoalSoft(props: BarGoalProps) {
  const chart = useBarGoal(props);
  const { goal } = chart;
  const aim = (amount: string) => (
    <>
      <Icon name="goal" />
      <span>{goal.label}</span>
      <b>{amount}</b>
    </>
  );
  return (
    <Panel chart={chart} className="bar-goal-soft" aim={aim}>
      <Columns chart={chart} foot={(isMade) => <Icon name={isMade ? 'tick' : 'down'} />} />
    </Panel>
  );
}
