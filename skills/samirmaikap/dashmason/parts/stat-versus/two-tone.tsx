import { EverydayCard } from './everyday';
import type { StatVersusProps } from './shared';
import './two-tone.css';

/** Two-tone: two weeks as two joined blocks, and every day as a pair of the two. */
export function StatVersusTwoTone(props: StatVersusProps) {
  return <EverydayCard look="stat-versus-two-tone" {...props} />;
}
