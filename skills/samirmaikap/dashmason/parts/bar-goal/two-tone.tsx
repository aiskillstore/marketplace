'use client';

import { Columns, Panel } from './everyday';
import { useBarGoal } from './shared';
import type { BarGoalProps } from './shared';
import './two-tone.css';

/** Two-tone: every bar has two tones, parted at the goal: what came in, and what is over or missing. */
export function BarGoalTwoTone(props: BarGoalProps) {
  const chart = useBarGoal(props);
  const { goal, over, short, days, width, wide } = chart;
  // Both sums in the longest writing that fits into half of the card
  const length = (['exact', 'round'] as const).find((one) => Math.max(wide(over[one], 20), wide(short[one], 20)) < width / 2 - 48) ?? 'brief';
  const aim = (amount: string) => (
    <>
      <span>{goal.label}</span>
      <b>{amount}</b>
    </>
  );
  return (
    <Panel chart={chart} className="bar-goal-two-tone" aim={aim}>
      {days.length > 0 && (
        <div className="bar-goal-sums">
          {[over, short].map((sum) => (
            <p key={sum.label}>
              {sum.label}
              <b>{sum[length]}</b>
            </p>
          ))}
        </div>
      )}
      <Columns chart={chart} />
    </Panel>
  );
}
