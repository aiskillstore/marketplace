import { EverydayCard } from './everyday';
import type { StatWellProps } from './shared';
import './two-tone.css';

/** Two-tone: a large block for what needs you, joined to one small block for each thing. */
export function StatWellTwoTone(props: StatWellProps) {
  return <EverydayCard look="stat-well-two-tone" {...props} />;
}
