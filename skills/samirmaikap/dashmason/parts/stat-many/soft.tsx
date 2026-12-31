import { Everyday } from './everyday';
import type { ManyProps } from './shared';
import './soft.css';

/** Soft: every figure on a soft tile. Press one and it stands large in front. */
export function StatManySoft(props: ManyProps) {
  return <Everyday look="stat-many-soft" {...props} />;
}
