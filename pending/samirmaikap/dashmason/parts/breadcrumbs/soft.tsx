'use client';

import { Line } from './line';
import type { BreadcrumbsProps } from './shared';
import './everyday.css';
import './soft.css';

/** Every page is a soft block. The open page is outlined. */
export function BreadcrumbsSoft(props: BreadcrumbsProps) {
  return <Line look="breadcrumbs-everyday breadcrumbs-soft" hasIcons steps={1} {...props} />;
}
