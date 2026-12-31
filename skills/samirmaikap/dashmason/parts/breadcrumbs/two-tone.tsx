'use client';

import { Line } from './line';
import type { BreadcrumbsProps } from './shared';
import './everyday.css';
import './two-tone.css';

/** The way there in one block, the open page in the other. */
export function BreadcrumbsTwoTone(props: BreadcrumbsProps) {
  return <Line look="breadcrumbs-everyday breadcrumbs-two-tone" hasIcons steps={1} {...props} />;
}
