'use client';

import { Area, Card, Drawing, Part, Plot, Sum, useAreaOne } from './shared';
import type { AreaOneProps } from './shared';
import './soft.css';

/** Soft: one big soft area. It is filled up to the time you are on. */
export function AreaOneSoft(props: AreaOneProps) {
  const chart = useAreaOne(props);
  return (
    <Card chart={chart} className="area-one-soft">
      <header className="area-one-head">
        <Sum chart={chart} />
        <Part chart={chart} />
      </header>
      <div className="area-one-box">
        <Plot chart={chart}>
          <Drawing>
            <Area chart={chart} className="area-one-rest" />
            <Area chart={chart} only="upTo" className="area-one-full" />
          </Drawing>
          <i className="area-one-dot" />
        </Plot>
      </div>
    </Card>
  );
}
