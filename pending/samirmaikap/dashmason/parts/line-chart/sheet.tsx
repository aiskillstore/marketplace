'use client';

import { Card, Dots, Drawing, Figure, Gap, Grid, Guide, Names, Plot, Title, useLineChart } from './shared';
import type { LineChartProps } from './shared';
import './sheet.css';

const look = { scale: true, strip: true, filled: false, guide: 30, dot: 12, inset: 0 } as const;

/** Sheet: two lines on one sheet. The time you are on is a strip that comes forward. */
export function LineSheet(props: LineChartProps) {
  const chart = useLineChart(props, look);
  return (
    <Card chart={chart} className="line-sheet">
      <header className="line-head">
        <Title chart={chart} />
        <Gap chart={chart} arrow />
      </header>
      <div className="line-figures">
        <Figure chart={chart} line="main">
          <i className="line-key" />
        </Figure>
        <Figure chart={chart} line="other">
          <i className="line-key" />
        </Figure>
      </div>
      <div className="line-box">
        <Plot chart={chart}>
          <Grid chart={chart} />
          <Guide chart={chart} />
          <Drawing>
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
