'use client';

import { Card, Drawing, Lines, Plot, Spot, useLineNext } from './shared';
import type { LineNextProps } from './shared';
import './soft.css';

/** Soft: What happened is a line, what comes next a dotted one in a soft band. The bar shows how far it can go. */
export function LineNextSoft(props: LineNextProps) {
  const chart = useLineNext(props);
  return (
    <Card chart={chart} className="line-next-soft">
      <Plot chart={chart}>
        <Drawing>
          <Lines chart={chart} />
        </Drawing>
        <Spot />
      </Plot>
    </Card>
  );
}
