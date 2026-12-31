'use client';

import { Columns } from './everyday';
import { Card, Figure, Head, useBarChart } from './shared';
import type { BarChartProps } from './shared';
import './sheet.css';

/** Sheet: the bar you are on comes forward as a column, with its amount. */
export function BarSheet(props: BarChartProps) {
  const chart = useBarChart(props);
  return (
    <Card chart={chart} className="bar-everyday bar-sheet">
      <Head chart={chart}>
        <Figure chart={chart} />
      </Head>
      <Columns chart={chart} lift={chart.width > 448 ? 9 : 5} />
    </Card>
  );
}
