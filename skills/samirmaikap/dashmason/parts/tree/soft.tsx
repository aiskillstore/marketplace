'use client';

import { EverydayTree } from './everyday';
import type { TreeProps } from './shared';
import './soft.css';

/** Every group is one soft block with what is in it inside. */
export function TreeSoft(props: TreeProps) {
  return <EverydayTree look="soft" {...props} />;
}
