'use client';

import type { MapProps } from './data';
import { EverydayMap } from './everyday';
import type { Look } from './everyday-layout';
import './two-tone.css';

const look: Look = {
  name: 'map-two-tone',
  nearest: 16,
  reach: () => ({ side: 6, up: 6, down: 6 }),
  eye: 0,
  gap: 13,
  bubble: 42,
  zoom: { width: 48, height: 99 },
  hasValues: true,
};

/** Two-tone: the value stands on the map, joined to the name of its place. */
export const MapTwoTone = (props: MapProps) => <EverydayMap look={look} {...props} />;
