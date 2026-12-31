'use client';

import { Everyday, useEveryday } from './everyday';
import type { BarVersusProps } from './shared';
import './sheet.css';

/** Sheet: all days on one sheet with a fine line around it. The day you are on comes forward as a column. */
export function BarVersusSheet(props: BarVersusProps) {
  const chart = useEveryday(props);
  return <Everyday chart={chart} className="versus-sheet" lift={chart.width > 448 ? 7 : 2} />;
}
