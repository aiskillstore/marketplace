import { Everyday } from './everyday';
import type { LiveProps } from './shared';
import './two-tone.css';

/** Two-tone: the name in a block of colour, joined to the hour below it. */
export function StatLiveTwoTone(props: LiveProps) {
  return <Everyday look="stat-live-two-tone" {...props} />;
}
