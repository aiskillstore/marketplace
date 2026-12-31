import { EverydayCard } from './everyday';
import type { StatOneProps } from './shared';
import './sheet.css';

/** Sheet: the figure comes forward, and the day lies under it on the same sheet. */
export function StatOneSheet(props: StatOneProps) {
  return <EverydayCard look="stat-one-sheet" {...props} />;
}
