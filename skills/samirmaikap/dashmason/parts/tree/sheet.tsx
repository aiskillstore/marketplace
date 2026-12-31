'use client';

import { EverydayTree } from './everyday';
import type { TreeProps } from './shared';
import './sheet.css';

/** Everything on one sheet. The entry you are on comes forward. */
export function TreeSheet(props: TreeProps) {
  return <EverydayTree look="sheet" {...props} />;
}
