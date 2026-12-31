'use client';

import type { NetworkProps } from './data';
import { EverydayNetwork } from './everyday';
import './two-tone.css';

/** Two-tone: every name in its own block, joined to its value. */
export function NetworkTwoTone(props: NetworkProps) {
  return <EverydayNetwork {...props} look="two-tone" />;
}
