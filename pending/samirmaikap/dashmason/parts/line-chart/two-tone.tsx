'use client';

import { Card, Dots, Drawing, Figure, Front, Gap, Grid, Guide, Names, Plot, Sign, Title, useLineChart } from './shared';
import type { LineChartProps } from './shared';
import './two-tone.css';

const look = { scale: true, filled: 'edge', guide: 4, dot: 12, inset: 0 } as const;

/** Two-tone: each line is a block of colour, joined to its shape in the drawing. */
export function LineTwoTone(props: LineChartProps) {
  const chart = useLineChart(props, look);
  return (
    <Card chart={chart} className="line-two-tone">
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
            <path className="line-area is-other" d={chart.other.area} />
            <Front chart={chart} />
            <path className="line-stroke is-main" d={chart.main.line} />
          </Drawing>
          <Names chart={chart} />
          <Dots chart={chart} />
        </Plot>
      </div>
    </Card>
  );
}
