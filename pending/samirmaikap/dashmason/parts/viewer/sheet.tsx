'use client';

import { EverydayViewer } from './everyday';
import type { ViewerProps } from './shared';
import './sheet.css';

/** Small pages, the page and your places lie on one sheet, and where you are comes forward. */
export function ViewerSheet(props: ViewerProps) {
  return <EverydayViewer look="sheet" {...props} />;
}
