import { EverydayEmpty } from './everyday';
import type { EmptyProps } from './shared';
import './soft.css';

/** Soft: one soft block with a large 0, the reason and the way on. */
export function EmptySoft(props: EmptyProps) {
  return <EverydayEmpty look="soft" number="here" {...props} />;
}
