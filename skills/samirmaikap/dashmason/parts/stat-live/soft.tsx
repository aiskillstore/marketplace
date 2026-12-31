import { Everyday } from './everyday';
import type { LiveProps } from './shared';
import './soft.css';

/** Soft: a round icon, the last hour on a soft block, and the newest one below it. */
export function StatLiveSoft(props: LiveProps) {
  return <Everyday look="stat-live-soft" {...props} />;
}
