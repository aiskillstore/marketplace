'use client';

import { EmptyScene } from './scene';
import { useEmpty } from './shared';
import type { EmptyProps } from './shared';
import './nest.css';

/** Nest: a box in a box. The one you look in is empty, the one round it is not. */
export function EmptyNest(props: EmptyProps) {
  return <EmptyScene look="nest" empty={useEmpty(props)} />;
}
