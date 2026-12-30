import { EverydayGoal } from './everyday';
import type { GoalProps } from './shared';
import './soft.css';

/** Soft: one thick round bar is the period, and today lies on it as a round button. */
export function StatGoalSoft(props: GoalProps) {
  return <EverydayGoal look="soft" {...props} />;
}
