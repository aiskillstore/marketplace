'use client';

import { Area, Card, Drawing, Part, Plot, Sum, useAreaOne } from './shared';
import type { AreaOneProps } from './shared';
import './two-tone.css';

/** Two-tone: the sum in one colour, the time you are on in another, each joined to its figure above. */
export function AreaOneTwoTone(props: AreaOneProps) {
  const chart = useAreaOne(props);
  return (
    <Card chart={chart} className="area-one-two-tone">
      <header className="area-one-head">
        <Sum chart={chart} />
        <Part chart={chart} />
      </header>
      <div className="area-one-box">
        <Plot chart={chart}>
          <Drawing>
            <Area chart={chart} className="area-one-rest" />
            <Area chart={chart} only="upTo" className="area-one-full" />
            <Area chart={chart} only="step" className="area-one-now" />
          </Drawing>
          <i className="area-one-strip" />
        </Plot>
      </div>
    </Card>
  );
}
