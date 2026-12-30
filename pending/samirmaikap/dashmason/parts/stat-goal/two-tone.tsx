import { EverydayGoal } from './everyday';
import type { GoalProps } from './shared';
import './two-tone.css';

/** Two-tone: what is in over the time that has passed, block on block. The longer one leads. */
export function StatGoalTwoTone(props: GoalProps) {
  return <EverydayGoal look="two-tone" {...props} />;
}
