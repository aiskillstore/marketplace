'use client';

import type { MapProps } from './data';
import { EverydayMap } from './everyday';
import type { Look } from './everyday-layout';
import './soft.css';

const look: Look = {
  name: 'map-soft',
  nearest: 26,
  reach: ({ isPicked }) => (isPicked ? { side: 19, up: 44, down: 0 } : { side: 14, up: 32, down: 0 }),
  eye: 25,
  gap: 13,
  bubble: 24,
  zoom: { width: 44, height: 94 },
  hasIcons: true,
};

/** Soft: a pin on every place. Its icon shows how far the item is. */
export const MapSoft = (props: MapProps) => <EverydayMap look={look} {...props} />;
