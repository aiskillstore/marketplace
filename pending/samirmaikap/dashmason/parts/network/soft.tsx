'use client';

import type { NetworkProps } from './data';
import { EverydayNetwork } from './everyday';
import './soft.css';

/** Soft: soft boxes, and wide bands between them. */
export function NetworkSoft(props: NetworkProps) {
  return <EverydayNetwork {...props} look="soft" />;
}
