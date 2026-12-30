import { EverydayCard } from './everyday';
import type { StatVersusProps } from './shared';
import './sheet.css';

/** Sheet: this week comes forward over last week, and the days lie on the same sheet. */
export function StatVersusSheet(props: StatVersusProps) {
  return <EverydayCard look="stat-versus-sheet" {...props} />;
}
