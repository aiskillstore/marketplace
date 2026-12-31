import { Everyday } from './everyday';
import type { ManyProps } from './shared';
import './two-tone.css';

/** Two-tone: an icon in a block of colour, joined to its figure. */
export function StatManyTwoTone(props: ManyProps) {
  return <Everyday look="stat-many-two-tone" {...props} />;
}
