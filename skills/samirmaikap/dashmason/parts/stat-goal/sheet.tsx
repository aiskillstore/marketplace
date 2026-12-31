import { EverydayGoal } from './everyday';
import type { GoalProps } from './shared';
import './sheet.css';

/** Sheet: one sheet with a line round it. The bar goes from edge to edge, and today comes forward. */
export function StatGoalSheet(props: GoalProps) {
  return <EverydayGoal look="sheet" {...props} />;
}
