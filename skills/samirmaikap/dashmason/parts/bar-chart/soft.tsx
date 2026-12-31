'use client';

import { Columns } from './everyday';
import { Card, Figure, Head, useBarChart } from './shared';
import type { BarChartProps } from './shared';
import './soft.css';

/** Soft: every bar stands in its own soft track, and its name is a round button below. */
export function BarSoft(props: BarChartProps) {
  const chart = useBarChart(props);
  return (
    <Card chart={chart} className="bar-everyday bar-soft">
      <Head chart={chart}>
        <Figure chart={chart} />
      </Head>
      <Columns chart={chart} />
    </Card>
  );
}
