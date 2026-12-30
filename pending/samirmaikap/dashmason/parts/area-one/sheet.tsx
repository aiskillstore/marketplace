'use client';

import { Area, Card, Drawing, Part, Plot, Sum, useAreaOne } from './shared';
import type { AreaOneProps } from './shared';
import './sheet.css';

/** Sheet: everything on one sheet. The time you are on is a strip that comes forward. */
export function AreaOneSheet(props: AreaOneProps) {
  const chart = useAreaOne(props);
  return (
    <Card chart={chart} className="area-one-sheet">
      <header className="area-one-head">
        <Sum chart={chart} />
        <Part chart={chart} />
      </header>
      <div className="area-one-box">
        <Plot chart={chart}>
          <Drawing>
            <Area chart={chart} className="area-one-rest" />
          </Drawing>
          <i className="area-one-strip" />
          <Drawing>
            <Area chart={chart} only="step" className="area-one-full" />
          </Drawing>
        </Plot>
      </div>
    </Card>
  );
}
