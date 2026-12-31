import { EverydayCard } from './everyday';
import type { StatWellProps } from './shared';
import './soft.css';

/** Soft: what needs you is one large block. All that is fine stands small below it. */
export function StatWellSoft(props: StatWellProps) {
  return <EverydayCard look="stat-well-soft" {...props} />;
}
