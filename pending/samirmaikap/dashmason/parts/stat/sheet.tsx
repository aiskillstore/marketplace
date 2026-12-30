import { EverydayRow } from './everyday';
import type { StatProps } from './shared';
import './sheet.css';

/** Sheet: all figures on one sheet. The first one comes forward. */
export function StatSheet(props: StatProps) {
  return <EverydayRow look="stat-sheet" {...props} />;
}
