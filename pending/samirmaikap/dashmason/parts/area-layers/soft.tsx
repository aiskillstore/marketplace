'use client';

import { Card, List, Plot, Sums, useAreaLayers } from './shared';
import type { AreaLayersProps } from './shared';
import './soft.css';

/** Soft: round soft waves on a soft block. A line with a ring stands on the time you are on. */
export function AreaLayersSoft(props: AreaLayersProps) {
  const chart = useAreaLayers(props);
  return (
    <Card chart={chart} className="area-layers-soft">
      <Sums chart={chart} />
      <div className="area-layers-both">
        <Plot
          chart={chart}
          front={
            <>
              <i className="area-layers-line" />
              {!chart.isEmpty && <i className="area-layers-dot" />}
            </>
          }
        />
        <List chart={chart} />
      </div>
    </Card>
  );
}
