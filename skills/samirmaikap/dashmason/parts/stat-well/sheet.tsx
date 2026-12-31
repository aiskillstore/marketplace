import { EverydayCard } from './everyday';
import type { StatWellProps } from './shared';
import './sheet.css';

/** Sheet: what needs you comes forward with its button. The rest lies on the sheet below. */
export function StatWellSheet(props: StatWellProps) {
  return <EverydayCard look="stat-well-sheet" {...props} />;
}
