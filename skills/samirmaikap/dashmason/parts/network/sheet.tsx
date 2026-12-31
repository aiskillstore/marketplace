'use client';

import type { NetworkProps } from './data';
import { EverydayNetwork } from './everyday';
import './sheet.css';

/** Sheet: every column is one sheet, and the part you press comes forward. */
export function NetworkSheet(props: NetworkProps) {
  return <EverydayNetwork {...props} look="sheet" />;
}
