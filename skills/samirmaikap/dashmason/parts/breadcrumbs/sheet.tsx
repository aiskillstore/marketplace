'use client';

import { Line } from './line';
import type { BreadcrumbsProps } from './shared';
import './everyday.css';
import './sheet.css';

/** One strip for the way there. The open page comes forward at its end. */
export function BreadcrumbsSheet(props: BreadcrumbsProps) {
  return <Line look="breadcrumbs-everyday breadcrumbs-sheet" hasIcons steps={1} {...props} />;
}
