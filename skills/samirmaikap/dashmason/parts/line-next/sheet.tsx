'use client';

import { Card, Drawing, Lines, Plot, Spot, useLineNext } from './shared';
import type { LineNextProps } from './shared';
import './sheet.css';

/** Sheet: The time you are on comes forward as a strip and holds its least and its most. */
export function LineNextSheet(props: LineNextProps) {
  const chart = useLineNext(props);
  return (
    <Card chart={chart} className="line-next-sheet">
      <Plot chart={chart} hasStrip>
        <i className="line-next-strip" />
        <Drawing>
          <Lines chart={chart} />
        </Drawing>
        <Spot />
      </Plot>
    </Card>
  );
}
