'use client';

import { EverydayViewer } from './everyday';
import type { ViewerProps } from './shared';
import './soft.css';

/** Soft blocks, each with a round picture that turns deep when it is done. */
export function ViewerSoft(props: ViewerProps) {
  return <EverydayViewer look="soft" {...props} />;
}
