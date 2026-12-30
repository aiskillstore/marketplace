'use client';

import { EverydayViewer } from './everyday';
import type { ViewerProps } from './shared';
import './two-tone.css';

/** The name in a block of colour, joined to what stands in it. */
export function ViewerTwoTone(props: ViewerProps) {
  return <EverydayViewer look="two-tone" {...props} />;
}
