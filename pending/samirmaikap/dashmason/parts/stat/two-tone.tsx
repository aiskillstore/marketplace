import { EverydayRow } from './everyday';
import type { StatProps } from './shared';
import './two-tone.css';

/** Two-tone: the name in a block of colour, the figure and its chart joined below. */
export function StatTwoTone(props: StatProps) {
  return <EverydayRow look="stat-two-tone" {...props} />;
}
