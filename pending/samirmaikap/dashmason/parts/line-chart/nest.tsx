'use client';

import { drawBody } from './drawing';
import { Ahead, Figures, Head } from './plain';
import { Card, Drawing, Names, Plot, useLineChart } from './shared';
import type { LineChartProps, Look } from './shared';
import { Cut, Hidden, Post } from './sheets';
import './nest.css';

const look: Look = {
  scale: false,
  filled: 'middle',
  mirrored: true,
  guide: 4,
  dot: 26,
  inset: 0,
  nameInset: 12,
  curve: (rows, line, { top }) => drawBody(rows, line, top),
};

/** Nest: the amount is the thickness. One line lies inside the other like a core. */
export function LineNest(props: LineChartProps) {
  const chart = useLineChart(props, look);
  return (
    <Card chart={chart} className="line-plain line-sheets line-nest">
      <Head chart={chart} />
      <Figures chart={chart} />
      <div className="line-stage">
        <Plot chart={chart}>
          <Ahead chart={chart} />
          <Post chart={chart} />
          <Drawing>
            <path className="line-area is-main" d={chart.main.area} />
          </Drawing>
          <Drawing className="line-over">
            <path className="line-area is-other" d={chart.other.area} />
            <Hidden chart={chart} />
          </Drawing>
          <Cut chart={chart} />
          <Names chart={chart} />
        </Plot>
      </div>
    </Card>
  );
}
