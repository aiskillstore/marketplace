import { EverydayCard } from './everyday';
import type { StatOneProps } from './shared';
import './soft.css';

/** Soft: a round icon, one large figure, and the day in a soft block. */
export function StatOneSoft(props: StatOneProps) {
  return <EverydayCard look="stat-one-soft" {...props} />;
}
