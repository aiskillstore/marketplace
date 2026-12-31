import { EverydayRow } from './everyday';
import type { StatProps } from './shared';
import './soft.css';

/** Soft: a round icon, one large figure and a chart in a soft block. */
export function StatSoft(props: StatProps) {
  return <EverydayRow look="stat-soft" {...props} />;
}
