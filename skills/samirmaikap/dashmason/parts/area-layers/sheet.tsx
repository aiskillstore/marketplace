'use client';

import { Card, List, Plot, Sums, useAreaLayers } from './shared';
import type { AreaLayersProps } from './shared';
import './sheet.css';

/** Sheet: everything on one sheet. The time you are on is a strip that comes forward. */
export function AreaLayersSheet(props: AreaLayersProps) {
  const chart = useAreaLayers(props);
  return (
    <Card chart={chart} className="area-layers-sheet">
      <Sums chart={chart} />
      <div className="area-layers-both">
        <Plot chart={chart} hasStrip>
          <i className="area-layers-strip" />
        </Plot>
        <List chart={chart} />
      </div>
    </Card>
  );
}
