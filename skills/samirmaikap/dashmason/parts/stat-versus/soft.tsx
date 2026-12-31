import { EverydayCard } from './everyday';
import type { StatVersusProps } from './shared';
import './soft.css';

/** Soft: this week large, last week beside it, and the days in pairs below. */
export function StatVersusSoft(props: StatVersusProps) {
  return <EverydayCard look="stat-versus-soft" {...props} />;
}
