'use client';

import { Card, useTree, Words } from './shared';
import type { TreeProps } from './shared';
import './nest.css';

/** A box in a box. What is inside a group lies inside its box. */
export function TreeNest(props: TreeProps) {
  const tree = useTree(props);
  return (
    <Card tree={tree} design="nest">
      {(row) => <Words tree={tree} row={row} />}
    </Card>
  );
}
