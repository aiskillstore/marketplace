import { Everyday } from './everyday';
import type { ManyProps } from './shared';
import './sheet.css';

/** Sheet: all figures on one sheet, and the one you press comes forward in light blue. */
export function StatManySheet(props: ManyProps) {
  return <Everyday look="stat-many-sheet" {...props} />;
}
