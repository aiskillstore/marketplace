'use client';

import { Card, Dots, Drawing, Figure, Gap, Grid, Guide, Names, Plot, Sign, Title, useLineChart } from './shared';
import type { LineChartProps } from './shared';
import './soft.css';

const look = { scale: true, filled: false, guide: 4, dot: 12, inset: 0 } as const;

/** Soft: a thick round line on a soft block. Both lines keep their own round sign. */
export function LineSoft(props: LineChartProps) {
  const chart = useLineChart(props, look);
  return (
    <Card chart={chart} className="line-soft">
      <header className="line-head">
        <Title chart={chart} />
        <Gap chart={chart} arrow />
      </header>
      <div className="line-figures">
        <Figure chart={chart} line="main">
          <Sign chart={chart} line="main" />
        </Figure>
        <Figure chart={chart} line="other">
          <Sign chart={chart} line="other" />
        </Figure>
      </div>
      <div className="line-box">
        <Plot chart={chart}>
          <Grid chart={chart} />
          <Guide chart={chart} />
          <Drawing>
            <path className="line-area is-main" d={chart.main.area} />
            <path className="line-stroke is-other" d={chart.other.line} />
            <path className="line-stroke is-main" d={chart.main.line} />
          </Drawing>
          <Names chart={chart} />
          <Dots chart={chart} />
        </Plot>
      </div>
    </Card>
  );
}
