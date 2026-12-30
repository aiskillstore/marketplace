import { EverydayCard } from './everyday';
import type { StatOneProps } from './shared';
import './two-tone.css';

/** Two-tone: the figure in a block of colour, joined to the day below it. */
export function StatOneTwoTone(props: StatOneProps) {
  return <EverydayCard look="stat-one-two-tone" {...props} />;
}
