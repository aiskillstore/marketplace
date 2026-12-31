import { EverydayEmpty } from './everyday';
import type { EmptyProps } from './shared';
import './two-tone.css';

/** Two-tone: why it is empty on one side, joined to what the button brings back on the other. */
export function EmptyTwoTone(props: EmptyProps) {
  return <EverydayEmpty look="two-tone" number="next" {...props} />;
}
