'use client';

import type { MapProps } from './data';
import { EverydayMap } from './everyday';
import type { Look } from './everyday-layout';
import './sheet.css';

const look: Look = {
  name: 'map-sheet',
  nearest: 26,
  reach: ({ count }, share) => {
    const radius = Math.max(count > 1 ? 13 : 5, 21 * Math.sqrt(share));
    return { side: radius, up: radius, down: radius };
  },
  eye: 0,
  gap: 11,
  bubble: 24,
  zoom: { width: 48, height: 102 },
};

/** Sheet: the larger the dot, the larger the value. List and map lie on one sheet. */
export const MapSheet = (props: MapProps) => <EverydayMap look={look} {...props} />;
