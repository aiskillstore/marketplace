'use client';

import { EverydayLoading } from './everyday';
import type { LoadingTableProps } from './shared';
import './two-tone.css';

/** The blocks of colour are there first, then the numbers and the names. */
export function LoadingTwoTone<Row>(props: LoadingTableProps<Row>) {
  return <EverydayLoading look="two-tone" {...props} />;
}
