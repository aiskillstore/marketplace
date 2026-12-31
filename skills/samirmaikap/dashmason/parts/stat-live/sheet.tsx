import { Everyday } from './everyday';
import type { LiveProps } from './shared';
import './sheet.css';

/** Sheet: the hour comes forward in light blue, and the newest one lies below it. */
export function StatLiveSheet(props: LiveProps) {
  return <Everyday look="stat-live-sheet" {...props} />;
}
