'use client';

import { Card, List, Plot, Sums, useAreaLayers } from './shared';
import type { AreaLayersProps } from './shared';
import './two-tone.css';

/** Two-tone: the name of every layer in the colour of its area, joined to its amount. */
export function AreaLayersTwoTone(props: AreaLayersProps) {
  const chart = useAreaLayers(props);
  return (
    <Card chart={chart} className="area-layers-two-tone">
      <Sums chart={chart} />
      <div className="area-layers-both">
        <Plot chart={chart} front={<i className="area-layers-strip" />} />
        <List chart={chart} />
      </div>
    </Card>
  );
}
