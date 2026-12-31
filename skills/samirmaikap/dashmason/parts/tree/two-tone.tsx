'use client';

import { EverydayTree } from './everyday';
import type { TreeProps } from './shared';
import './two-tone.css';

/** The name in a block of colour, joined to how many are inside. */
export function TreeTwoTone(props: TreeProps) {
  return <EverydayTree look="two-tone" {...props} />;
}
