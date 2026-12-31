'use client';

import { Card, Drawing, Lines, Plot, useLineNext } from './shared';
import type { LineNextProps } from './shared';
import './two-tone.css';

/** Two-tone: What happened in one colour, what comes next in the other, and what is possible in a pale one on top. */
export function LineNextTwoTone(props: LineNextProps) {
  const chart = useLineNext(props);
  return (
    <Card chart={chart} className="line-next-two-tone">
      <Plot chart={chart}>
        <Drawing>
          <path className="line-next-area is-next" d={chart.shapes?.nextArea} />
          <path className="line-next-area" d={chart.shapes?.area} />
          <Lines chart={chart} />
        </Drawing>
        <i className="line-next-strip" />
      </Plot>
    </Card>
  );
}
