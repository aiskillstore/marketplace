'use client';

import { Columns } from './everyday';
import { Card, Figure, Head, Key, useBarChart } from './shared';
import type { BarChartProps } from './shared';
import './two-tone.css';

const look = { series: 2 };

/** Two-tone: every bar in two blocks, the first series below and the others above. */
export function BarTwoTone(props: BarChartProps) {
  const chart = useBarChart(props, look);
  return (
    <Card chart={chart} className="bar-everyday bar-two-tone">
      <Head chart={chart}>
        <Figure chart={chart} />
      </Head>
      <Key chart={chart} />
      <Columns chart={chart} />
    </Card>
  );
}
